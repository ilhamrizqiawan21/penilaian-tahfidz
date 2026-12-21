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
    assert_eq!(v["language"], "id");
    assert_eq!(v.as_object().unwrap().len(), 12);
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
fn android_embedded_quran_survives_reopening_database() {
    use crate::{commands::system::status, state::AppState};
    use tahfidz_core::{db, quran};
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("data").join(crate::DATABASE_FILE);
    let state = AppState::new(db::open(&path).unwrap(), path.clone());
    crate::import_android_resources(&state).unwrap();
    drop(state);

    let reopened = AppState::new(db::open(&path).unwrap(), path);
    assert_eq!(status(&reopened).unwrap().quran, "ready");
    let conn = reopened.conn().unwrap();
    assert_eq!(quran::surahs(&conn).unwrap().len(), 114);
    let last_page = quran::page(&conn, 604).unwrap();
    assert_eq!(last_page.ayahs.last().unwrap().surah, 114);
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

#[test]
fn students_list_carries_flat_student_and_juz_map() {
    use crate::commands::students::list_with_juz;
    use tahfidz_core::{db, quran, students};
    let mut conn = db::open(":memory:".as_ref()).unwrap();
    let input = || students::StudentInput {
        code: "A".into(),
        name: "Ali".into(),
        ..Default::default()
    };
    students::save_student(&mut conn, None, input()).unwrap();
    let before = to_value(list_with_juz(&conn, Default::default()).unwrap()).unwrap();
    assert_eq!(before["items"][0]["juzMap"], json!([]));
    quran::install(
        &mut conn,
        include_str!("../resources/quran/quran-uthmani.txt"),
        include_str!("../resources/quran/quran-data.xml"),
    )
    .unwrap();
    let page = to_value(list_with_juz(&conn, Default::default()).unwrap()).unwrap();
    let item = &page["items"][0];
    assert_eq!(item["name"], "Ali");
    assert!(item["groups"].is_array());
    assert_eq!(item["juzMap"].as_array().unwrap().len(), 30);
    assert_eq!(item["juzMap"][0], json!({"juz": 1, "percent": 0, "status": "none"}));
    assert!(page["nextCursor"].is_null());
}
