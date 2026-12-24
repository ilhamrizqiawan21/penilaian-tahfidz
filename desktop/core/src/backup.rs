mod archive;
mod data;
use crate::{
    audit, db,
    error::{CoreError, Result, invalid},
    ids, time,
};
use data::{TABLES, snapshot, sources};
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{collections::BTreeMap, path::Path};
type Tables = BTreeMap<String, Vec<Vec<Value>>>;
#[cfg(test)]
#[test]
fn refuses_incompatible_schema() {
    let mut conn = db::open(":memory:".as_ref()).unwrap();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("schema.mtbackup");
    let mut archive = snapshot(&mut conn).unwrap();
    archive.manifest.schema_version += 1;
    archive::save(&path, "sandi sintetis", &archive).unwrap();
    assert!(matches!(
        preview(&mut conn, &path, "sandi sintetis"),
        Err(CoreError::Validation(_))
    ));
    assert!(list(&conn).unwrap().is_empty());
}
#[derive(Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    schema_version: u32,
    app_version: String,
    checksum: String,
    counts: BTreeMap<String, usize>,
    sources: Vec<String>,
}
#[derive(Serialize, Deserialize)]
struct Archive {
    manifest: Manifest,
    tables: Tables,
}
fn manifest(tables: &Tables, sources: Vec<String>, app_version: String) -> Result<Manifest> {
    if tables.len() != TABLES.len() || TABLES.iter().any(|&k| !tables.contains_key(k)) {
        return Err(invalid("path"));
    }
    Ok(Manifest {
        schema_version: db::SCHEMA_VERSION,
        app_version,
        sources,
        checksum: archive::digest(&serde_json::to_vec(tables)?),
        counts: tables.iter().map(|(k, v)| (k.clone(), v.len())).collect(),
    })
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupRun {
    pub id: String,
    pub operation: String,
    pub status: String,
    pub file_path: Option<String>,
    started_at: String,
    completed_at: Option<String>,
    error_code: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preview {
    pub staging_id: String,
    pub manifest: Manifest,
    pub counts: BTreeMap<String, Count>,
}
#[derive(Serialize)]
pub struct Count {
    pub current: i64,
    pub incoming: usize,
}
fn run(r: &rusqlite::Row<'_>) -> rusqlite::Result<BackupRun> {
    Ok(BackupRun {
        id: r.get(0)?,
        operation: r.get(1)?,
        status: r.get(2)?,
        file_path: r.get(3)?,
        started_at: r.get(4)?,
        completed_at: r.get(5)?,
        error_code: r.get(6)?,
    })
}
pub fn list(c: &Connection) -> Result<Vec<BackupRun>> {
    Ok(c.prepare("SELECT id,operation,status,file_path,started_at,completed_at,error_code FROM backup_runs WHERE status NOT IN ('staged','expired') ORDER BY started_at DESC,rowid DESC LIMIT 30")?.query_map([],run)?.collect::<rusqlite::Result<_>>()?)
}
fn record(
    tx: &rusqlite::Transaction<'_>,
    path: &Path,
    manifest: &Manifest,
    checksum: &str,
    operation: &str,
) -> Result<BackupRun> {
    let staged = operation == "restore";
    let id = ids::new();
    let now = time::now_utc();
    let row=tx.query_row("INSERT INTO backup_runs(id,operation,status,file_path,manifest,checksum,started_at,completed_at) VALUES(?,?,?,?,?,?,?,?) RETURNING id,operation,status,file_path,started_at,completed_at,error_code",params![id,operation,if staged{"staged"}else{"ready"},path.to_str().ok_or_else(||invalid("path"))?,serde_json::to_string(manifest)?,checksum,now,(!staged).then_some(&now)],run)?;
    if !staged {
        audit::record(tx, "backup", &id, "created", None)?
    }
    Ok(row)
}
/// Ukuran terbesar berkas cadangan yang diterima.
pub const MAX_FILE_BYTES: u64 = archive::LIMIT as u64;
pub fn create(c: &mut Connection, path: &Path, password: &str) -> Result<BackupRun> {
    let location = path.to_str().ok_or_else(|| invalid("path"))?;
    create_delivered(c, path, location, password, || Ok(()))
}
/// Seperti [`create`], tetapi `deliver` memindahkan arsip dari `file` ke tempat bernama `location`.
/// Cadangan hanya tercatat bila pengiriman berhasil.
pub fn create_delivered(
    c: &mut Connection,
    file: &Path,
    location: &str,
    password: &str,
    deliver: impl FnOnce() -> std::io::Result<()>,
) -> Result<BackupRun> {
    let data = snapshot(c)?;
    let checksum = archive::save(file, password, &data)?;
    deliver()?;
    db::tx::write(c, |tx| {
        record(tx, Path::new(location), &data.manifest, &checksum, "backup")
    })
}
pub fn preview(c: &mut Connection, path: &Path, password: &str) -> Result<Preview> {
    let (data, checksum) = archive::read(path, password)?;
    db::tx::write(c, |tx| {
        if sources(tx)? != data.manifest.sources {
            return Err(invalid("path"));
        }
        let mut counts = BTreeMap::new();
        for &table in TABLES {
            let current =
                tx.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))?;
            counts.insert(
                table.to_owned(),
                Count {
                    current,
                    incoming: data.tables[table].len(),
                },
            );
        }
        tx.execute("UPDATE backup_runs SET status='expired' WHERE status='staged' AND julianday(started_at)<=julianday('now','-30 minutes')",[])?;
        let stage = record(tx, path, &data.manifest, &checksum, "restore")?;
        Ok(Preview {
            staging_id: stage.id,
            manifest: data.manifest,
            counts,
        })
    })
}
fn stage(c: &Connection, id: &str) -> Result<(String, String)> {
    c.query_row("SELECT file_path,checksum FROM backup_runs WHERE id=? AND operation='restore' AND status='staged' AND julianday(started_at)>julianday('now','-30 minutes')",[id],|r|Ok((r.get(0)?,r.get(1)?))).optional()?.ok_or_else(||invalid("stagingId"))
}
fn version(c: &Connection) -> Result<i64> {
    Ok(c.query_row("PRAGMA data_version", [], |r| r.get(0))?)
}
pub fn confirm(
    c: &mut Connection,
    dir: &Path,
    id: &str,
    password: &str,
    confirmation: &str,
) -> Result<BackupRun> {
    if confirmation != "GANTI DATA" {
        return Err(invalid("confirmation"));
    }
    let staged = stage(c, id)?;
    let (incoming, checksum) = archive::read(Path::new(&staged.0), password)?;
    if checksum != staged.1 {
        return Err(invalid("path"));
    }
    let before = version(c)?;
    let old = snapshot(c)?;
    if old.manifest.sources != incoming.manifest.sources {
        return Err(invalid("path"));
    }
    let path = dir.join(format!("pre-{}.mtbackup", ids::new()));
    let hash = archive::save(&path, password, &old)?;
    let result = db::tx::write(c, |tx| {
        if stage(tx, id)? != staged || version(tx)? != before {
            return Err(CoreError::InvalidState(
                "Data berubah. Ulangi pemulihan.".into(),
            ));
        }
        let auto = record(tx, &path, &old.manifest, &hash, "auto")?;
        data::replace(tx, incoming)?;
        audit::record(tx, "backup", id, "restored", None)?;
        Ok(tx.query_row("UPDATE backup_runs SET status='complete',completed_at=?,pre_restore_backup_id=? WHERE id=? RETURNING id,operation,status,file_path,started_at,completed_at,error_code",params![time::now_utc(),auto.id,id],run)?)
    });
    // The transaction also rolls back the registration of this new file.
    if result.is_err() {
        std::fs::remove_file(path)?;
    }
    result
}
