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
fn describe(entity: &str, action: &str) -> (&'static str, String) {
    let (category, subject) = match entity {
        "recitation_log" | "recitation_target" => ("recitation", "Setoran"),
        "assessment_record" => ("assessment", "Penilaian"),
        "student" => ("student", "Data santri"),
        "group_membership" => ("student", "Keanggotaan halaqah"),
        "study_groups" => ("student", "Halaqah"),
        "activity_types" => ("settings", "Jenis kegiatan"),
        "fluency_levels" => ("settings", "Tingkat kelancaran"),
        "backup" => ("backup", "Cadangan"),
        "calendar" => ("settings", "Kalender libur"),
        _ => ("settings", "Pengaturan"),
    };
    let verb = match action {
        "created" => "ditambahkan",
        "archived" => "diarsipkan",
        "removed" => "dihapus",
        "voided" | "cancelled" => "dibatalkan",
        "restored" => "dipulihkan",
        "finalized" => "diselesaikan",
        "revised" => "direvisi",
        _ => "diubah",
    };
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

pub fn list(c: &Connection, f: Filter) -> Result<Page<Event>> {
    let limit = validated_limit(&f)?;
    let query = f.query.unwrap_or_default().to_lowercase();
    let mut stmt = c.prepare(
        "SELECT id,created_at,entity_type,action,json_extract(safe_metadata,'$.reason')
 FROM audit_events WHERE ?1 IS NULL OR rowid < (SELECT rowid FROM audit_events WHERE id=?1)
 ORDER BY rowid DESC",
    )?;
    let mut rows = stmt.query([f.cursor])?;
    let mut items = Vec::<Event>::new();
    while let Some(row) = rows.next()? {
        let (category, summary) = describe(&row.get::<_, String>(2)?, &row.get::<_, String>(3)?);
        let reason: Option<String> = row.get(4)?;
        if f.category.as_deref().is_some_and(|cat| cat != category)
            || !(summary.to_lowercase().contains(&query)
                || reason
                    .as_ref()
                    .is_some_and(|r| r.to_lowercase().contains(&query)))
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
            reason,
        });
    }
    Ok(Page {
        items,
        next_cursor: None,
    })
}
