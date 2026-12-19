use tahfidz_core::db::{self, DbError, SCHEMA_VERSION};

fn temp_path() -> (tempfile::TempDir, std::path::PathBuf) {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("data").join("tahfidz.sqlite");
    (dir, path)
}

#[test]
fn open_creates_file_and_applies_all_migrations() {
    let (_dir, path) = temp_path();

    let conn = db::open(&path).expect("open");

    assert!(path.exists());
    assert_eq!(db::schema_version(&conn).unwrap(), SCHEMA_VERSION);
    let app_name: String = conn
        .query_row("SELECT value FROM app_meta WHERE key = 'app_name'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(app_name, "Mutaba'ah Tahfidz");
}

#[test]
fn open_enables_foreign_keys_and_wal() {
    let (_dir, path) = temp_path();

    let conn = db::open(&path).expect("open");

    let fk: i64 = conn.query_row("PRAGMA foreign_keys", [], |r| r.get(0)).unwrap();
    let mode: String = conn.query_row("PRAGMA journal_mode", [], |r| r.get(0)).unwrap();
    assert_eq!(fk, 1);
    assert_eq!(mode.to_lowercase(), "wal");
}

#[test]
fn reopening_is_idempotent() {
    let (_dir, path) = temp_path();
    drop(db::open(&path).expect("first open"));

    let conn = db::open(&path).expect("second open");

    let rows: i64 = conn
        .query_row("SELECT COUNT(*) FROM app_meta WHERE key = 'app_name'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(rows, 1);
    assert_eq!(db::schema_version(&conn).unwrap(), SCHEMA_VERSION);
}

#[test]
fn refuses_database_from_newer_app_version() {
    let (_dir, path) = temp_path();
    let conn = db::open(&path).expect("open");
    conn.pragma_update(None, "user_version", SCHEMA_VERSION + 1).unwrap();
    drop(conn);

    let err = db::open(&path).expect_err("must refuse newer schema");

    assert!(matches!(err, DbError::NewerSchema { found, .. } if found == SCHEMA_VERSION + 1));
}
