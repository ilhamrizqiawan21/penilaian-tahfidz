use crate::error::AppError;
use serde_json::{json, to_value};
use tahfidz_core::error::{CoreError, invalid};
#[test]
fn serializes_safe_errors() {
    let e = to_value(AppError::from(invalid("theme"))).unwrap();
    assert_eq!(e["code"], "validation");
    assert!(e["fields"]["theme"].is_string());
    let e = to_value(AppError::from(CoreError::Conflict {
        current: json!({"revision":2}),
    }))
    .unwrap();
    assert_eq!(e["current"]["revision"], 2);
    let e = to_value(AppError::from(CoreError::Io(std::io::Error::other(
        "private",
    ))))
    .unwrap();
    assert_eq!(e["code"], "io");
    assert!(!e.to_string().contains("private"));
}
#[test]
fn settings_are_camel_case() {
    let v = to_value(crate::dto::Settings::from(
        tahfidz_core::settings::Settings::default(),
    ))
    .unwrap();
    assert_eq!(v["quranFontSize"], 28);
    assert_eq!(v["weekStartsOn"], "monday");
    assert_eq!(v.as_object().unwrap().len(), 11);
}

#[test]
fn setup_status_during_write_and_after_import() {
    use crate::{commands::system::status, state::AppState};
    use tahfidz_core::db;
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("test.sqlite");
    let state = AppState::new(db::open(&path).unwrap(), path.clone());
    db::tx::write(&mut db::open(&path).unwrap(), |_| {
        assert_eq!(status(&state).unwrap().quran, "importing");
        Ok(())
    })
    .unwrap();
    crate::import_resources(
        &state,
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("resources/quran")
            .as_path(),
    )
    .unwrap();
    let ready = to_value(status(&state).unwrap()).unwrap();
    assert_eq!(ready["quran"], "ready");
    assert!(ready["quranError"].is_null());
    let page = to_value(tahfidz_core::quran::page(&state.conn().unwrap(), 1).unwrap()).unwrap();
    assert_eq!(page["surahsStarting"], json!([1]));
    assert!(page["ayahs"][0].get("id").is_none());
}

#[test]
fn setup_failure_has_a_message() {
    let state = crate::state::AppState::new(
        tahfidz_core::db::open(":memory:".as_ref()).unwrap(),
        Default::default(),
    );
    state.import_error.set("Impor gagal.").unwrap();
    let status = crate::commands::system::status(&state).unwrap();
    assert_eq!(status.quran, "failed");
    assert_eq!(status.quran_error, Some("Impor gagal."));
}
