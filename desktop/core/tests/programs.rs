use rusqlite::Connection;
use tahfidz_core::{
    db,
    error::CoreError,
    programs::*,
    quran::{self, ranges::AyahRange},
    students::{self, StudentInput},
};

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
fn input() -> ProgramInput {
    ProgramInput {
        name: "Awal".into(),
        ranges: vec![
            AyahRange {
                start: "1:6".into(),
                end: "2:1".into(),
            },
            AyahRange {
                start: "1:5".into(),
                end: "1:7".into(),
            },
        ],
        ..Default::default()
    }
}
#[test]
fn requires_active_reference() {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    assert!(matches!(
        create(&mut c, input()),
        Err(CoreError::QuranNotReady)
    ));
    assert!(list(&c, true).unwrap().is_empty());
}
#[test]
fn rejects_bad_dates_and_ranges() {
    let mut c = database();
    for data in [
        ProgramInput {
            start_date: Some("2026-01-02".into()),
            target_date: Some("2026-01-01".into()),
            ..input()
        },
        ProgramInput {
            ranges: vec![],
            ..input()
        },
        ProgramInput {
            ranges: vec![input().ranges[0].clone(); 101],
            ..input()
        },
    ] {
        assert!(matches!(
            create(&mut c, data),
            Err(CoreError::Validation(_))
        ));
    }
    for end in ["1:4", "1:8"] {
        let mut data = input();
        data.ranges[0].end = end.into();
        assert!(matches!(
            create(&mut c, data),
            Err(CoreError::Validation(_))
        ));
    }
    assert!(list(&c, true).unwrap().is_empty());
}
#[test]
fn immutable_versions_and_unique_targets() {
    let mut c = database();
    let p = create(&mut c, input()).unwrap();
    let v = &p.versions[0];
    assert_eq!(v.summary.ayah_count, 4);
    assert_eq!(v.range_ayah_counts, [3, 3]);
    publish(&mut c, &p.id, &v.id).unwrap();
    assert!(matches!(
        update(&mut c, &p.id, &v.id, input()),
        Err(CoreError::InvalidState(_))
    ));
    assert!(
        c.execute("UPDATE program_versions SET name_snapshot='x'", [])
            .is_err()
    );
    assert!(c.execute("DELETE FROM program_ranges", []).is_err());
    let next = clone_version(&mut c, &p.id, &v.id).unwrap();
    assert_eq!(next.ranges, v.ranges);
    assert!(clone_version(&mut c, &p.id, &v.id).is_err());
    let mut data = input();
    data.name = "Lanjut".into();
    data.ranges.truncate(1);
    update(&mut c, &p.id, &next.id, data).unwrap();
    publish(&mut c, &p.id, &next.id).unwrap();
    let all = get(&c, &p.id).unwrap().program.versions;
    assert_eq!(all[0].summary.ayah_count, 3);
    assert_eq!(all[0].range_ayah_counts, [3]);
    assert_eq!(all[1].name, "Awal");
    assert_eq!(all[1].status, "retired");
    assert_eq!(all[1].ranges, v.ranges);
    let compact = &list(&c, false).unwrap()[0].versions[1];
    assert!(compact.ranges.is_empty());
    assert!(compact.range_ayah_counts.is_empty());
}
fn student(c: &mut Connection, code: &str) -> String {
    students::save_student(
        c,
        None,
        StudentInput {
            code: code.into(),
            name: code.into(),
            ..Default::default()
        },
    )
    .unwrap()
    .id
}
#[test]
fn explicit_transfer_and_atomic_enrollment() {
    let mut c = database();
    let a = student(&mut c, "A01");
    let b = student(&mut c, "B02");
    let p = create(&mut c, input()).unwrap();
    let first = &p.versions[0].id;
    assert!(enroll(&mut c, &p.id, first, std::slice::from_ref(&a)).is_err());
    publish(&mut c, &p.id, first).unwrap();
    let old = enroll(&mut c, &p.id, first, std::slice::from_ref(&a))
        .unwrap()
        .remove(0);
    assert!(matches!(
        enroll(&mut c, &p.id, first, &[b.clone(), a.clone()]),
        Err(CoreError::Validation(_))
    ));
    let other = create(&mut c, input()).unwrap();
    publish(&mut c, &other.id, &other.versions[0].id).unwrap();
    assert!(transfer(&mut c, &old.id, &other.versions[0].id).is_err());
    assert!(transfer(&mut c, &old.id, first).is_err());
    let next = clone_version(&mut c, &p.id, first).unwrap();
    publish(&mut c, &p.id, &next.id).unwrap();
    assert!(enroll(&mut c, &p.id, first, &[b]).is_err());
    assert_eq!(get(&c, &p.id).unwrap().program.active_enrollments, 1);
    let new = transfer(&mut c, &old.id, &next.id).unwrap();
    assert_eq!(new.version, 2);
    assert_eq!(
        c.query_row(
            "SELECT previous_enrollment_id FROM enrollments WHERE id=?",
            [&new.id],
            |r| r.get::<_, String>(0)
        )
        .unwrap(),
        old.id
    );
    assert!(end(&mut c, &old.id).is_err());
    assert!(end(&mut c, &new.id).unwrap().ended_at.is_some());
    assert_eq!(students::get(&c, &a).unwrap().enrollments.len(), 2);
}
#[test]
fn archive_retains_history() {
    let mut c = database();
    let a = student(&mut c, "A01");
    let p = create(&mut c, input()).unwrap();
    let v = &p.versions[0].id;
    publish(&mut c, &p.id, v).unwrap();
    enroll(&mut c, &p.id, v, &[a]).unwrap();
    assert!(archive(&mut c, &p.id).unwrap().archived);
    assert!(list(&c, false).unwrap().is_empty());
    assert_eq!(list(&c, true).unwrap().len(), 1);
    assert_eq!(get(&c, &p.id).unwrap().enrollments[0].student_name, "A01");
    assert!(matches!(
        clone_version(&mut c, &p.id, v),
        Err(CoreError::NotFound)
    ));
}
