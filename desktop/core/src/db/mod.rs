//! Koneksi SQLite dan migrasi berurutan berbasis `PRAGMA user_version`.

pub mod tx;
use std::path::{Path, PathBuf};

use rusqlite::{Connection, TransactionBehavior};

/// Migrasi berurutan. Indeks + 1 adalah versi skema setelah migrasi dijalankan.
/// Jangan mengubah migrasi yang sudah dirilis; tambahkan migrasi baru.
const MIGRATIONS: &[&str] = &[
    include_str!("migrations/0001_app_meta.sql"),
    include_str!("migrations/0002_reference.sql"),
    include_str!("migrations/0003_master.sql"),
    include_str!("migrations/0004_rubrics.sql"),
    include_str!("migrations/0005_assessments.sql"),
    include_str!("migrations/0006_mutabaah.sql"),
    include_str!("migrations/0007_backup.sql"),
    include_str!("migrations/0008_fk_indexes.sql"),
];

/// Versi skema yang dipahami build ini.
pub const SCHEMA_VERSION: u32 = MIGRATIONS.len() as u32;

const BUSY_TIMEOUT_MS: u64 = 5_000;

#[derive(Debug, thiserror::Error)]
pub enum DbError {
    #[error("Folder data tidak dapat dibuat di {path}: {source}")]
    CreateDir {
        path: PathBuf,
        source: std::io::Error,
    },
    #[error(
        "Database dibuat oleh versi aplikasi yang lebih baru (skema {found}, aplikasi ini {supported}). Perbarui aplikasi."
    )]
    NewerSchema { found: u32, supported: u32 },
    #[error("Kesalahan database: {0}")]
    Sqlite(#[from] rusqlite::Error),
}

/// Membuka (atau membuat) database, mengaktifkan pengaturan wajib, lalu menjalankan migrasi yang tertunda.
pub fn open(path: &Path) -> Result<Connection, DbError> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|source| DbError::CreateDir {
            path: parent.to_path_buf(),
            source,
        })?;
    }
    let mut conn = Connection::open(path)?;
    configure(&conn)?;
    migrate(&mut conn)?;
    conn.execute_batch(crate::quran::REFERENCE_FIXUPS)?;
    Ok(conn)
}

pub fn schema_version(conn: &Connection) -> Result<u32, DbError> {
    Ok(conn.pragma_query_value(None, "user_version", |r| r.get(0))?)
}

fn configure(conn: &Connection) -> Result<(), DbError> {
    conn.busy_timeout(std::time::Duration::from_millis(BUSY_TIMEOUT_MS))?;
    conn.pragma_update(None, "foreign_keys", true)?;
    // REPLACE juga harus menjalankan trigger DELETE pada riwayat dan versi terbit.
    conn.pragma_update(None, "recursive_triggers", true)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    Ok(())
}

fn migrate(conn: &mut Connection) -> Result<(), DbError> {
    let current = schema_version(conn)?;
    if current > SCHEMA_VERSION {
        return Err(DbError::NewerSchema {
            found: current,
            supported: SCHEMA_VERSION,
        });
    }
    for (index, sql) in MIGRATIONS.iter().enumerate().skip(current as usize) {
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", index as u32 + 1)?;
        tx.commit()?;
    }
    Ok(())
}
