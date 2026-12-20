//! Bahasa Melayu pada teks yang disusun backend: rekap, riwayat, dan isi awal.
use rusqlite::Connection;
use serde_json::json;
use tahfidz_core::{audit, db, mutabaah, quran, reports, rubrics, settings, students};

fn database() -> Connection {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    quran::install(
        &mut c,
        include_str!("../../src-tauri/resources/quran/quran-uthmani.txt"),
        include_str!("../../src-tauri/resources/quran/quran-data.xml"),
    )
    .unwrap();
    c
}
fn malay(c: &mut Connection) {
    settings::update(c, json!({"language":"ms"})).unwrap();
}
fn student(c: &mut Connection) -> (String, String) {
    let g = students::save_group(c, None, "Pagi").unwrap();
    let data = students::StudentInput {
        code: "A".into(),
        name: "Ali".into(),
        group_ids: vec![g.id.clone()],
        ..Default::default()
    };
    (students::save_student(c, None, data).unwrap().id, g.id)
}
fn log(c: &mut Connection, student: &str) {
    let input = json!({"studentId":student,"clientRequestId":tahfidz_core::ids::new(),"kind":"murajaah",
        "loggedOn":"2025-08-04","range":{"start":"2:1","end":"2:20"}});
    mutabaah::create(c, serde_json::from_value(input).unwrap()).unwrap();
}
fn names(c: &Connection) -> Vec<String> {
    let activities = students::activities(c, true).unwrap().into_iter().map(|a| a.name);
    let mut all = activities.chain(students::fluencies(c).unwrap().into_iter().map(|f| f.name)).collect::<Vec<_>>();
    all.sort();
    all
}

#[test]
fn language_defaults_to_indonesian_and_rejects_unknown() {
    let mut c = database();
    let current = |c: &Connection| serde_json::to_value(settings::get(c).unwrap()).unwrap()["language"].clone();
    assert_eq!(current(&c), "id");
    malay(&mut c);
    assert_eq!(current(&c), "ms");
    assert!(settings::update(&mut c, json!({"language":"xx"})).is_err());
    assert_eq!(current(&c), "ms");
}

#[test]
fn guardian_text_is_malay() {
    let mut c = database();
    let (s, _) = student(&mut c);
    log(&mut c, &s);
    malay(&mut c);
    let text = mutabaah::guardian_text(&c, &s, "2025-08-01", "2025-12-31").unwrap().text;
    assert!(text.contains("Ringkasan hafazan Ali"), "{text}");
    assert!(text.contains("1 Ogo 2025 hingga 31 Dis 2025"), "{text}");
    assert!(text.contains("muka surat") && !text.contains("halaman"), "{text}");
    assert!(text.contains("Hari hantar: 1 daripada"), "{text}");
    assert!(!text.contains(','), "desimal Malaysia memakai titik: {text}");
}

#[test]
fn recap_files_are_malay() {
    use calamine::{Data, Reader};
    let mut c = database();
    let (s, group) = student(&mut c);
    log(&mut c, &s);
    malay(&mut c);
    let report = reports::recap_report(&c, &group, "2025-08-01", "2025-08-31").unwrap();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("rekap.xlsx");
    reports::export_recap(path.to_str().unwrap(), &report).unwrap();
    let mut book: calamine::Xlsx<_> = calamine::open_workbook(&path).unwrap();
    let sheet = book.worksheet_range("Ringkasan Hafazan").unwrap();
    let cells = sheet.cells().filter_map(|(_, _, d)| if let Data::String(s) = d { Some(s.as_str()) } else { None });
    let all = cells.collect::<Vec<_>>().join("|");
    for text in ["Pelajar", "Hari hantar", "Tempoh: 1 Ogo 2025 hingga 31 Ogo 2025", "1 pelajar."] {
        assert!(all.contains(text), "{text}: {all}");
    }
    for text in ["Santri", "halaman", "Periode"] {
        assert!(!all.contains(text), "{text}: {all}");
    }
    let pdf = dir.path().join("rekap.pdf");
    reports::export_recap(pdf.to_str().unwrap(), &report).unwrap();
    assert!(std::fs::read(pdf).unwrap().starts_with(b"%PDF-"));
}

#[test]
fn audit_summary_and_search_follow_the_language() {
    let mut c = database();
    student(&mut c);
    malay(&mut c);
    let search = |q: &str| {
        audit::list(&c, audit::Filter { query: Some(q.into()), ..Default::default() }).unwrap().items
    };
    assert_eq!(search("data pelajar")[0].summary, "Data pelajar ditambah.");
    assert!(search("data santri").is_empty());
}

#[test]
fn starter_names_switch_only_before_onboarding_ends() {
    let mut c = database();
    assert!(names(&c).contains(&"Setoran".to_string()));
    malay(&mut c);
    assert_eq!(names(&c), ["Bacaan", "Lancar", "Murajaah", "Perlu diulang", "Sederhana"]);
    settings::update(&mut c, json!({"language":"id"})).unwrap();
    assert!(names(&c).contains(&"Setoran".to_string()) && names(&c).contains(&"Cukup".to_string()));
    settings::update(&mut c, json!({"onboardingCompleted":true})).unwrap();
    malay(&mut c);
    assert!(names(&c).contains(&"Setoran".to_string()), "nama milik guru tidak boleh berubah");
}

#[test]
fn starter_names_chosen_before_the_quran_is_ready() {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    malay(&mut c);
    quran::install(
        &mut c,
        include_str!("../../src-tauri/resources/quran/quran-uthmani.txt"),
        include_str!("../../src-tauri/resources/quran/quran-data.xml"),
    )
    .unwrap();
    assert!(names(&c).contains(&"Bacaan".to_string()));
}

#[test]
fn starter_rubric_differs_only_in_wording() {
    let mut c = database();
    let id = rubrics::create(&mut c, "A", "tahfidz_basic").unwrap();
    malay(&mut c);
    let ms = rubrics::create(&mut c, "B", "tahfidz_basic").unwrap();
    let draft = |r| serde_json::to_value::<rubrics::Rubric>(r).unwrap()["versions"][0].clone();
    let (id, ms) = (draft(id), draft(ms));
    let rules = |v: &serde_json::Value| {
        v["criteria"].as_array().unwrap().iter()
            .flat_map(|c| c["rules"].as_array().unwrap().iter().map(|r| r["deductionPoints"].clone()))
            .collect::<Vec<_>>()
    };
    assert_eq!(rules(&id), rules(&ms));
    assert_eq!(id["criteria"][0]["name"], "Tahfidz & Kelancaran");
    assert_eq!(ms["criteria"][0]["name"], "Hafazan & Kelancaran");
}
