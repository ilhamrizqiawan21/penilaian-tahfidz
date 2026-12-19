use super::*;
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Create {
    pub student_id: String,
    pub client_request_id: String,
    #[serde(flatten)]
    pub data: LogData,
}
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogData {
    pub kind: String,
    pub logged_on: String,
    pub range: AyahRange,
    pub fluency_level_id: Option<String>,
    pub mistake_count: Option<u32>,
    pub notes: Option<String>,
    pub enrollment_id: Option<String>,
    pub assessment_record_id: Option<String>,
}
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Filter {
    pub student_id: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub kind: Option<String>,
    pub include_voided: Option<bool>,
    pub cursor: Option<String>,
    pub limit: Option<usize>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Fluency {
    pub id: String,
    pub name: String,
    pub needs_repeat: bool,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    pub label: String,
    pub ayah_count: i32,
    pub page_count: String,
    pub pages: Pages,
    pub juz: Vec<i32>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Log {
    pub id: String,
    pub student_id: String,
    pub kind: String,
    pub logged_on: String,
    pub range: AyahRange,
    pub summary: Summary,
    pub fluency: Option<Fluency>,
    pub mistake_count: Option<u32>,
    pub notes: Option<String>,
    pub assessment_record_id: Option<String>,
    pub voided: bool,
    pub void_reason: Option<String>,
    pub created_at: String,
    #[serde(skip)]
    pub(super) date: NaiveDate,
    #[serde(skip)]
    pub(super) pages: Decimal,
    #[serde(skip)]
    pub(super) span: (i32, i32),
}
impl Log {
    pub(super) fn repeat(&self) -> bool {
        self.fluency.as_ref().is_some_and(|f| f.needs_repeat)
    }
}
fn kind(k: &str) -> Result<()> {
    if !matches!(k, "ziyadah" | "murajaah" | "tasmi") {
        return Err(invalid("kind"));
    }
    Ok(())
}
fn links(c: &Connection, log_id: &str, s: &str, v: &LogData) -> Result<(Option<String>, bool)> {
    if let Some(id)=&v.enrollment_id && !c.query_row("SELECT EXISTS(SELECT 1 FROM enrollments WHERE id=? AND student_id=? AND ended_at IS NULL)",[id,s],|r|r.get::<_,bool>(0))?{return Err(invalid("enrollmentId"))}
    if let Some(id)=&v.assessment_record_id && !c.query_row("SELECT EXISTS(SELECT 1 FROM assessment_records WHERE id=? AND student_id=? AND voided_at IS NULL)",[id,s],|r|r.get::<_,bool>(0))?{return Err(invalid("assessmentRecordId"))}
    if let Some(level) = &v.fluency_level_id
        && let Some(snapshot) = c
            .query_row(
                "SELECT fluency_name_snapshot,needs_repeat_snapshot FROM recitation_logs
             WHERE id=? AND fluency_level_id=?",
                [log_id, level],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?
    {
        return Ok(snapshot);
    }
    match &v.fluency_level_id {
        None => Ok((None, false)),
        Some(id) => c
            .query_row(
                "SELECT name,needs_repeat FROM fluency_levels WHERE id=? AND archived_at IS NULL",
                [id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?
            .ok_or_else(|| invalid("fluencyLevelId")),
    }
}
fn save(tx: &rusqlite::Transaction, id: &str, s: &str, v: LogData, new: bool) -> Result<Log> {
    active(tx, s)?;
    kind(&v.kind)?;
    let day = time::date(&v.logged_on, "loggedOn")?;
    if day > time::today_local(&settings::get(tx)?.timezone)? {
        return Err(CoreError::InvalidState(
            "Setoran tidak bisa dicatat untuk tanggal yang belum tiba.".into(),
        ));
    }
    if v.notes.as_ref().is_some_and(|n| n.chars().count() > 2000) {
        return Err(invalid("notes"));
    }
    let (name, repeat) = links(tx, id, s, &v)?;
    if !settings::quran_ready(tx)? {
        return Err(CoreError::QuranNotReady);
    }
    let (a, b) = ranges::orders(tx, &v.range, "range")?;
    let summary = ranges::summary(tx, std::slice::from_ref(&v.range))?;
    let key = |order: i32| {
        tx.query_row("SELECT a.id FROM ayahs a JOIN quran_datasets d ON a.dataset_id=d.id WHERE d.validation_status='active' AND a.global_order=?",[order],|r|r.get::<_,String>(0))
    };
    tx.execute("INSERT INTO recitation_logs(id,student_id,enrollment_id,kind,logged_on,start_ayah_id,end_ayah_id,ayah_count,page_count,fluency_level_id,fluency_name_snapshot,needs_repeat_snapshot,mistake_count,notes,assessment_record_id,created_at,updated_at)
VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?16)
ON CONFLICT(id) DO UPDATE SET enrollment_id=?3,kind=?4,logged_on=?5,start_ayah_id=?6,end_ayah_id=?7,ayah_count=?8,page_count=?9,fluency_level_id=?10,fluency_name_snapshot=?11,needs_repeat_snapshot=?12,mistake_count=?13,notes=?14,assessment_record_id=?15,updated_at=?16",
params![id,s,v.enrollment_id,v.kind,v.logged_on,key(a)?,key(b)?,summary.ayah_count,summary.page_count,v.fluency_level_id,name,repeat,v.mistake_count,v.notes,v.assessment_record_id,time::now_utc()])?;
    audit::record(
        tx,
        "recitation_log",
        id,
        if new { "created" } else { "updated" },
        None,
    )?;
    get(tx, id)
}
pub fn create(c: &mut Connection, v: Create) -> Result<Log> {
    tx::write(c, |tx| {
        let id = &v.client_request_id;
        if !ids::valid(id) {
            return Err(invalid("clientRequestId"));
        }
        match get(tx, id) {
            Ok(l) if l.student_id == v.student_id => Ok(l),
            Ok(_) => Err(invalid("clientRequestId")),
            Err(CoreError::NotFound) => save(tx, id, &v.student_id, v.data, true),
            Err(e) => Err(e),
        }
    })
}
fn editable(c: &Connection, id: &str) -> Result<String> {
    let l = get(c, id)?;
    if l.voided {
        return Err(CoreError::InvalidState("Setoran sudah dibatalkan.".into()));
    }
    Ok(l.student_id)
}
pub fn update(c: &mut Connection, id: &str, v: LogData) -> Result<Log> {
    tx::write(c, |tx| save(tx, id, &editable(tx, id)?, v, false))
}
pub fn void(c: &mut Connection, id: &str, reason: &str) -> Result<Log> {
    tx::write(c, |tx| {
        let reason = reason.trim();
        if reason.is_empty() || reason.chars().count() > 2000 {
            return Err(invalid("reason"));
        }
        active(tx, &editable(tx, id)?)?;
        tx.execute(
            "UPDATE recitation_logs SET voided_at=?1,updated_at=?1,void_reason=?2 WHERE id=?3",
            params![time::now_utc(), reason, id],
        )?;
        audit::record(tx, "recitation_log", id, "voided", Some(reason))?;
        get(tx, id)
    })
}
fn get(c: &Connection, id: &str) -> Result<Log> {
    read(
        c,
        &Filter {
            include_voided: Some(true),
            ..Default::default()
        },
        Some(id),
        1,
    )?
    .pop()
    .ok_or(CoreError::NotFound)
}
pub fn list(c: &Connection, f: Filter) -> Result<audit::Page<Log>> {
    let limit = f.limit.unwrap_or(50);
    if !(1..=200).contains(&limit) {
        return Err(invalid("limit"));
    }
    if f.cursor.as_ref().is_some_and(|s| !ids::valid(s)) {
        return Err(invalid("cursor"));
    }
    if let Some(k) = &f.kind {
        kind(k)?
    }
    if let Some(d) = &f.from {
        time::date(d, "from")?;
    }
    if let Some(d) = &f.to {
        time::date(d, "to")?;
    }
    if f.to.is_some() && f.from > f.to {
        return Err(invalid("to"));
    }
    let mut items = read(c, &f, None, (limit + 1) as i64)?;
    let next_cursor = if items.len() > limit {
        items.pop();
        items.last().map(|l| l.id.clone())
    } else {
        None
    };
    Ok(audit::Page { items, next_cursor })
}
pub(super) fn history(c: &Connection, s: Option<&str>, to: NaiveDate) -> Result<Vec<Log>> {
    read(
        c,
        &Filter {
            student_id: s.map(str::to_owned),
            to: Some(to.to_string()),
            ..Default::default()
        },
        None,
        -1,
    )
}
pub(super) fn read(c: &Connection, f: &Filter, id: Option<&str>, limit: i64) -> Result<Vec<Log>> {
    let mut stmt=c.prepare("SELECT l.id,l.student_id,l.kind,l.logged_on,l.ayah_count,l.page_count,l.fluency_level_id,l.fluency_name_snapshot,l.needs_repeat_snapshot,l.mistake_count,l.notes,l.assessment_record_id,l.void_reason,l.created_at,
x.number,a.number,x.name_local,a.page_number,a.juz_number,y.number,b.number,y.name_local,b.page_number,b.juz_number,a.global_order,b.global_order
FROM recitation_logs l JOIN ayahs a ON a.id=l.start_ayah_id JOIN ayahs b ON b.id=l.end_ayah_id JOIN surahs x ON x.id=a.surah_id JOIN surahs y ON y.id=b.surah_id
WHERE (?1 IS NULL OR l.student_id=?1) AND (?2 IS NULL OR l.logged_on>=?2) AND (?3 IS NULL OR l.logged_on<=?3)
AND (?4 IS NULL OR l.kind=?4) AND (?5 OR l.voided_at IS NULL) AND (?6 IS NULL OR l.id=?6)
AND (?7 IS NULL OR (l.logged_on,l.created_at,l.id)<(SELECT logged_on,created_at,id FROM recitation_logs WHERE id=?7))
ORDER BY l.logged_on DESC,l.created_at DESC,l.id DESC LIMIT ?8")?;
    let mut rows = stmt.query(params![
        f.student_id,
        f.from,
        f.to,
        f.kind,
        f.include_voided.unwrap_or(false),
        id,
        f.cursor,
        limit
    ])?;
    let mut logs = vec![];
    while let Some(r) = rows.next()? {
        logs.push(decode(r)?);
    }
    Ok(logs)
}
fn decode(r: &rusqlite::Row) -> Result<Log> {
    let n = |i: usize| r.get::<_, i32>(i);
    let (x, a, y, b) = (n(14)?, n(15)?, n(19)?, n(20)?);
    let name: String = r.get(16)?;
    let label = if x != y {
        format!("{name} {a} – {} {b}", r.get::<_, String>(21)?)
    } else if a != b {
        format!("{name} {a}–{b}")
    } else {
        format!("{name} {a}")
    };
    let page_count: String = r.get(5)?;
    let pages = decimal::parse(&page_count, "pageCount")?;
    let summary = Summary {
        label,
        ayah_count: n(4)?,
        page_count,
        pages: Pages {
            from: n(17)?,
            to: n(22)?,
        },
        juz: (n(18)?..=n(23)?).collect(),
    };
    let fluency = match r.get(6)? {
        Some(id) => Some(Fluency {
            id,
            name: r.get(7)?,
            needs_repeat: r.get(8)?,
        }),
        None => None,
    };
    let logged_on: String = r.get(3)?;
    let void_reason: Option<String> = r.get(12)?;
    Ok(Log {
        id: r.get(0)?,
        student_id: r.get(1)?,
        kind: r.get(2)?,
        date: time::date(&logged_on, "loggedOn")?,
        logged_on,
        range: AyahRange {
            start: format!("{x}:{a}"),
            end: format!("{y}:{b}"),
        },
        summary,
        fluency,
        mistake_count: r.get(9)?,
        notes: r.get(10)?,
        assessment_record_id: r.get(11)?,
        voided: void_reason.is_some(),
        void_reason,
        created_at: r.get(13)?,
        pages,
        span: (n(24)?, n(25)?),
    })
}
