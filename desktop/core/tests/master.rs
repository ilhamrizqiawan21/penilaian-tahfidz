use tahfidz_core::{db, error::CoreError, quran, settings, students::*};
fn database() -> rusqlite::Connection {
    db::open(":memory:".as_ref()).unwrap()
}
fn input(code: &str, groups: &[&str]) -> StudentInput {
    StudentInput {
        code: code.into(),
        name: " Ahmad ".into(),
        group_ids: groups.iter().map(|s| s.to_string()).collect(),
        ..Default::default()
    }
}
#[test]
fn upgrade_active_dataset_and_edit_levels() {
    let mut c = database();
    assert!(matches!(
        tahfidz_core::seed::ensure(&mut c),
        Err(CoreError::QuranNotReady)
    ));
    // Metadata sintetis untuk simulasi basis data B2 yang sudah aktif.
    c.execute("INSERT INTO quran_datasets VALUES ('test','test','test','1','test','{}','a','b','active','2026-12-19T00:00:00.000Z')", []).unwrap();
    tahfidz_core::seed::ensure(&mut c).unwrap();
    let level = save_fluency(&mut c, None, " Baru ", false, None).unwrap();
    assert_eq!(level.sort_order, 4);
    assert!(save_fluency(&mut c, Some(&level.id), "Ulang", true, Some(1)).is_err());
    save_fluency(&mut c, Some(&level.id), "Ulang", true, None).unwrap();
    tahfidz_core::seed::ensure(&mut c).unwrap();
    let levels = fluencies(&c).unwrap();
    assert_eq!(levels.len(), 4);
    assert_eq!(levels[3].name, "Ulang");
    assert!(levels[3].needs_repeat);
    assert_eq!(activities(&c, true).unwrap().len(), 2);
}
#[test]
fn lifecycle() {
    let mut c = database();
    let g = save_group(&mut c, None, " A ").unwrap();
    let s = save_student(&mut c, None, input(" A-01 ", &[&g.id])).unwrap();
    assert_eq!(
        (&*s.code, &*s.name, &*s.groups[0].name),
        ("A-01", "Ahmad", "A")
    );
    assert!(
        matches!(save_student(&mut c,None,input("A-01",&[])),Err(CoreError::Validation(e)) if e.field=="code")
    );
    let mut edit = input("A-01", &[&g.id]);
    edit.name = "Baru".into();
    assert_eq!(
        save_student(&mut c, Some(&s.id), edit).unwrap().name,
        "Baru"
    );
    assert!(
        archive_student(&mut c, &s.id, true)
            .unwrap()
            .groups
            .is_empty()
    );
    assert!(matches!(
        save_student(&mut c, Some(&s.id), input("B", &[])),
        Err(CoreError::InvalidState(_))
    ));
    assert!(list(&c, Default::default()).unwrap().items.is_empty());
    assert!(
        list(
            &c,
            Filter {
                include_archived: Some(true),
                ..Default::default()
            }
        )
        .unwrap()
        .items[0]
            .archived
    );
    assert!(
        archive_student(&mut c, &s.id, false)
            .unwrap()
            .groups
            .is_empty()
    );
    assert_eq!(
        c.query_row(
            "SELECT count(*) FROM group_memberships WHERE left_at IS NOT NULL",
            [],
            |r| r.get::<_, i64>(0)
        )
        .unwrap(),
        1
    );
}
#[test]
fn invalid_data_rolls_back() {
    let mut c = database();
    for bad in [
        input("", &[]),
        input("X", &["missing"]),
        StudentInput {
            name: " ".into(),
            ..input("A", &[])
        },
        StudentInput {
            guardian_phone: Some("1".repeat(41)),
            ..input("A", &[])
        },
    ] {
        assert!(matches!(
            save_student(&mut c, None, bad),
            Err(CoreError::Validation(_))
        ));
    }
    assert!(list(&c, Default::default()).unwrap().items.is_empty());
    assert!(matches!(get(&c, "unknown"), Err(CoreError::NotFound)));
}
#[test]
fn transfer_and_group_archive() {
    let mut c = database();
    let a = save_group(&mut c, None, "A").unwrap();
    let b = save_group(&mut c, None, "B").unwrap();
    let s = save_student(&mut c, None, input("B", &[&a.id])).unwrap();
    save_student(&mut c, Some(&s.id), input("B", &[&b.id])).unwrap();
    assert_eq!(groups(&c, false).unwrap()[0].member_count, 0);
    assert_eq!(groups(&c, false).unwrap()[1].member_count, 1);
    assert!(archive_group(&mut c, &b.id).unwrap().archived);
    assert!(get(&c, &s.id).unwrap().student.groups.is_empty());
    assert!(save_student(&mut c, Some(&s.id), input("C", &[&a.id, &b.id])).is_err());
    assert_eq!(get(&c, &s.id).unwrap().student.code, "B");
    assert!(
        c.query_row(
            "SELECT count(*) FROM audit_events WHERE entity_type='group_membership'",
            [],
            |r| r.get::<_, i64>(0)
        )
        .unwrap()
            >= 2
    );
}
#[test]
fn filter_paging() {
    let mut c = database();
    let g = save_group(&mut c, None, "A").unwrap();
    for code in ["X1", "X2", "Y"] {
        save_student(&mut c, None, input(code, &[&g.id])).unwrap();
    }
    let mut f = Filter {
        query: Some("x".into()),
        group_id: Some(g.id),
        limit: Some(1),
        ..Default::default()
    };
    let p = list(&c, f.clone()).unwrap();
    f.cursor = Some(p.next_cursor.unwrap());
    let q = list(&c, f).unwrap();
    assert_ne!(p.items[0].id, q.items[0].id);
    assert!(q.next_cursor.is_none());
}
#[test]
fn activity_settings() {
    let mut c = database();
    let a = save_activity(&mut c, None, "Setoran", true).unwrap();
    assert!(
        !save_activity(&mut c, Some(&a.id), "Murajaah", false)
            .unwrap()
            .counts_toward_progress
    );
    settings::update(&mut c, serde_json::json!({"defaultActivityTypeId":a.id})).unwrap();
    assert!(archive_activity(&mut c, &a.id).unwrap().archived);
    assert!(
        settings::get(&c)
            .unwrap()
            .default_activity_type_id
            .is_none()
    );
    assert!(activities(&c, false).unwrap().is_empty());
}
#[test]
fn seed_once_and_reorder() {
    let mut c = database();
    quran::install(
        &mut c,
        include_str!("../../src-tauri/resources/quran/quran-uthmani.txt"),
        include_str!("../../src-tauri/resources/quran/quran-data.xml"),
    )
    .unwrap();
    let levels = fluencies(&c).unwrap();
    assert_eq!(levels.len(), 3);
    assert!(levels[2].needs_repeat);
    let a = activities(&c, false).unwrap();
    assert_eq!(a.len(), 2);
    assert!(
        a.iter()
            .any(|x| x.name == "Setoran" && x.counts_toward_progress)
    );
    archive_activity(&mut c, &a[0].id).unwrap();
    archive_fluency(&mut c, &levels[1].id).unwrap();
    let ids = [levels[2].id.clone(), levels[0].id.clone()];
    assert!(reorder(&mut c, &[ids[0].clone(), ids[0].clone()]).is_err());
    assert_eq!(reorder(&mut c, &ids).unwrap()[0].id, ids[0]);
    quran::install(&mut c, "", "").unwrap();
    assert_eq!(activities(&c, true).unwrap().len(), 2);
    assert_eq!(fluencies(&c).unwrap().len(), 2);
}
#[test]
fn search_covers_guardian_name() {
    let mut c = database();
    for (code, guardian) in [("A", Some("Bapak Fauzi")), ("B", None)] {
        let v = StudentInput {
            guardian_name: guardian.map(str::to_owned),
            ..input(code, &[])
        };
        save_student(&mut c, None, v).unwrap();
    }
    let found = list(
        &c,
        Filter {
            query: Some("fauzi".into()),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(found.items.len(), 1);
    assert_eq!(found.items[0].code, "A");
}
#[test]
fn guardian_phone_is_checked_only_when_changed() {
    let mut c = database();
    let with = |phone: &str| StudentInput {
        guardian_phone: Some(phone.into()),
        ..input("A", &[])
    };
    for bad in ["abc", "0812", "0812x3456789", "08123456789012345", "62+81234567890"] {
        assert!(
            matches!(save_student(&mut c, None, with(bad)), Err(CoreError::Validation(e)) if e.field == "guardianPhone"),
            "{bad}"
        );
    }
    let s = save_student(&mut c, None, with("+62 812-3456-7890")).unwrap();
    c.execute("UPDATE students SET guardian_phone='0812'", [])
        .unwrap();
    assert!(save_student(&mut c, Some(&s.id), with("0812")).is_ok());
    assert!(save_student(&mut c, Some(&s.id), with("0813")).is_err());
}
#[test]
fn group_names_are_unique_while_active_and_archives_can_return() {
    let mut c = database();
    let a = save_group(&mut c, None, "Pagi").unwrap();
    assert!(
        matches!(save_group(&mut c, None, " pagi "), Err(CoreError::Validation(e)) if e.field == "name")
    );
    assert!(save_group(&mut c, Some(&a.id), "PAGI").is_ok());
    archive_group(&mut c, &a.id).unwrap();
    let b = save_group(&mut c, None, "Pagi").unwrap();
    assert!(matches!(
        restore_group(&mut c, &a.id),
        Err(CoreError::InvalidState(_))
    ));
    save_group(&mut c, Some(&b.id), "Sore").unwrap();
    let back = restore_group(&mut c, &a.id).unwrap();
    assert!(!back.archived);
    assert_eq!(back.member_count, 0);
    assert!(matches!(
        restore_group(&mut c, "unknown"),
        Err(CoreError::NotFound)
    ));
}
#[test]
fn audit_names_the_changed_subject() {
    use tahfidz_core::audit;
    let mut c = database();
    let g = save_group(&mut c, None, "Pagi").unwrap();
    save_student(&mut c, None, input("A", &[&g.id])).unwrap();
    let search = |q: &str| {
        audit::list(
            &c,
            audit::Filter {
                query: Some(q.into()),
                ..Default::default()
            },
        )
        .unwrap()
        .items
    };
    let student = search("ahmad");
    assert_eq!(student.len(), 2);
    assert!(student.iter().all(|e| e.subject.as_deref() == Some("Ahmad")));
    assert_eq!(search("pagi").len(), 1);
}
