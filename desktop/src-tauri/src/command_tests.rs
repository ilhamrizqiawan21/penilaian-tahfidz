//! Tes command Tauri lewat runtime tiruan: masukan JSON persis seperti dari client.ts.
use crate::commands::{assessments, backup, mutabaah, programs, quran, reports, rubrics, students, system};
use crate::error::AppResult;
use crate::state::AppState;
use serde::Serialize;
use serde_json::{Value, json};
use tauri::test::{MockRuntime, mock_builder, mock_context, noop_assets};
use tauri::{App, Manager};

const DAY: &str = "2026-01-12";

pub(crate) struct Fixture {
    pub(crate) app: App<MockRuntime>,
    pub(crate) dir: tempfile::TempDir,
}

impl Fixture {
    pub(crate) fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("data").join(crate::DATABASE_FILE);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let state = AppState::new(tahfidz_core::db::open(&path).unwrap(), path);
        let quran_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("resources/quran");
        crate::import_resources(&state, &quran_dir).unwrap();
        tahfidz_core::seed::ensure(&mut state.conn().unwrap()).unwrap();
        let app = mock_builder()
            .manage(state)
            .build(mock_context(noop_assets()))
            .unwrap();
        Self { app, dir }
    }

    pub(crate) fn state(&self) -> tauri::State<'_, AppState> {
        self.app.state::<AppState>()
    }

    pub(crate) fn block<T>(&self, fut: impl std::future::Future<Output = AppResult<T>>) -> AppResult<T> {
        tauri::async_runtime::block_on(fut)
    }
}

/// Ubah hasil command menjadi JSON seperti yang diterima layar; galat ikut diserialisasi.
pub(crate) fn ok<T: Serialize>(r: AppResult<T>) -> Value {
    match r {
        Ok(v) => serde_json::to_value(v).unwrap(),
        Err(e) => panic!("command gagal: {}", serde_json::to_value(e).unwrap()),
    }
}

fn err_json<T>(r: AppResult<T>) -> Value {
    match r {
        Ok(_) => panic!("seharusnya gagal"),
        Err(e) => serde_json::to_value(e).unwrap(),
    }
}

pub(crate) fn err_code<T>(r: AppResult<T>) -> String {
    err_json(r)["code"].as_str().unwrap().to_owned()
}

fn id(v: &Value) -> String {
    v["id"].as_str().unwrap().to_owned()
}

#[test]
fn system_commands_round_trip_settings_and_calendar() {
    let f = Fixture::new();
    let info = ok(system::app_info(f.state()));
    assert_eq!(info["appName"], "Mutaba’ah Tahfidz");
    assert!(info["schemaVersion"].as_u64().unwrap() > 0);
    assert!(info["dataPath"].as_str().unwrap().ends_with(crate::DATABASE_FILE));

    let status = ok(system::setup_status(f.state()));
    assert_eq!(status["quran"], "ready");
    assert_eq!(status["onboardingCompleted"], false);

    assert_eq!(ok(system::settings_get(f.state()))["timezone"], "Asia/Jakarta");
    let updated = ok(system::settings_update(
        f.state(),
        json!({"teacherName":"Ustadz Ahmad","onboardingCompleted":true,"theme":"dark"}),
    ));
    assert_eq!(updated["teacherName"], "Ustadz Ahmad");
    assert_eq!(updated["theme"], "dark");
    assert_eq!(err_code(system::settings_update(f.state(), json!({"theme":"neon"}))), "validation");

    ok(system::off_day_set(f.state(), json!({"day":"2026-01-01","label":"Tahun baru"})));
    ok(system::weekly_off_days_set(f.state(), json!({"weekdays":[5]})));
    let cal = ok(system::calendar_get(f.state(), json!({"month":"2026-01"})));
    assert_eq!(cal["offDays"], json!([{"day":"2026-01-01","label":"Tahun baru"}]));
    assert_eq!(cal["weeklyOffDays"], json!([5]));
    ok(system::off_day_remove(f.state(), json!({"day":"2026-01-01"})));
    let cal = ok(system::calendar_get(f.state(), json!({"month":"2026-01"})));
    assert_eq!(cal["offDays"], json!([]));

    let audit = ok(system::audit_events_list(f.state(), json!({"category":"settings"})));
    assert!(!audit["items"].as_array().unwrap().is_empty());
    assert_eq!(err_code(system::calendar_get(f.state(), json!({"bulan":"2026-01"}))), "validation");
}

#[test]
fn quran_commands_read_bundled_reference() {
    let f = Fixture::new();
    assert_eq!(ok(quran::quran_surahs(f.state())).as_array().unwrap().len(), 114);
    assert_eq!(ok(quran::quran_juz(f.state())).as_array().unwrap().len(), 30);
    assert_eq!(ok(quran::quran_page(f.state(), json!({"page":1})))["page"], 1);
    let ayahs = ok(quran::quran_ayahs(f.state(), json!({"range":{"start":"1:1","end":"1:7"}})));
    assert_eq!(ayahs.as_array().unwrap().len(), 7);
    let summary = ok(quran::quran_range_summary(
        f.state(),
        json!({"ranges":[{"start":"2:1","end":"2:5"}]}),
    ));
    assert_eq!(summary["ayahCount"], 5);
    assert_eq!(quran::quran_attribution()["url"], "https://tanzil.net/");
    assert_eq!(err_code(quran::quran_page(f.state(), json!({"page":"satu"}))), "validation");
}

#[test]
fn master_data_commands_cover_groups_activities_and_fluency() {
    let f = Fixture::new();
    let group = ok(students::group_create(f.state(), json!({"name":"Halaqah Umar"})));
    let renamed = ok(students::group_update(f.state(), json!({"id":id(&group),"name":"Halaqah Ali"})));
    assert_eq!(renamed["name"], "Halaqah Ali");
    let student = ok(students::student_create(
        f.state(),
        json!({"code":"S01","name":"Ahmad","gender":"male","guardianName":null,
               "guardianPhone":null,"notes":null,"groupIds":[id(&group)]}),
    ));
    assert_eq!(student["groups"][0]["name"], "Halaqah Ali");
    let edited = ok(students::student_update(
        f.state(),
        json!({"id":id(&student),"code":"S01","name":"Ahmad Fauzi","gender":"male",
               "guardianName":"Bapak Fauzi","guardianPhone":"081234567890","notes":null,"groupIds":[]}),
    ));
    assert_eq!(edited["guardianName"], "Bapak Fauzi");
    assert_eq!(ok(students::student_get(f.state(), json!({"id":id(&student)})))["name"], "Ahmad Fauzi");
    assert_eq!(ok(students::student_archive(f.state(), json!({"id":id(&student)})))["archived"], true);
    let listed = ok(students::students_list(f.state(), json!({"includeArchived":true})));
    assert_eq!(listed["items"][0]["juzMap"].as_array().unwrap().len(), 30);
    assert_eq!(ok(students::student_restore(f.state(), json!({"id":id(&student)})))["archived"], false);

    assert_eq!(ok(students::groups_list(f.state(), json!({})))[0]["name"], "Halaqah Ali");
    assert_eq!(ok(students::group_archive(f.state(), json!({"id":id(&group)})))["archived"], true);
    assert_eq!(ok(students::groups_list(f.state(), json!({"includeArchived":true}))).as_array().unwrap().len(), 1);
    assert_eq!(ok(students::group_restore(f.state(), json!({"id":id(&group)})))["archived"], false);
    assert_eq!(err_code(students::group_create(f.state(), json!({"name":"halaqah ali"}))), "validation");
    ok(students::group_archive(f.state(), json!({"id":id(&group)})));

    let activity = ok(students::activity_type_create(
        f.state(),
        json!({"name":"Tasmi'","countsTowardProgress":true}),
    ));
    let activity = ok(students::activity_type_update(
        f.state(),
        json!({"id":id(&activity),"name":"Tasmi' pekanan","countsTowardProgress":false}),
    ));
    assert_eq!(activity["countsTowardProgress"], false);
    assert_eq!(ok(students::activity_type_archive(f.state(), json!({"id":id(&activity)})))["archived"], true);
    assert_eq!(ok(students::activity_types_list(f.state(), json!({}))).as_array().unwrap().len(), 2);

    let level = ok(students::fluency_level_create(
        f.state(),
        json!({"name":"Mumtaz","needsRepeat":false,"sortOrder":null}),
    ));
    let level = ok(students::fluency_level_update(
        f.state(),
        json!({"id":id(&level),"name":"Sangat lancar","needsRepeat":false,"sortOrder":null}),
    ));
    let mut ids: Vec<String> = ok(students::fluency_levels_list(f.state()))
        .as_array()
        .unwrap()
        .iter()
        .map(id)
        .collect();
    ids.reverse();
    let reordered = ok(students::fluency_levels_reorder(f.state(), json!({"ids":ids})));
    assert_eq!(id(&reordered[0]), ids[0]);
    assert_eq!(ok(students::fluency_level_archive(f.state(), json!({"id":id(&level)})))["archived"], true);

    assert_eq!(err_code(students::student_create(f.state(), json!({"name":"Tanpa kode"}))), "validation");
    assert_eq!(err_code(students::student_get(f.state(), json!({"id":"tidak-ada"}))), "not_found");
}

pub(crate) fn seeded_ids(f: &Fixture) -> (String, String, String) {
    let student = ok(students::student_create(
        f.state(),
        json!({"code":"S01","name":"Ahmad","gender":null,"guardianName":null,
               "guardianPhone":"081234567890","notes":null,"groupIds":[]}),
    ));
    let activity = id(&ok(students::activity_types_list(f.state(), json!({})))[0]);
    let fluency = id(&ok(students::fluency_levels_list(f.state()))[0]);
    (id(&student), activity, fluency)
}

#[test]
fn daily_recitation_commands_follow_api_shapes() {
    let f = Fixture::new();
    let (student, _, fluency) = seeded_ids(&f);
    let group = ok(students::group_create(f.state(), json!({"name":"Halaqah"})));
    ok(students::student_update(
        f.state(),
        json!({"id":student,"code":"S01","name":"Ahmad","gender":null,"guardianName":null,
               "guardianPhone":"081234567890","notes":null,"groupIds":[id(&group)]}),
    ));
    let log_input = json!({
        "clientRequestId":"01JR000000000000000000000A","studentId":student,"kind":"ziyadah",
        "loggedOn":DAY,"range":{"start":"1:1","end":"1:7"},"fluencyLevelId":fluency,
        "mistakeCount":1,"notes":null
    });
    let log = ok(mutabaah::recitation_log_create(f.state(), log_input.clone()));
    assert_eq!(log["summary"]["ayahCount"], 7);
    // clientRequestId yang sama mengembalikan baris yang sudah ada
    assert_eq!(id(&ok(mutabaah::recitation_log_create(f.state(), log_input))), id(&log));

    let updated = ok(mutabaah::recitation_log_update(
        f.state(),
        json!({"id":id(&log),"kind":"ziyadah","loggedOn":DAY,"range":{"start":"1:1","end":"1:5"},
               "fluencyLevelId":fluency,"mistakeCount":0,"notes":"Bagus"}),
    ));
    assert_eq!(updated["summary"]["ayahCount"], 5);
    let next = ok(mutabaah::recitation_next_start(f.state(), json!({"studentId":student,"kind":"ziyadah"})));
    assert_eq!(next["start"], "1:6");

    let board = ok(mutabaah::today_board(f.state(), json!({"date":DAY,"groupId":id(&group)})));
    assert_eq!(board["totals"]["done"], 1);
    assert_eq!(board["rows"][0]["juzMap"].as_array().unwrap().len(), 30);
    let logs = ok(mutabaah::recitation_logs_list(f.state(), json!({"studentId":student})));
    assert_eq!(logs["items"].as_array().unwrap().len(), 1);

    let target = ok(mutabaah::recitation_target_set(
        f.state(),
        json!({"studentId":student,"kind":"ziyadah","unit":"ayah","amount":"5",
               "period":"day","effectiveFrom":DAY}),
    ));
    assert_eq!(target["kind"], "ziyadah");
    let ended = ok(mutabaah::recitation_target_end(
        f.state(),
        json!({"id":id(&target),"effectiveTo":"2026-01-31"}),
    ));
    assert_eq!(ended["effectiveTo"], "2026-01-31");

    let progress = ok(mutabaah::student_progress(f.state(), json!({"studentId":student,"weeks":4})));
    assert_eq!(progress["uniqueAyahs"], 5);
    let period = json!({"studentId":student,"from":"2026-01-01","to":"2026-01-31"});
    assert_eq!(ok(mutabaah::guardian_report(f.state(), period.clone()))["totals"]["ziyadahAyahs"], 5);
    let text = ok(mutabaah::guardian_report_text(f.state(), period));
    assert_eq!(text["phone"], "081234567890");
    assert!(text["text"].as_str().unwrap().contains("Ahmad"));
    let recap = ok(mutabaah::halaqah_recap(
        f.state(),
        json!({"groupId":id(&group),"from":"2026-01-01","to":"2026-01-31"}),
    ));
    assert_eq!(recap["rows"][0]["ziyadahAyahs"], 5);
    for (name, magic) in [("rekap-hafalan.xlsx", &b"PK"[..]), ("rekap-hafalan.pdf", b"%PDF-")] {
        let path = f.dir.path().join(name);
        let exported = ok(f.block(reports::halaqah_recap_export(
            f.app.handle().clone(),
            json!({"groupId":id(&group),"from":"2026-01-01","to":"2026-01-31","path":path.to_str().unwrap()}),
        )));
        assert_eq!(exported["rows"], 1);
        assert!(std::fs::read(&path).unwrap().starts_with(magic));
    }

    let voided = ok(mutabaah::recitation_log_void(f.state(), json!({"id":id(&log),"reason":"Salah santri"})));
    assert_eq!(voided["voided"], true);
    assert_eq!(err_code(mutabaah::recitation_log_void(f.state(), json!({"id":id(&log)}))), "validation");
}

#[test]
fn programs_commands_manage_versions_and_enrollments() {
    let f = Fixture::new();
    let (student, _, _) = seeded_ids(&f);
    let ranges = json!([{"start":"78:1","end":"78:40"},{"start":"79:1","end":"79:46"}]);
    let program = ok(programs::program_create(
        f.state(),
        json!({"name":"Juz 30","description":null,"startDate":"2026-01-01","targetDate":null,"ranges":ranges}),
    ));
    let program_id = id(&program);
    let version_id = id(&program["versions"][0]);
    let draft = ok(programs::program_version_update(
        f.state(),
        json!({"programId":program_id,"versionId":version_id,"name":"Juz 30 awal",
               "description":"An-Naba' dan An-Nazi'at","startDate":"2026-01-01","targetDate":"2026-06-30",
               "ranges":ranges}),
    ));
    assert_eq!(draft["rangeAyahCounts"], json!([40, 46]));
    let published = ok(programs::program_version_publish(
        f.state(),
        json!({"programId":program_id,"versionId":version_id}),
    ));
    assert_eq!(published["status"], "published");
    let enrolled = ok(programs::program_enroll(
        f.state(),
        json!({"programId":program_id,"versionId":version_id,"studentIds":[student]}),
    ));
    let enrollment = id(&enrolled[0]);

    let v2 = ok(programs::program_version_clone(
        f.state(),
        json!({"programId":program_id,"fromVersionId":version_id}),
    ));
    ok(programs::program_version_publish(f.state(), json!({"programId":program_id,"versionId":id(&v2)})));
    let moved = ok(programs::enrollment_transfer(
        f.state(),
        json!({"enrollmentId":enrollment,"toVersionId":id(&v2)}),
    ));
    assert_eq!(moved["version"], 2);
    let ended = ok(programs::enrollment_end(f.state(), json!({"enrollmentId":id(&moved)})));
    assert!(ended["endedAt"].is_string());

    assert_eq!(ok(programs::program_get(f.state(), json!({"id":program_id})))["name"], "Juz 30 awal");
    assert_eq!(ok(programs::programs_list(f.state(), json!({}))).as_array().unwrap().len(), 1);
    assert_eq!(ok(programs::program_archive(f.state(), json!({"id":program_id})))["archived"], true);
    assert_eq!(ok(programs::programs_list(f.state(), json!({}))).as_array().unwrap().len(), 0);
    assert_eq!(err_code(programs::program_get(f.state(), json!({}))), "validation");
}

fn published_rubric(f: &Fixture) -> (String, Value) {
    let rubric = ok(rubrics::rubric_create(f.state(), json!({"name":"Tahfidz","preset":"tahfidz_basic"})));
    let rubric_id = id(&rubric);
    let version = rubric["versions"][0].clone();
    let published = ok(rubrics::rubric_version_publish(
        f.state(),
        json!({"rubricId":rubric_id,"versionId":id(&version)}),
    ));
    (rubric_id, published)
}

fn draft_of(version: &Value) -> Value {
    json!({
        "name": version["name"], "passThreshold": version["passThreshold"],
        "criteria": version["criteria"], "bands": version["bands"]
    })
}

#[test]
fn rubric_commands_publish_clone_preview_and_archive() {
    let f = Fixture::new();
    let blank = ok(rubrics::rubric_create(f.state(), json!({"name":"Kosong"})));
    assert_eq!(blank["versions"][0]["status"], "draft");
    let (rubric_id, published) = published_rubric(&f);
    assert_eq!(published["status"], "published");

    let clone = ok(rubrics::rubric_version_clone(
        f.state(),
        json!({"rubricId":rubric_id,"fromVersionId":id(&published)}),
    ));
    let mut draft = draft_of(&clone);
    draft["name"] = json!("Tahfidz revisi");
    let edited = ok(rubrics::rubric_version_update(
        f.state(),
        json!({"rubricId":rubric_id,"versionId":id(&clone),"draft":draft}),
    ));
    assert_eq!(edited["name"], "Tahfidz revisi");

    let preview = ok(rubrics::rubric_preview(json!({
        "draft": draft_of(&published),
        "input": {"direct":{},"overrides":{},"events":[]}
    })));
    assert!(preview["criteria"].is_array());
    assert_eq!(ok(rubrics::rubric_get(f.state(), json!({"id":rubric_id})))["versions"].as_array().unwrap().len(), 2);
    assert_eq!(ok(rubrics::rubrics_list(f.state(), json!({}))).as_array().unwrap().len(), 2);
    assert_eq!(ok(rubrics::rubric_archive(f.state(), json!({"id":id(&blank)})))["archived"], true);
    assert_eq!(ok(rubrics::rubrics_list(f.state(), json!({"includeArchived":false}))).as_array().unwrap().len(), 1);
    assert_eq!(err_code(rubrics::rubric_preview(json!({"draft":{}}))), "validation");
}

/// Isi nilai langsung untuk semua kriteria metode "direct" agar hasil lengkap.
fn direct_scores(rubric: &Value) -> Value {
    let mut direct = serde_json::Map::new();
    for c in rubric["criteria"].as_array().unwrap() {
        if c["method"] == "direct" {
            direct.insert(id(c), c["maxScore"].clone());
        }
    }
    Value::Object(direct)
}

#[test]
fn assessment_commands_run_full_session_lifecycle() {
    let f = Fixture::new();
    let (student, activity, _) = seeded_ids(&f);
    let (_, rubric) = published_rubric(&f);
    let planned = json!([{"start":"1:1","end":"1:7"}]);
    let created = ok(assessments::assessment_create_draft(
        f.state(),
        json!({"studentId":student,"activityTypeId":activity,"rubricVersionId":id(&rubric),
               "enrollmentId":null,"planned":planned}),
    ));
    let work = ok(assessments::assessment_work(f.state(), json!({"id":id(&created)})));
    let save = |revision: &Value| {
        json!({"id":id(&created),"expectedRevision":revision,"actual":planned,"lastAyah":"1:7",
               "notes":null,"direct":direct_scores(&rubric),"overrides":{},"annotations":[]})
    };
    let saved = ok(assessments::assessment_save_draft(f.state(), save(&work["lockVersion"])));
    assert_eq!(saved["preview"]["complete"], true);
    // revisi lama ditolak dengan salinan terbaru
    let conflict = err_json(assessments::assessment_save_draft(f.state(), save(&work["lockVersion"])));
    assert_eq!(conflict["code"], "conflict");
    assert_eq!(conflict["current"]["lockVersion"], saved["lockVersion"]);

    let result = ok(assessments::assessment_finalize(
        f.state(),
        json!({"id":id(&created),"expectedRevision":saved["lockVersion"]}),
    ));
    assert_eq!(result["status"], "final");
    assert_eq!(ok(assessments::assessment_get(f.state(), json!({"id":id(&created)})))["status"], "final");
    assert_eq!(err_code(assessments::assessment_work(f.state(), json!({"id":id(&created)}))), "invalid_state");

    let record = created["recordId"].clone();
    let revision = ok(assessments::record_revise(f.state(), json!({"recordId":record,"reason":"Salah ketik"})));
    ok(assessments::assessment_cancel(f.state(), json!({"id":id(&revision)})));
    let list = ok(assessments::assessments_list(f.state(), json!({"studentId":student})));
    let statuses: Vec<&str> = list["items"].as_array().unwrap().iter().map(|i| i["status"].as_str().unwrap()).collect();
    assert!(statuses.contains(&"final"), "{statuses:?}");

    let filter = json!({"from":"2000-01-01","to":"2100-12-31"});
    assert_eq!(ok(reports::reports_overview(f.state(), filter.clone()))["summary"]["sessions"], 1);
    let profile = ok(reports::reports_student(
        f.state(),
        json!({"studentId":student,"from":"2000-01-01","to":"2100-12-31"}),
    ));
    assert_eq!(profile["summary"]["sessions"], 1);
    let csv = f.dir.path().join("rekap.csv");
    let mut export = filter;
    export["path"] = json!(csv.to_str().unwrap());
    let exported = ok(f.block(reports::reports_export_csv(f.app.handle().clone(), export)));
    assert_eq!(exported["rows"], 1);
    assert!(csv.exists());

    let voided = ok(assessments::record_void(f.state(), json!({"recordId":record,"reason":"Dibatalkan wali"})));
    assert_eq!(voided["voided"], true);
}

#[test]
fn backup_commands_create_preview_and_restore() {
    let f = Fixture::new();
    seeded_ids(&f);
    let archive = f.dir.path().join("cadangan.mtbackup");
    let password = "kata-sandi-panjang-123";
    let input = json!({"path":archive,"password":password});
    let run = ok(f.block(backup::backup_create(f.app.handle().clone(), input.clone())));
    assert_eq!(run["operation"], "backup");
    assert!(archive.exists());
    assert_eq!(ok(backup::backups_list(f.state())).as_array().unwrap().len(), 1);

    let wrong = json!({"path":archive,"password":"kata-sandi-salah-999"});
    assert_eq!(err_code(f.block(backup::restore_preview(f.app.handle().clone(), wrong))), "validation");
    let preview = ok(f.block(backup::restore_preview(f.app.handle().clone(), input)));
    assert_eq!(preview["counts"]["students"]["incoming"], 1);
    let restored = ok(f.block(backup::restore_confirm(
        f.app.handle().clone(),
        json!({"stagingId":preview["stagingId"],"password":password,"confirmation":"GANTI DATA"}),
    )));
    assert_eq!(restored["operation"], "restore");
    assert_eq!(ok(students::students_list(f.state(), json!({})))["items"].as_array().unwrap().len(), 1);
    assert_eq!(
        err_code(f.block(backup::restore_confirm(f.app.handle().clone(), json!({"stagingId":"x"})))),
        "validation"
    );
}

#[test]
fn import_resources_reports_missing_files_as_io() {
    let f = Fixture::new();
    let missing = f.dir.path().join("tidak-ada");
    assert_eq!(err_code(crate::import_resources(&f.state(), &missing)), "io");
}
