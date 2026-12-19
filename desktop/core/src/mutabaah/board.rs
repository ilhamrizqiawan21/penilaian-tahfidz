use super::*;
use crate::assessments::StudentRef;
#[derive(Serialize)]
pub struct Next {
    pub start: Option<String>,
    pub reason: String,
}
fn key(c: &Connection, order: i32) -> Result<Option<String>> {
    Ok(c.query_row("SELECT s.number||':'||a.number FROM ayahs a JOIN surahs s ON s.id=a.surah_id JOIN quran_datasets d ON a.dataset_id=d.id WHERE d.validation_status='active' AND a.global_order=?",[order],|r|r.get(0)).optional()?)
}
pub fn next(c: &Connection, s: &str, kind: &str) -> Result<Next> {
    students::student(c, s)?;
    if !matches!(kind, "ziyadah" | "murajaah" | "tasmi") {
        return Err(invalid("kind"));
    }
    let logs = history(c, Some(s), time::today_local(&settings::get(c)?.timezone)?)?;
    let Some(last) = logs.iter().find(|l| l.kind == kind) else {
        return Ok(Next {
            start: None,
            reason: "Belum ada riwayat setoran jenis ini.".into(),
        });
    };
    let mut order = last.span.1 + 1;
    let mut reason = "Lanjutan setoran terakhir.";
    if kind == "murajaah" {
        let spans = memorized(&logs);
        if let Some(first) = spans.first() {
            order = spans
                .iter()
                .find(|(_, end)| *end >= order)
                .map_or(first.0, |(start, _)| order.max(*start));
            reason = "Lanjutan murajaah dari ayat yang sudah dihafal.";
        } else if order > 6236 {
            order = 1;
        }
    }
    let start = key(c, order)?;
    if start.is_none() {
        reason = "Sudah mencapai ayat terakhir."
    }
    Ok(Next {
        start,
        reason: reason.into(),
    })
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Board {
    pub date: String,
    pub is_off_day: bool,
    pub off_day_label: Option<String>,
    pub totals: Totals,
    pub rows: Vec<BoardRow>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Totals {
    pub students: usize,
    pub done: usize,
    pub pending: usize,
    pub ziyadah_ayahs: i64,
    pub murajaah_pages: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoardRow {
    pub student: StudentRef,
    pub status: &'static str,
    pub today_logs: Vec<Log>,
    pub last_ziyadah: Option<Last>,
    pub next_start: Option<String>,
    pub targets: Vec<TargetProgress>,
    pub streak: usize,
    pub juz_map: Vec<JuzStatus>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Last {
    pub range: AyahRange,
    pub label: String,
    pub logged_on: String,
}
pub(super) fn roster(c: &Connection, group: Option<&str>) -> Result<Vec<StudentRef>> {
    if let Some(id) = group
        && !c.query_row(
            "SELECT EXISTS(SELECT 1 FROM study_groups WHERE id=? AND archived_at IS NULL)",
            [id],
            |r| r.get::<_, bool>(0),
        )?
    {
        return Err(CoreError::NotFound);
    }
    Ok(c.prepare("SELECT id,code,name FROM students s WHERE archived_at IS NULL AND (?1 IS NULL OR EXISTS(SELECT 1 FROM group_memberships m WHERE m.student_id=s.id AND m.group_id=?1 AND m.left_at IS NULL)) ORDER BY name,code")?.query_map([group],|r|Ok(StudentRef{id:r.get(0)?,code:r.get(1)?,name:r.get(2)?}))?.collect::<rusqlite::Result<_>>()?)
}
pub(super) fn grouped(
    c: &Connection,
    from: Option<NaiveDate>,
    day: NaiveDate,
) -> Result<HashMap<String, Vec<Log>>> {
    let mut out = HashMap::<String, Vec<Log>>::new();
    for l in logs::read(
        c,
        &Filter {
            from: from.map(|d| d.to_string()),
            to: Some(day.to_string()),
            ..Default::default()
        },
        None,
        -1,
    )? {
        out.entry(l.student_id.clone()).or_default().push(l);
    }
    Ok(out)
}
fn next_keys(c: &Connection, history: &HashMap<String, Vec<Log>>) -> Result<HashMap<i32, String>> {
    let orders = history
        .values()
        .filter_map(|logs| {
            logs.iter()
                .find(|l| l.kind == "ziyadah")
                .map(|l| l.span.1 + 1)
        })
        .collect::<HashSet<_>>();
    let mut stmt = c.prepare(
        "SELECT a.global_order,s.number||':'||a.number
        FROM ayahs a JOIN surahs s ON s.id=a.surah_id
        JOIN quran_datasets d ON a.dataset_id=d.id
        WHERE d.validation_status='active' AND a.global_order IN (SELECT value FROM json_each(?))",
    )?;
    Ok(stmt
        .query_map([serde_json::to_string(&orders)?], |r| {
            Ok((r.get(0)?, r.get(1)?))
        })?
        .collect::<rusqlite::Result<_>>()?)
}
fn board_row(
    keys: &HashMap<i32, String>,
    bounds: &[(i32, i32)],
    cal: &Calendar,
    day: NaiveDate,
    student: StudentRef,
    mut logs: Vec<Log>,
    targets: Vec<students::RecitationTarget>,
) -> Result<BoardRow> {
    let streak = cal.streak(&logs, day);
    let juz_map = map_spans(bounds, &memorized(&logs));
    let targets = targets::achieved(cal, day, &logs, targets)?;
    let last = logs.iter().find(|l| l.kind == "ziyadah");
    let next_start = last.and_then(|l| keys.get(&(l.span.1 + 1)).cloned());
    let last_ziyadah = last.map(|l| Last {
        range: l.range.clone(),
        label: l.summary.label.clone(),
        logged_on: l.logged_on.clone(),
    });
    logs.retain(|l| l.date == day);
    let status = if logs.is_empty() {
        "pending"
    } else if logs.iter().any(Log::repeat) {
        "repeat"
    } else {
        "done"
    };
    Ok(BoardRow {
        student,
        status,
        today_logs: logs,
        last_ziyadah,
        next_start,
        targets,
        streak,
        juz_map,
    })
}
pub fn board(c: &Connection, date: Option<&str>, group: Option<&str>) -> Result<Board> {
    let settings = settings::get(c)?;
    let day = match date {
        Some(d) => time::date(d, "date")?,
        None => time::today_local(&settings.timezone)?,
    };
    let cal = Calendar::load(c, &settings.week_starts_on)?;
    let students = roster(c, group)?;
    let mut history = grouped(c, None, day)?;
    let keys = next_keys(c, &history)?;
    let bounds = juz_bounds(c)?;
    let mut targets = targets::load(c, None, day, day)?;
    let mut rows = vec![];
    for student in students {
        let logs = history.remove(&student.id).unwrap_or_default();
        let goals = targets.remove(&student.id).unwrap_or_default();
        rows.push(board_row(&keys, &bounds, &cal, day, student, logs, goals)?);
    }
    let done = rows.iter().filter(|r| !r.today_logs.is_empty()).count();
    let is_off_day = cal.off(day);
    let pending = if is_off_day { 0 } else { rows.len() - done };
    let sum = Stats::sum(rows.iter().flat_map(|r| &r.today_logs));
    let totals = Totals {
        students: rows.len(),
        done,
        pending,
        ziyadah_ayahs: sum.ayahs,
        murajaah_pages: decimal::canonical(sum.review),
    };
    Ok(Board {
        date: day.to_string(),
        is_off_day,
        off_day_label: cal.days.get(&day).cloned().flatten(),
        totals,
        rows,
    })
}
