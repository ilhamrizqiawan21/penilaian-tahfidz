use serde_json::json;
use tahfidz_core::{audit, db, decimal, ids, settings::*, time};
fn connection() -> rusqlite::Connection {
    db::open(":memory:".as_ref()).unwrap()
}
#[test]
fn settings_partial_update_and_validation() {
    let mut c = connection();
    let initial = get(&c).unwrap();
    assert_eq!(initial.quran_font_size, 28);
    assert_eq!(initial.timezone, "Asia/Jakarta");
    for bad in [
        json!({"theme":"auto"}),
        json!({"timezone":"not/a/zone"}),
        json!({"weekStartsOn":"friday"}),
        json!({"quranFontSize":21}),
        json!({"quranFontSize":41}),
        json!({"backupReminderDays":4}),
        json!({"defaultRubricId":ids::new()}),
        json!({"unknown":0}),
    ] {
        assert!(update(&mut c, bad).is_err());
    }
    let s = update(
        &mut c,
        json!({"theme":"dark","quranFontSize":22,"backupReminderDays":3,"teacherName":"Guru"}),
    )
    .unwrap();
    assert_eq!(s.backup_reminder_days, Some(3));
    let s = update(
        &mut c,
        json!({"backupReminderDays":null,"quranFontSize":40}),
    )
    .unwrap();
    assert_eq!(s.teacher_name, "Guru");
    assert_eq!(s.backup_reminder_days, None);
    assert_eq!(s.quran_font_size, 40);
    assert_eq!(audit::list(&c, Default::default()).unwrap().items.len(), 2);
}
#[test]
fn calendar_is_month_scoped_and_atomic() {
    let mut c = connection();
    set_weekly(&mut c, vec![7, 1]).unwrap();
    assert!(set_weekly(&mut c, vec![2, 8]).is_err());
    assert!(set_day(&mut c, "2025-02-29", None).is_err());
    assert!(calendar(&c, "2024-2").is_err());
    set_day(&mut c, "2024-02-29", Some("Libur")).unwrap();
    set_day(&mut c, "2024-03-01", None).unwrap();
    let cal = calendar(&c, "2024-02").unwrap();
    assert_eq!(cal.weekly_off_days, [1, 7]);
    assert_eq!(cal.off_days.len(), 1);
    remove_day(&mut c, "2024-02-29").unwrap();
    assert!(calendar(&c, "2024-02").unwrap().off_days.is_empty());
}
#[test]
fn audit_is_append_only_and_paginated() {
    let mut c = connection();
    for n in [3, 7] {
        update(&mut c, json!({"backupReminderDays":n})).unwrap();
    }
    let first = audit::list(
        &c,
        audit::Filter {
            limit: Some(1),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(first.items.len(), 1);
    assert!(first.next_cursor.is_some());
    let second = audit::list(
        &c,
        audit::Filter {
            cursor: first.next_cursor,
            query: Some("pengaturan".into()),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(second.items.len(), 1);
    assert_ne!(first.items[0].id, second.items[0].id);
    assert!(c.execute("DELETE FROM audit_events", []).is_err());
    assert!(c.execute("UPDATE audit_events SET action='x'", []).is_err());
    assert!(
        c.execute(
            "INSERT OR REPLACE INTO audit_events SELECT * FROM audit_events LIMIT 1",
            []
        )
        .is_err()
    );
}
#[test]
fn primitives_preserve_precision_and_local_date() {
    assert!(ids::valid(&ids::new()));
    assert!(!ids::valid("ZZZZZZZZZZZZZZZZZZZZZZZZZZ"));
    assert_eq!(
        decimal::canonical(decimal::parse("12.500", "x").unwrap()),
        "12.5"
    );
    assert!(decimal::parse("0.00000000000000000000000000001", "x").is_err());
    assert_eq!(
        time::local_date("2026-12-18T17:00:00.000Z", "Asia/Jakarta")
            .unwrap()
            .to_string(),
        "2026-12-19"
    );
}
/// Semua zona waktu yang ditawarkan layar, termasuk nama lama yang masih dilaporkan sebagian komputer.
#[test]
fn offered_time_zones_are_accepted() {
    let mut c = connection();
    for zone in [
        "Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Kuala_Lumpur", "Asia/Singapore", "Asia/Brunei",
        "Asia/Calcutta", "Asia/Saigon", "Europe/London", "UTC",
    ] {
        assert_eq!(update(&mut c, json!({"timezone":zone})).unwrap().timezone, zone);
    }
}
