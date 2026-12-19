use rusqlite::Connection;
use serde_json::{Value, json};
use tahfidz_core::{db, ids, mutabaah::*, quran, settings, students};
fn setup() -> (Connection, String, String) {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    quran::install(
        &mut c,
        include_str!("../../src-tauri/resources/quran/quran-uthmani.txt"),
        include_str!("../../src-tauri/resources/quran/quran-data.xml"),
    )
    .unwrap();
    let g = students::save_group(&mut c, None, "Pagi").unwrap();
    let s = students::save_student(
        &mut c,
        None,
        students::StudentInput {
            code: "A".into(),
            name: "Ali".into(),
            group_ids: vec![g.id.clone()],
            guardian_phone: Some("08123456789".into()),
            ..Default::default()
        },
    )
    .unwrap();
    (c, s.id, g.id)
}
fn input(s: &str, day: &str, kind: &str, a: &str, b: &str) -> Create {
    serde_json::from_value(json!({"studentId":s,"clientRequestId":ids::new(),"kind":kind,"loggedOn":day,"range":{"start":a,"end":b}})).unwrap()
}
fn target(s: &str, day: &str, period: &str) -> SetTarget {
    serde_json::from_value(json!({"studentId":s,"kind":"ziyadah","unit":"ayah","period":period,"amount":"10.00","effectiveFrom":day})).unwrap()
}
#[test]
fn retry_update_void_and_history() {
    let (mut c, s, _) = setup();
    let mut v = input(&s, "2026-01-01", "ziyadah", "1:1", "1:7");
    let log = create(&mut c, v.clone()).unwrap();
    assert_eq!(create(&mut c, v.clone()).unwrap().id, log.id);
    assert_eq!(list(&c, Default::default()).unwrap().items.len(), 1);
    assert_eq!(
        next(&c, &s, "ziyadah").unwrap().start.as_deref(),
        Some("2:1")
    );
    v.data.range.end = "1:3".into();
    assert_eq!(
        update(&mut c, &log.id, v.data.clone())
            .unwrap()
            .summary
            .ayah_count,
        3
    );
    assert!(void(&mut c, &log.id, " ").is_err());
    assert!(void(&mut c, &log.id, "Salah tanggal").unwrap().voided);
    assert!(create(&mut c, v.clone()).unwrap().voided);
    assert!(update(&mut c, &log.id, v.data).is_err());
    assert!(list(&c, Default::default()).unwrap().items.is_empty());
    assert!(next(&c, &s, "ziyadah").unwrap().start.is_none());
    assert_eq!(c.query_row("SELECT count(*) FROM audit_events WHERE entity_id=? AND action IN ('updated','voided')",[log.id],|r|r.get::<_,i32>(0)).unwrap(),2);
}
#[test]
fn unique_union_and_fluency_snapshot() {
    let (mut c, s, _) = setup();
    for (kind, a, b) in [
        ("ziyadah", "1:1", "1:5"),
        ("ziyadah", "1:4", "1:7"),
        ("murajaah", "2:1", "2:5"),
        ("tasmi", "2:1", "2:5"),
    ] {
        create(&mut c, input(&s, "2020-01-01", kind, a, b)).unwrap();
    }
    let mut v = input(&s, "2020-01-02", "ziyadah", "2:1", "2:5");
    v.data.fluency_level_id = Some(
        c.query_row(
            "SELECT id FROM fluency_levels WHERE needs_repeat=1",
            [],
            |r| r.get(0),
        )
        .unwrap(),
    );
    create(&mut c, v).unwrap();
    c.execute("UPDATE fluency_levels SET needs_repeat=0", [])
        .unwrap();
    let p = progress(&c, &s, None).unwrap();
    assert_eq!(p.unique_ayahs, 7);
    assert_eq!(p.unique_pages, "1.00");
    assert_eq!(p.juz_map.len(), 30);
    assert_eq!(p.juz_map[0].status, "partial");
    assert_eq!(p.weekly.len(), 12);
    assert_eq!(
        board(&c, Some("2020-01-02"), None).unwrap().rows[0].status,
        "repeat"
    );
}
#[test]
fn editing_notes_preserves_fluency_and_review_wraps() {
    let (mut c, s, _) = setup();
    create(&mut c, input(&s, "2020-01-01", "ziyadah", "1:2", "1:7")).unwrap();
    create(&mut c, input(&s, "2020-01-02", "murajaah", "1:5", "1:7")).unwrap();
    assert_eq!(
        next(&c, &s, "murajaah").unwrap().start.as_deref(),
        Some("1:2")
    );
    let mut v = input(&s, "2020-01-03", "ziyadah", "2:1", "2:5");
    v.data.fluency_level_id = Some(
        c.query_row(
            "SELECT id FROM fluency_levels WHERE needs_repeat=1",
            [],
            |r| r.get(0),
        )
        .unwrap(),
    );
    let log = create(&mut c, v.clone()).unwrap();
    c.execute("UPDATE fluency_levels SET needs_repeat=0", [])
        .unwrap();
    v.data.notes = Some("Sudah diperiksa".into());
    let updated = update(&mut c, &log.id, v.data).unwrap();
    assert!(updated.fluency.unwrap().needs_repeat);
}
#[test]
fn week_boundary_holidays_and_recap() {
    let (mut c, s, g) = setup();
    settings::set_weekly(&mut c, vec![7]).unwrap();
    settings::set_day(&mut c, "2026-01-05", Some("Libur")).unwrap();
    set_target(&mut c, target(&s, "2026-01-01", "week")).unwrap();
    for day in ["2026-01-03", "2026-01-04", "2026-01-06"] {
        create(&mut c, input(&s, day, "ziyadah", "1:1", "1:5")).unwrap();
    }
    let b = board(&c, Some("2026-01-06"), Some(&g)).unwrap();
    assert_eq!(b.rows[0].streak, 2);
    assert_eq!(b.rows[0].next_start.as_deref(), Some("1:6"));
    assert_eq!(b.rows[0].targets[0].achieved, "5");
    settings::update(&mut c, json!({"weekStartsOn":"saturday"})).unwrap();
    let b = board(&c, Some("2026-01-06"), None).unwrap();
    assert_eq!(b.rows[0].targets[0].achieved, "15");
    assert!(b.rows[0].targets[0].met);
    assert_eq!(
        board(&c, Some("2026-01-05"), None).unwrap().totals.pending,
        0
    );
    let r = recap(&c, &g, "2026-01-03", "2026-01-06").unwrap();
    assert_eq!(r.working_days, 2);
    assert_eq!(r.rows[0].days_logged, 2);
    assert_eq!(r.rows[0].ziyadah_ayahs, 10);
    // Week Sat 3 - Fri 9 has 5 active days (Sun off, Mon holiday); 2 fall in the period.
    assert_eq!(r.rows[0].target_ayahs, Some(4));
    let full = recap(&c, &g, "2026-01-03", "2026-01-09").unwrap();
    assert_eq!(full.rows[0].target_ayahs, Some(10));
    // 1 of 5 active days: 10 * 1/5 = 2.
    let one = recap(&c, &g, "2026-01-07", "2026-01-07").unwrap();
    assert_eq!(one.rows[0].target_ayahs, Some(2));
}
#[test]
fn target_history_and_guardian_period() {
    let (mut c, s, _) = setup();
    let old = set_target(&mut c, target(&s, "2026-01-01", "day")).unwrap();
    let new = set_target(&mut c, target(&s, "2026-01-05", "day")).unwrap();
    assert!(set_target(&mut c, target(&s, "2026-01-02", "week")).is_err());
    assert!(end_target(&mut c, &new.id, "2026-01-05").is_err());
    end_target(&mut c, &new.id, "2026-01-06").unwrap();
    assert_eq!(
        board(&c, Some("2026-01-04"), None).unwrap().rows[0].targets[0]
            .target
            .id,
        old.id
    );
    assert!(
        board(&c, Some("2026-01-06"), None).unwrap().rows[0]
            .targets
            .is_empty()
    );
    for day in ["2026-01-05", "2026-01-06"] {
        create(&mut c, input(&s, day, "murajaah", "1:1", "1:7")).unwrap();
    }
    let r = guardian(&c, &s, "2026-01-05", "2026-01-05").unwrap();
    assert_eq!(r.logs.len(), 1);
    assert_eq!(r.totals.murajaah_pages, "1");
    let t = guardian_text(&c, &s, "2026-01-05", "2026-01-05").unwrap();
    assert!(t.text.contains("Ali"));
    assert!(t.phone.is_some());
}
#[test]
fn validation_and_pagination() {
    let (mut c, s, _) = setup();
    for (a, b) in [("2:1", "1:2"), ("1:0", "1:1")] {
        assert!(create(&mut c, input(&s, "2026-01-01", "ziyadah", a, b)).is_err());
    }
    let mut v = input(&s, "2026-01-01", "ziyadah", "1:1", "1:7");
    v.data.assessment_record_id = Some(ids::new());
    assert!(create(&mut c, v).is_err());
    for day in ["2026-01-01", "2026-01-03"] {
        create(&mut c, input(&s, day, "ziyadah", "1:1", "1:7")).unwrap();
    }
    let first = list(
        &c,
        Filter {
            limit: Some(1),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(first.items[0].logged_on, "2026-01-03");
    let second = list(
        &c,
        Filter {
            cursor: first.next_cursor,
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(second.items.len(), 1);
    let log: Value = serde_json::to_value(&second.items[0]).unwrap();
    assert_eq!(log["range"]["start"], "1:1");
    assert!(log["summary"].get("union").is_none());
}
#[test]
fn juz_maps_match_progress_on_board_and_in_batches() {
    let (mut c, s, _) = setup();
    for (day, kind, a, b) in [
        ("2020-01-01", "ziyadah", "78:1", "114:6"),
        ("2020-01-02", "ziyadah", "1:1", "1:7"),
        ("2020-01-02", "murajaah", "4:1", "4:20"),
    ] {
        create(&mut c, input(&s, day, kind, a, b)).unwrap();
    }
    let mut repeat = input(&s, "2020-01-03", "ziyadah", "2:1", "2:5");
    repeat.data.fluency_level_id = Some(
        c.query_row(
            "SELECT id FROM fluency_levels WHERE needs_repeat=1",
            [],
            |r| r.get(0),
        )
        .unwrap(),
    );
    create(&mut c, repeat).unwrap();
    let voided = create(&mut c, input(&s, "2020-01-03", "ziyadah", "3:1", "3:5")).unwrap();
    void(&mut c, &voided.id, "Salah santri").unwrap();
    let other = students::save_student(
        &mut c,
        None,
        students::StudentInput {
            code: "B".into(),
            name: "Bilal".into(),
            ..Default::default()
        },
    )
    .unwrap();

    let expected = serde_json::to_value(progress(&c, &s, None).unwrap().juz_map).unwrap();
    let maps = juz_maps(&c, &[s.clone(), other.id.clone()]).unwrap();
    assert_eq!(serde_json::to_value(&maps[&s]).unwrap(), expected);
    assert_eq!(maps[&s][29].status, "memorized");
    assert_eq!((maps[&s][0].status, maps[&s][0].percent), ("partial", 4));
    assert_eq!(maps[&s][2].status, "none");
    assert_eq!(maps[&s][3].status, "none");
    assert_eq!(maps[&other.id].len(), 30);
    assert!(maps[&other.id].iter().all(|j| j.status == "none"));

    let board = board(&c, Some("2020-01-03"), None).unwrap();
    let row = board.rows.iter().find(|r| r.student.id == s).unwrap();
    assert_eq!(serde_json::to_value(&row.juz_map).unwrap(), expected);

    let empty = db::open(":memory:".as_ref()).unwrap();
    assert!(juz_maps(&empty, &["x".into()]).unwrap()["x"].is_empty());
}
#[test]
fn rejects_setoran_on_future_date() {
    let (mut c, s, _) = setup();
    let tz = settings::get(&c).unwrap().timezone;
    let today = tahfidz_core::time::today_local(&tz).unwrap();
    let tomorrow = today.succ_opt().unwrap().to_string();
    let Err(err) = create(&mut c, input(&s, &tomorrow, "ziyadah", "1:1", "1:7")) else {
        panic!("setoran tanggal depan harus ditolak");
    };
    assert!(matches!(err, tahfidz_core::error::CoreError::InvalidState(_)), "{err}");
    let log = create(&mut c, input(&s, &today.to_string(), "ziyadah", "1:1", "1:7")).unwrap();
    let mut moved = input(&s, &tomorrow, "ziyadah", "1:1", "1:7").data;
    moved.logged_on = tomorrow;
    assert!(update(&mut c, &log.id, moved).is_err(), "pindah ke tanggal depan juga ditolak");
}
#[test]
fn guardian_month_target_counts_whole_period() {
    let (mut c, s, _) = setup();
    set_target(&mut c, target(&s, "2026-01-01", "week")).unwrap();
    let mut v = input(&s, "2026-01-03", "ziyadah", "2:1", "2:14");
    v.data.notes = Some("Perbaiki mad".into());
    create(&mut c, v).unwrap();
    // Sebelumnya target dihitung untuk pekan berisi tanggal akhir (31 Jan) sehingga capaian 0.
    let g = guardian(&c, &s, "2026-01-01", "2026-01-31").unwrap();
    assert_eq!(g.targets.len(), 1);
    assert_eq!(g.targets[0].achieved, "14");
    let expected: u32 = g.targets[0].expected.parse().unwrap();
    assert!(expected > 40 && expected < 46, "sekitar 4,4 pekan × 10 ayat, dapat {expected}");
    assert!(!g.targets[0].met);
    let week = guardian(&c, &s, "2026-01-01", "2026-01-07").unwrap();
    assert!(week.targets[0].met, "14 dari 10 ayat pada pekan itu");

    let text = guardian_text(&c, &s, "2026-01-01", "2026-01-31").unwrap().text;
    assert!(text.contains("1 Jan 2026 sampai 31 Jan 2026"), "{text}");
    assert!(text.contains(&format!("Target ziyadah: 14 / {expected} ayat (belum tercapai)")), "{text}");
    assert!(text.contains("- 3 Jan 2026: Perbaiki mad"), "{text}");
}
