use crate::language::Language;
use crate::{
    error::{Result, invalid},
    ids, time,
};
use rusqlite::{Connection, Transaction, params};
use serde::{Deserialize, Serialize};
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Filter {
    pub category: Option<String>,
    pub query: Option<String>,
    pub cursor: Option<String>,
    pub limit: Option<usize>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page<T> {
    pub items: Vec<T>,
    pub next_cursor: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Event {
    pub id: String,
    pub at: String,
    pub category: String,
    pub summary: String,
    /// Nama santri, halaqah, atau pengaturan yang diubah, sesuai data sekarang.
    pub subject: Option<String>,
    pub reason: Option<String>,
}

pub fn record(
    tx: &Transaction<'_>,
    entity: &str,
    id: &str,
    action: &str,
    reason: Option<&str>,
) -> Result<()> {
    let metadata = serde_json::json!({"reason":reason}).to_string();
    tx.execute("INSERT INTO audit_events(id,entity_type,entity_id,action,safe_metadata,created_at) VALUES (?1,?2,?3,?4,?5,?6)",
 params![ids::new(),entity,id,action,metadata,time::now_utc()])?;
    Ok(())
}
fn describe(language: Language, entity: &str, action: &str) -> (&'static str, String) {
    let (category, id, ms) = match entity {
        "recitation_log" | "recitation_target" => ("recitation", "Setoran", "Bacaan"),
        "assessment_record" => ("assessment", "Penilaian", "Penilaian"),
        "student" => ("student", "Data santri", "Data pelajar"),
        "group_membership" => ("student", "Keanggotaan halaqah", "Keahlian halaqah"),
        "study_groups" => ("student", "Halaqah", "Halaqah"),
        "activity_types" => ("settings", "Jenis kegiatan", "Jenis aktiviti"),
        "fluency_levels" => ("settings", "Tingkat kelancaran", "Tahap kelancaran"),
        "backup" => ("backup", "Cadangan", "Sandaran"),
        "calendar" => ("settings", "Kalender libur", "Kalendar cuti"),
        _ => ("settings", "Pengaturan", "Tetapan"),
    };
    let (verb_id, verb_ms) = match action {
        "created" => ("ditambahkan", "ditambah"),
        "archived" => ("diarsipkan", "diarkibkan"),
        "removed" => ("dihapus", "dipadam"),
        "voided" | "cancelled" => ("dibatalkan", "dibatalkan"),
        "restored" => ("dipulihkan", "dipulihkan"),
        "finalized" => ("diselesaikan", "diselesaikan"),
        "revised" => ("direvisi", "disemak semula"),
        _ => ("diubah", "diubah"),
    };
    let (subject, verb) = language.pick((id, verb_id), (ms, verb_ms));
    (category, format!("{subject} {verb}."))
}
fn validated_limit(f: &Filter) -> Result<usize> {
    let limit = f.limit.unwrap_or(50);
    if !(1..=200).contains(&limit) {
        return Err(invalid("limit"));
    }
    if let Some(cat) = f.category.as_deref()
        && !matches!(
            cat,
            "recitation" | "assessment" | "student" | "backup" | "settings"
        )
    {
        return Err(invalid("category"));
    }
    if let Some(id) = &f.cursor
        && !ids::valid(id)
    {
        return Err(invalid("cursor"));
    }
    Ok(limit)
}

const SUBJECT: &str = "CASE e.entity_type
 WHEN 'student' THEN (SELECT name FROM students WHERE id=e.entity_id)
 WHEN 'group_membership' THEN COALESCE((SELECT name FROM students WHERE id=e.entity_id),(SELECT name FROM study_groups WHERE id=e.entity_id))
 WHEN 'study_groups' THEN (SELECT name FROM study_groups WHERE id=e.entity_id)
 WHEN 'activity_types' THEN (SELECT name FROM activity_types WHERE id=e.entity_id)
 WHEN 'fluency_levels' THEN (SELECT name FROM fluency_levels WHERE id=e.entity_id)
 WHEN 'recitation_log' THEN (SELECT s.name FROM recitation_logs x JOIN students s ON s.id=x.student_id WHERE x.id=e.entity_id)
 WHEN 'recitation_target' THEN (SELECT s.name FROM recitation_targets x JOIN students s ON s.id=x.student_id WHERE x.id=e.entity_id)
 WHEN 'assessment_record' THEN (SELECT s.name FROM assessment_records x JOIN students s ON s.id=x.student_id WHERE x.id=e.entity_id)
 END";
pub fn list(c: &Connection, f: Filter) -> Result<Page<Event>> {
    let limit = validated_limit(&f)?;
    let language = crate::settings::get(c)?.language;
    let query = f.query.unwrap_or_default().to_lowercase();
    let mut stmt = c.prepare(&format!(
        "SELECT e.id,e.created_at,e.entity_type,e.action,json_extract(e.safe_metadata,'$.reason'),{SUBJECT}
 FROM audit_events e WHERE ?1 IS NULL OR e.rowid < (SELECT rowid FROM audit_events WHERE id=?1)
 ORDER BY e.rowid DESC",
    ))?;
    let mut rows = stmt.query([f.cursor])?;
    let mut items = Vec::<Event>::new();
    while let Some(row) = rows.next()? {
        let (category, summary) = describe(language, &row.get::<_, String>(2)?, &row.get::<_, String>(3)?);
        let reason: Option<String> = row.get(4)?;
        let subject: Option<String> = row.get(5)?;
        let matches = |text: &Option<String>| {
            text.as_ref()
                .is_some_and(|t| t.to_lowercase().contains(&query))
        };
        if f.category.as_deref().is_some_and(|cat| cat != category)
            || !(summary.to_lowercase().contains(&query)
                || matches(&reason)
                || matches(&subject))
        {
            continue;
        }
        if items.len() == limit {
            let next_cursor = items.last().map(|e| e.id.clone());
            return Ok(Page { items, next_cursor });
        }
        items.push(Event {
            id: row.get(0)?,
            at: row.get(1)?,
            category: category.into(),
            summary,
            subject,
            reason,
        });
    }
    Ok(Page {
        items,
        next_cursor: None,
    })
}
