//! Stress test for large archives. Ignored by default because it is slow.
//! Run: STRESS_STUDENTS=300 STRESS_PER_STUDENT=40 cargo test --release --test backup_large -- --ignored --nocapture
use rusqlite::Connection;
use serde_json::json;
use std::time::Instant;
use tahfidz_core::{assessments::*, backup, db, quran, rubrics, students};

const PW: &str = "sandi uji beban sintetis";

fn env(name: &str, default: usize) -> usize {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

fn installation() -> Connection {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    quran::install(
        &mut c,
        include_str!("../../src-tauri/resources/quran/quran-uthmani.txt"),
        include_str!("../../src-tauri/resources/quran/quran-data.xml"),
    )
    .unwrap();
    c
}

fn seed(c: &mut Connection, student_count: usize, per_student: usize) {
    let rubric = rubrics::create(c, "Beban", "tahfidz_basic").unwrap();
    let version = rubrics::publish(c, &rubric.id, &rubric.versions[0].id).unwrap();
    let activity: String = c
        .query_row("SELECT id FROM activity_types WHERE name='Setoran'", [], |r| r.get(0))
        .unwrap();
    for s in 0..student_count {
        let student = students::save_student(
            c,
            None,
            students::StudentInput {
                code: format!("S{s:05}"),
                name: format!("Santri sintetis {s}"),
                ..Default::default()
            },
        )
        .unwrap();
        for n in 0..per_student {
            let surah = 2 + (s + n) % 100;
            let data: Create = serde_json::from_value(json!({
                "studentId": student.id, "activityTypeId": activity, "rubricVersionId": version.id,
                "planned": [{"start": format!("{surah}:1"), "end": format!("{surah}:3")}]
            }))
            .unwrap();
            let id = create(c, data).unwrap().id;
            let save_input: Save = serde_json::from_value(json!({
                "id": id, "expectedRevision": 0,
                "actual": [{"start": format!("{surah}:1"), "end": format!("{surah}:3")}],
                "lastAyah": format!("{surah}:3"), "notes": "Catatan muraja'ah sintetis untuk uji beban",
                "direct": {}, "overrides": {},
                "annotations": [
                    {"clientEventId": "a", "ayah": format!("{surah}:2"), "kind": "note", "active": true},
                    {"clientEventId": "b", "ayah": format!("{surah}:3"), "kind": "note", "active": true}
                ]
            }))
            .unwrap();
            save(c, save_input).unwrap();
            finalize(c, &id, 1).unwrap();
        }
    }
}

fn count(c: &Connection, table: &str) -> i64 {
    c.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get(0))
        .unwrap()
}

#[test]
#[ignore = "slow stress test; run explicitly"]
fn large_archive_round_trip() {
    let (students_n, per) = (env("STRESS_STUDENTS", 50), env("STRESS_PER_STUDENT", 10));
    let mut source = installation();
    let t = Instant::now();
    seed(&mut source, students_n, per);
    eprintln!("seed {students_n}x{per}: {:?}", t.elapsed());

    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("besar.mtbackup");
    let t = Instant::now();
    backup::create(&mut source, &path, PW).unwrap();
    let size = std::fs::metadata(&path).unwrap().len();
    eprintln!("create: {:?}, {:.2} MiB", t.elapsed(), size as f64 / 1048576.0);

    let mut dest = installation();
    let t = Instant::now();
    let stage = backup::preview(&mut dest, &path, PW).unwrap();
    eprintln!("preview: {:?}", t.elapsed());
    let t = Instant::now();
    backup::confirm(&mut dest, dir.path(), &stage.staging_id, PW, "GANTI DATA").unwrap();
    eprintln!("confirm: {:?}", t.elapsed());

    for table in ["students", "assessments", "assessment_ranges", "annotations", "criterion_scores"] {
        let (a, b) = (count(&source, table), count(&dest, table));
        eprintln!("{table}: {a}");
        assert_eq!(a, b, "{table}");
    }
    assert_eq!(count(&dest, "assessments") as usize, students_n * per);
}
