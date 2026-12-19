use super::*;
use rusqlite::types::ValueRef;
// Only compiled table names are used as identifiers. Parent versions are removed
// first and inserted last so child triggers see no published parent.
pub(super) const TABLES: &[&str] = &[
    "program_versions",
    "rubric_versions",
    "settings",
    "students",
    "study_groups",
    "group_memberships",
    "activity_types",
    "fluency_levels",
    "programs",
    "program_ranges",
    "enrollments",
    "rubrics",
    "criteria",
    "mistake_rules",
    "grade_bands",
    "assessment_records",
    "assessments",
    "assessment_ranges",
    "criterion_scores",
    "annotations",
    "recitation_logs",
    "recitation_targets",
    "off_days",
    "weekly_off_days",
    "audit_events",
];

pub(super) fn sources(c: &Connection) -> Result<Vec<String>> {
    let mut stmt=c.prepare("SELECT json_array(d.text_checksum,d.metadata_checksum,d.validation_status,e.checksum,e.version,e.status) FROM quran_datasets d LEFT JOIN mushaf_editions e ON e.dataset_id=d.id ORDER BY 1")?;
    Ok(stmt
        .query_map([], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?)
}
// IDs are installation-specific. Store only the natural keys of referenced rows.
fn reference(column: &str) -> Option<(&'static str, &'static str)> {
    match column {
        "dataset_id" => Some((
            "SELECT json_array(text_checksum,metadata_checksum) FROM quran_datasets WHERE id=?",
            "SELECT id FROM quran_datasets WHERE text_checksum=json_extract(?1,'$[0]') AND metadata_checksum=json_extract(?1,'$[1]')",
        )),
        "edition_id" => Some((
            "SELECT json_array(d.text_checksum,d.metadata_checksum,e.checksum,e.version,e.status) FROM mushaf_editions e JOIN quran_datasets d ON d.id=e.dataset_id WHERE e.id=?",
            "SELECT e.id FROM mushaf_editions e JOIN quran_datasets d ON d.id=e.dataset_id WHERE json_array(d.text_checksum,d.metadata_checksum,e.checksum,e.version,e.status)=?",
        )),
        "edition_word_id" => Some((
            "SELECT json_array(d.text_checksum,d.metadata_checksum,e.checksum,e.version,e.status,w.source_word_key) FROM edition_words w JOIN mushaf_editions e ON e.id=w.edition_id JOIN quran_datasets d ON d.id=e.dataset_id WHERE w.id=?",
            "SELECT w.id FROM mushaf_editions e JOIN quran_datasets d ON d.id=e.dataset_id JOIN edition_words w ON w.edition_id=e.id WHERE w.source_word_key=json_extract(?1,'$[5]') AND json_array(d.text_checksum,d.metadata_checksum,e.checksum,e.version,e.status)=json_remove(?1,'$[5]')",
        )),
        "ayah_id" | "start_ayah_id" | "end_ayah_id" | "last_ayah_id" => Some((
            "SELECT json_array(d.text_checksum,d.metadata_checksum,a.global_order) FROM ayahs a JOIN quran_datasets d ON d.id=a.dataset_id WHERE a.id=?",
            "SELECT a.id FROM quran_datasets d JOIN ayahs a ON a.dataset_id=d.id WHERE d.text_checksum=json_extract(?1,'$[0]') AND d.metadata_checksum=json_extract(?1,'$[1]') AND a.global_order=json_extract(?1,'$[2]')",
        )),
        _ => None,
    }
}
fn translate(c: &Connection, column: &str, value: &str, incoming: bool) -> Result<String> {
    let Some((encode, decode)) = reference(column) else {
        return Ok(value.to_owned());
    };
    let mut stmt = c.prepare_cached(if incoming { decode } else { encode })?;
    let mut rows = stmt.query([value])?;
    let id = rows.next()?.ok_or_else(|| invalid("path"))?.get(0)?;
    if rows.next()?.is_some() {
        return Err(invalid("path"));
    }
    Ok(id)
}
pub(super) fn snapshot(c: &mut Connection) -> Result<Archive> {
    let tx = c.transaction()?;
    let mut tables = Tables::new();
    for &table in TABLES {
        let mut stmt = tx.prepare(&format!("SELECT * FROM {table} ORDER BY rowid"))?;
        let names = stmt.column_names().map(str::to_owned).collect::<Vec<_>>();
        let mut rows = stmt.query([])?;
        let mut all = Vec::new();
        while let Some(row) = rows.next()? {
            let mut cells = Vec::new();
            for (i, col) in names.iter().enumerate() {
                cells.push(match row.get_ref(i)? {
                    ValueRef::Null => Value::Null,
                    ValueRef::Integer(n) => n.into(),
                    ValueRef::Text(_) => translate(
                        &tx,
                        col,
                        row.get_ref(i)?.as_str().map_err(|_| invalid("path"))?,
                        false,
                    )?
                    .into(),
                    _ => return Err(invalid("path")),
                });
            }
            all.push(cells);
        }
        tables.insert(table.into(), all);
    }
    let manifest = manifest(&tables, sources(&tx)?, env!("CARGO_PKG_VERSION").into())?;
    tx.commit()?;
    Ok(Archive { manifest, tables })
}
pub(super) fn replace(tx: &rusqlite::Transaction<'_>, data: Archive) -> Result<()> {
    tx.execute_batch("PRAGMA defer_foreign_keys=ON")?;
    // Suspend only the two parent DELETE guards inside this atomic replacement.
    // DDL is transactional. Audit events remain append-only.
    let guards=tx.prepare("SELECT sql FROM sqlite_schema WHERE type='trigger' AND name IN ('program_versions_immutable_delete','rubric_versions_immutable_delete')")?.query_map([],|r|r.get::<_,String>(0))?.collect::<rusqlite::Result<Vec<_>>>()?;
    tx.execute_batch("DROP TRIGGER program_versions_immutable_delete; DROP TRIGGER rubric_versions_immutable_delete;")?;
    for &table in TABLES {
        if table != "audit_events" {
            tx.execute(&format!("DELETE FROM {table}"), [])?;
        }
    }
    for guard in guards {
        tx.execute_batch(&guard)?;
    }
    for &table in TABLES.iter().rev() {
        let schema = tx.prepare(&format!("SELECT * FROM {table} LIMIT 0"))?;
        let names = schema.column_names().collect::<Vec<_>>();
        let marks = vec!["?"; names.len()].join(",");
        let suffix = if table == "audit_events" {
            " ON CONFLICT(id) DO NOTHING"
        } else {
            ""
        };
        let mut insert = tx.prepare(&format!("INSERT INTO {table} VALUES({marks}){suffix}"))?;
        for row in &data.tables[table] {
            if row.len() != names.len() {
                return Err(invalid("path"));
            }
            let mut values = Vec::new();
            for (col, v) in names.iter().zip(row) {
                use rusqlite::types::Value as Sql;
                values.push(match v {
                    Value::Null => Sql::Null,
                    Value::String(s) => Sql::Text(translate(tx, col, s, true)?),
                    Value::Number(n) => Sql::Integer(n.as_i64().ok_or_else(|| invalid("path"))?),
                    _ => return Err(invalid("path")),
                });
            }
            insert.execute(rusqlite::params_from_iter(values))?;
        }
    }
    if tx.prepare("PRAGMA foreign_key_check")?.exists([])? {
        return Err(invalid("path"));
    }
    Ok(())
}
