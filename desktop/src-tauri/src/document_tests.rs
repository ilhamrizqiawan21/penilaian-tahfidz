//! Jalur dokumen Android (`content://`) diuji dengan penyimpanan tiruan di memori.
use crate::command_tests::{Fixture, err_code, ok, seeded_ids};
use crate::commands::{backup, reports, students};
use crate::documents::{DocumentInfo, DocumentStore, Documents};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    io,
    path::Path,
    sync::{Arc, Mutex},
};
use tauri::Manager;

const URI: &str = "content://uji/dokumen/1";
const PASSWORD: &str = "kata-sandi-panjang-123";

#[derive(Clone, Default)]
struct Fake {
    files: Arc<Mutex<HashMap<String, Vec<u8>>>>,
    broken: Arc<Mutex<bool>>,
}

impl Fake {
    fn get(&self) -> Option<Vec<u8>> {
        self.files.lock().unwrap().get(URI).cloned()
    }
    fn put(&self, data: &[u8]) {
        self.files.lock().unwrap().insert(URI.into(), data.to_vec());
    }
}

impl DocumentStore for Fake {
    fn info(&self, uri: &str) -> io::Result<DocumentInfo> {
        let files = self.files.lock().unwrap();
        let data = files.get(uri).ok_or(io::ErrorKind::NotFound)?;
        Ok(DocumentInfo { name: "../pilihan guru".into(), size: Some(data.len() as u64) })
    }
    fn read(&self, uri: &str, to: &Path, limit: u64) -> io::Result<()> {
        let files = self.files.lock().unwrap();
        let data = files.get(uri).ok_or(io::ErrorKind::NotFound)?;
        std::fs::write(to, &data[..data.len().min(limit as usize)])
    }
    fn write(&self, uri: &str, from: &Path) -> io::Result<()> {
        if *self.broken.lock().unwrap() {
            return Err(io::Error::other("penuh"));
        }
        self.files.lock().unwrap().insert(uri.into(), std::fs::read(from)?);
        Ok(())
    }
    fn delete(&self, uri: &str) -> io::Result<()> {
        self.files.lock().unwrap().remove(uri);
        Ok(())
    }
}

fn setup() -> (Fixture, Fake) {
    let f = Fixture::new();
    seeded_ids(&f);
    let fake = Fake::default();
    // Android membuat dokumen kosong sebelum command dipanggil.
    fake.put(b"");
    f.app.manage(Documents(Box::new(fake.clone())));
    (f, fake)
}

fn leftovers(f: &Fixture) -> Vec<String> {
    std::fs::read_dir(f.dir.path().join("data"))
        .unwrap()
        .map(|e| e.unwrap().file_name().into_string().unwrap())
        .filter(|n| !n.starts_with(crate::DATABASE_FILE) && !n.starts_with("pre-"))
        .collect()
}

fn backup_input(password: &str) -> Value {
    json!({"path": URI, "password": password})
}

#[test]
fn backup_and_restore_work_through_a_document() {
    let (f, fake) = setup();
    let app = || f.app.handle().clone();
    let run = ok(f.block(backup::backup_create(app(), backup_input(PASSWORD))));
    assert_eq!(run["filePath"], "../pilihan guru");
    assert!(fake.get().unwrap().starts_with(b"MTBACK"));
    assert!(leftovers(&f).is_empty());

    assert_eq!(err_code(f.block(backup::restore_preview(app(), backup_input("kata-sandi-salah-999")))), "validation");
    assert!(leftovers(&f).is_empty());

    let preview = ok(f.block(backup::restore_preview(app(), backup_input(PASSWORD))));
    assert_eq!(preview["counts"]["students"]["incoming"], 1);
    let confirm = json!({"stagingId":preview["stagingId"],"password":PASSWORD,"confirmation":"GANTI DATA"});
    assert_eq!(ok(f.block(backup::restore_confirm(app(), confirm)))["operation"], "restore");
    assert!(leftovers(&f).is_empty());
}

#[test]
fn failed_backup_removes_the_empty_document_and_is_not_recorded() {
    let (f, fake) = setup();
    *fake.broken.lock().unwrap() = true;
    assert_eq!(err_code(f.block(backup::backup_create(f.app.handle().clone(), backup_input(PASSWORD)))), "io");
    assert_eq!(fake.get(), None);
    assert_eq!(ok(backup::backups_list(f.state())), json!([]));
    assert!(leftovers(&f).is_empty());
}

#[test]
fn failed_export_keeps_a_document_that_already_had_content() {
    let (f, fake) = setup();
    fake.put(b"berkas lama");
    *fake.broken.lock().unwrap() = true;
    assert_eq!(err_code(f.block(reports::reports_export_csv(f.app.handle().clone(), json!({"path":URI})))), "io");
    assert_eq!(fake.get().unwrap(), b"berkas lama");
}

#[test]
fn csv_and_recap_exports_write_the_requested_format() {
    let (f, fake) = setup();
    let group = ok(students::group_create(f.state(), json!({"name":"Halaqah"})))["id"].clone();
    let csv = ok(f.block(reports::reports_export_csv(f.app.handle().clone(), json!({"path":URI}))));
    assert_eq!(csv["path"], "../pilihan guru");
    assert!(fake.get().unwrap().starts_with("\u{feff}".as_bytes()));
    for (format, magic) in [("xlsx", &b"PK"[..]), ("pdf", b"%PDF-")] {
        ok(f.block(reports::halaqah_recap_export(
            f.app.handle().clone(),
            json!({"groupId":group,"from":"2026-01-01","to":"2026-01-31","path":URI,"format":format}),
        )));
        assert!(fake.get().unwrap().starts_with(magic));
    }
    assert!(leftovers(&f).is_empty());
}

#[test]
fn documents_are_refused_where_no_store_is_installed() {
    let f = Fixture::new();
    assert_eq!(err_code(f.block(backup::backup_create(f.app.handle().clone(), backup_input(PASSWORD)))), "validation");
}
