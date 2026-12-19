use tahfidz_core::{backup::*, db, error::CoreError, rusqlite::Connection};
const PW: &str = "uji-sintetis-123";
fn name(c: &Connection) -> String {
    c.query_row("SELECT name FROM students", [], |r| r.get(0))
        .unwrap()
}
#[test]
fn encrypted_restore() {
    let d = tempfile::tempdir().unwrap();
    let mut c = db::open(&d.path().join("test.db")).unwrap();
    let p = d.path().join("data.mtbackup");
    c.execute("INSERT INTO students(id,code,name,created_at,updated_at) VALUES('a','1','Santri sintetis','x','x')",[]).unwrap();
    assert!(create(&mut c, &p, "pendek").is_err());
    create(&mut c, &p, PW).unwrap();
    let bytes = std::fs::read(&p).unwrap();
    assert!(!String::from_utf8_lossy(&bytes).contains("Santri"));
    c.execute("UPDATE students SET name='Baru'", []).unwrap();
    assert!(matches!(
        preview(&mut c, &p, "sandi salah sekali"),
        Err(CoreError::Validation(e)) if e.field == "password" && e.message.contains("Kata sandi salah")
    ));
    std::fs::write(&p, &bytes[..bytes.len() - 1]).unwrap();
    assert!(matches!(
        preview(&mut c, &p, PW),
        Err(CoreError::Validation(_))
    ));
    std::fs::write(&p, bytes).unwrap();
    let id = preview(&mut c, &p, PW).unwrap().staging_id;
    assert!(confirm(&mut c, d.path(), &id, PW, "GANTI").is_err());
    assert!(confirm(&mut c, d.path(), &id, "sandi salah sekali", "GANTI DATA").is_err());
    c.execute_batch(
        "CREATE TRIGGER fail BEFORE INSERT ON students BEGIN SELECT RAISE(ABORT,'fail'); END;",
    )
    .unwrap();
    assert!(confirm(&mut c, d.path(), &id, PW, "GANTI DATA").is_err());
    assert_eq!(name(&c), "Baru");
    assert!(!d.path().read_dir().unwrap().any(|entry| {
        entry
            .unwrap()
            .file_name()
            .to_string_lossy()
            .starts_with("pre-")
    }));
    c.execute_batch("DROP TRIGGER fail").unwrap();
    confirm(&mut c, d.path(), &id, PW, "GANTI DATA").unwrap();
    assert_eq!(name(&c), "Santri sintetis");
    assert!(confirm(&mut c, d.path(), &id, PW, "GANTI DATA").is_err());
    let runs = list(&c).unwrap();
    let auto = runs.iter().find(|r| r.operation == "auto").unwrap();
    assert!(std::path::Path::new(auto.file_path.as_ref().unwrap()).exists());
    assert_eq!(
        c.query_row(
            "SELECT count(*) FROM audit_events WHERE entity_type='backup'",
            [],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        3
    );
}
