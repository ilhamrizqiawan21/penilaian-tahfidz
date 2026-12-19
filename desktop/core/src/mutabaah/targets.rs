use super::*;
use students::RecitationTarget as Target;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetTarget {
    pub student_id: String,
    pub kind: String,
    pub unit: String,
    pub amount: String,
    pub period: String,
    pub effective_from: String,
}
#[derive(Serialize)]
pub struct TargetProgress {
    pub target: Target,
    pub achieved: String,
    /// Jumlah yang diharapkan pada periode yang dinilai (pekan/hari berjalan, atau seluruh periode laporan).
    pub expected: String,
    pub percent: u32,
    pub met: bool,
}
fn progress(target: Target, sum: Decimal, expected: Decimal) -> Result<TargetProgress> {
    let percent = if sum >= expected {
        100
    } else {
        u32::try_from((sum * Decimal::from(100) / expected).floor()).map_err(|_| invalid("amount"))?
    };
    Ok(TargetProgress {
        target,
        achieved: decimal::canonical(sum),
        expected: decimal::canonical(expected),
        percent,
        met: sum >= expected,
    })
}
fn logged(target: &Target, l: &Log) -> Decimal {
    if target.unit == "page" {
        l.pages
    } else {
        Decimal::from(l.summary.ayah_count)
    }
}
/// Hari-hari periode yang tercakup masa berlaku target.
fn covered(days: &[NaiveDate], t: &Target) -> Result<Vec<NaiveDate>> {
    let start = time::date(&t.effective_from, "effectiveFrom")?;
    let end = t.effective_to.as_ref().map(|d| time::date(d, "effectiveTo")).transpose()?;
    Ok(days.iter().copied().filter(|d| *d >= start && end.is_none_or(|e| *d < e)).collect())
}
/// Jumlah target untuk sekumpulan hari aktif. Target pekanan dibagi rata ke hari aktif pekannya,
/// sehingga pekan yang hanya sebagian masuk periode dihitung sebanding.
fn period_amount(cal: &Calendar, covered: &[NaiveDate], t: &Target) -> Result<Decimal> {
    let amount = decimal::parse(&t.amount, "amount")?;
    if t.period == "day" {
        return Ok(amount * Decimal::from(covered.len() as u64));
    }
    let mut weeks = HashMap::<NaiveDate, u64>::new();
    for d in covered {
        *weeks.entry(cal.week(*d)).or_default() += 1;
    }
    Ok(weeks
        .into_iter()
        .map(|(week, inside)| amount * Decimal::from(inside) / Decimal::from(cal.active_days(week)))
        .sum())
}
/// Capaian target untuk seluruh periode laporan `from..=to` (dipakai rekap wali).
/// Target yang tidak berlaku pada satu pun hari aktif periode tidak ditampilkan.
pub(super) fn over_period(
    cal: &Calendar,
    days: &[NaiveDate],
    to: NaiveDate,
    logs: &[Log],
    targets: Vec<Target>,
) -> Result<Vec<TargetProgress>> {
    let mut out = vec![];
    for target in targets {
        let covered = covered(days, &target)?;
        let Some(first) = covered.first().copied() else {
            continue;
        };
        let mut expected = period_amount(cal, &covered, &target)?;
        expected = if target.unit == "ayah" {
            expected.round_dp_with_strategy(0, rust_decimal::RoundingStrategy::MidpointAwayFromZero)
        } else {
            expected.round_dp(2)
        };
        if expected.is_zero() {
            continue;
        }
        let end = target.effective_to.as_ref().map(|d| time::date(d, "effectiveTo")).transpose()?;
        let sum: Decimal = logs
            .iter()
            .filter(|l| l.kind == target.kind && l.date >= first && l.date <= to && end.is_none_or(|e| l.date < e))
            .map(|l| logged(&target, l))
            .sum();
        out.push(progress(target, sum, expected)?);
    }
    Ok(out)
}
pub fn set_target(c: &mut Connection, v: SetTarget) -> Result<Target> {
    tx::write(c, |tx| {
        active(tx, &v.student_id)?;
        time::date(&v.effective_from, "effectiveFrom")?;
        if !matches!(v.kind.as_str(), "ziyadah" | "murajaah") {
            return Err(invalid("kind"));
        }
        if !matches!(v.period.as_str(), "week" | "day") {
            return Err(invalid("period"));
        }
        if !matches!(v.unit.as_str(), "ayah" | "page") {
            return Err(invalid("unit"));
        }
        let amount = decimal::parse(&v.amount, "amount")?;
        if amount <= Decimal::ZERO
            || (v.unit == "ayah" && (!amount.fract().is_zero() || amount > Decimal::from(u32::MAX)))
        {
            return Err(invalid("amount"));
        }
        let args = params![v.effective_from, v.student_id, v.kind];
        if tx.query_row("SELECT EXISTS(SELECT 1 FROM recitation_targets WHERE student_id=?2 AND kind=?3 AND (effective_from>=?1 OR effective_to>?1))",args,|r|r.get::<_,bool>(0))?{return Err(invalid("effectiveFrom"))}
        tx.execute("UPDATE recitation_targets SET effective_to=?1 WHERE student_id=?2 AND kind=?3 AND effective_to IS NULL",args)?;
        let id = ids::new();
        tx.execute("INSERT INTO recitation_targets(id,student_id,kind,unit,amount,period,effective_from,created_at) VALUES(?,?,?,?,?,?,?,?)",params![id,v.student_id,v.kind,v.unit,decimal::canonical(amount),v.period,v.effective_from,time::now_utc()])?;
        audit::record(tx, "recitation_target", &id, "created", None)?;
        get(tx, &id)
    })
}
pub fn end_target(c: &mut Connection, id: &str, to: &str) -> Result<Target> {
    tx::write(c, |tx| {
        time::date(to, "effectiveTo")?;
        let t = get(tx, id)?;
        if t.effective_to.is_some() {
            return Err(CoreError::InvalidState("Target sudah berakhir.".into()));
        }
        if to <= t.effective_from.as_str() {
            return Err(invalid("effectiveTo"));
        }
        let s: String = tx.query_row(
            "SELECT student_id FROM recitation_targets WHERE id=?",
            [id],
            |r| r.get(0),
        )?;
        active(tx, &s)?;
        tx.execute(
            "UPDATE recitation_targets SET effective_to=? WHERE id=?",
            [to, id],
        )?;
        audit::record(tx, "recitation_target", id, "updated", None)?;
        get(tx, id)
    })
}
fn row(r: &rusqlite::Row) -> rusqlite::Result<Target> {
    Ok(Target {
        id: r.get(0)?,
        kind: r.get(1)?,
        unit: r.get(2)?,
        amount: r.get(3)?,
        period: r.get(4)?,
        effective_from: r.get(5)?,
        effective_to: r.get(6)?,
    })
}
fn get(c: &Connection, id: &str) -> Result<Target> {
    c.query_row("SELECT id,kind,unit,amount,period,effective_from,effective_to FROM recitation_targets WHERE id=?",[id],row).optional()?.ok_or(CoreError::NotFound)
}
pub(super) fn load(
    c: &Connection,
    student: Option<&str>,
    from: NaiveDate,
    to: NaiveDate,
) -> Result<HashMap<String, Vec<Target>>> {
    let mut stmt=c.prepare("SELECT id,kind,unit,amount,period,effective_from,effective_to,student_id FROM recitation_targets WHERE (?1 IS NULL OR student_id=?1) AND effective_from<=?2 AND (effective_to IS NULL OR effective_to>?3) ORDER BY effective_from,kind")?;
    let mut rows = stmt.query(params![student, to.to_string(), from.to_string()])?;
    let mut out = HashMap::<String, Vec<Target>>::new();
    while let Some(r) = rows.next()? {
        out.entry(r.get(7)?).or_default().push(row(r)?);
    }
    Ok(out)
}
pub(super) fn achieved(
    cal: &Calendar,
    day: NaiveDate,
    logs: &[Log],
    targets: Vec<Target>,
) -> Result<Vec<TargetProgress>> {
    targets
        .into_iter()
        .map(|target| {
            let start = if target.period == "day" {
                day
            } else {
                cal.week(day)
            };
            let sum: Decimal = logs
                .iter()
                .filter(|l| {
                    l.kind == target.kind
                        && l.date >= start
                        && l.date <= day
                        && l.logged_on >= target.effective_from
                })
                .map(|l| logged(&target, l))
                .sum();
            let amount = decimal::parse(&target.amount, "amount")?;
            progress(target, sum, amount)
        })
        .collect()
}
pub(super) fn expected(
    cal: &Calendar,
    days: &[NaiveDate],
    targets: &[Target],
) -> Result<Option<u64>> {
    let mut total = None;
    for t in targets
        .iter()
        .filter(|t| t.kind == "ziyadah" && t.unit == "ayah")
    {
        let covered = covered(days, t)?;
        *total.get_or_insert(Decimal::ZERO) += period_amount(cal, &covered, t)?;
    }
    // Ayahs are whole numbers; round the prorated sum half away from zero.
    total
        .map(|n| u64::try_from(n.round_dp_with_strategy(0, rust_decimal::RoundingStrategy::MidpointAwayFromZero)).map_err(|_| invalid("amount")))
        .transpose()
}
