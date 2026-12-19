use rusqlite::Connection;
use serde_json::json;
#[path = "reports/cases.rs"]
mod reports;
use tahfidz_core::{assessments::*, db, error::CoreError, quran, rubrics, students};
#[test]
fn restore_final_on_another_installation_checks_mushaf() {
    use tahfidz_core::backup;
    let (mut source, data) = setup();
    let id = create(&mut source, data).unwrap().id;
    save(&mut source, input(&id)).unwrap();
    let expected = finalize(&mut source, &id, 1).unwrap();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("final.mtbackup");
    let pw = "sandi sintetis";
    backup::create(&mut source, &path, pw).unwrap();
    let (mut dest, _) = setup();
    let stage = backup::preview(&mut dest, &path, pw).unwrap();
    backup::confirm(&mut dest, dir.path(), &stage.staging_id, pw, "GANTI DATA").unwrap();
    let restored = get(&dest, &id).unwrap();
    assert_eq!(json!(restored.result), json!(expected.result));
    assert_eq!(
        json!(restored.data.inputs.annotations),
        json!(expected.data.inputs.annotations)
    );
    dest.execute("UPDATE mushaf_editions SET checksum='drift'", [])
        .unwrap();
    assert!(matches!(
        backup::preview(&mut dest, &path, pw),
        Err(CoreError::Validation(_))
    ));
}
#[test]
fn program_and_dashboard_filters() {
    use tahfidz_core::programs;
    let (mut c, mut v) = setup();
    let p = programs::create(
        &mut c,
        programs::ProgramInput {
            name: "Awal".into(),
            ranges: vec![v.planned[0].clone()],
            ..Default::default()
        },
    )
    .unwrap();
    let ver = &p.versions[0].id;
    programs::publish(&mut c, &p.id, ver).unwrap();
    v.enrollment_id = Some(
        programs::enroll(&mut c, &p.id, ver, std::slice::from_ref(&v.student_id)).unwrap()[0]
            .id
            .clone(),
    );
    assert!(create(&mut c, v.clone()).is_err());
    v.planned.pop();
    for _ in 0..2 {
        create(&mut c, v.clone()).unwrap();
    }
    let page = list(
        &c,
        Filter {
            student_id: Some(v.student_id),
            status: Some("draft".into()),
            limit: Some(1),
            ..Default::default()
        },
    )
    .unwrap();
    assert!(page.next_cursor.is_some());
    let second = list(
        &c,
        Filter {
            cursor: page.next_cursor,
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(second.items.len(), 1);
    assert_ne!(page.items[0].assessment_id, second.items[0].assessment_id);
    assert!(
        list(
            &c,
            Filter {
                to: Some("2000-01-01".into()),
                ..Default::default()
            }
        )
        .unwrap()
        .items
        .is_empty()
    );
    assert_eq!(quran::surahs(&c).unwrap()[0].number, 1);
    assert!(!quran::ayahs(&c, &v.planned[0]).unwrap()[0].words.is_empty());
}
#[test]
fn missing_direct_score_blocks_final_and_override_requires_reason() {
    let (mut c, mut v) = setup();
    let r = rubrics::create(&mut c, "Langsung", "blank").unwrap();
    let ver = &r.versions[0].id;
    let draft=serde_json::from_value(json!({"name":"Langsung","passThreshold":"80","criteria":[{"id":"new:a","name":"Bacaan","method":"direct","minScore":"0","maxScore":"100","weight":"100","rules":[]}],"bands":[]})).unwrap();
    rubrics::update(&mut c, &r.id, ver, draft).unwrap();
    let key = rubrics::publish(&mut c, &r.id, ver).unwrap().draft.criteria[0]
        .id
        .clone();
    v.rubric_version_id = ver.clone();
    let id = create(&mut c, v).unwrap().id;
    let mut s = input(&id);
    assert!(!save(&mut c, s.clone()).unwrap().preview.complete);
    assert!(finalize(&mut c, &id, 1).is_err());
    s.expected_revision = 1;
    s.inputs.overrides.insert(
        key.clone(),
        tahfidz_core::scoring::Override {
            raw: "90".into(),
            reason: " ".into(),
        },
    );
    assert!(save(&mut c, s.clone()).is_err());
    s.inputs.direct.insert(key.clone(), "75".into());
    s.inputs.overrides.get_mut(&key).unwrap().reason = "Koreksi".into();
    save(&mut c, s).unwrap();
    let result = finalize(&mut c, &id, 2).unwrap();
    assert_eq!(result.result.display_score.as_deref(), Some("90.00"));
    assert_eq!(
        result.result.unrounded_score.as_deref(),
        Some("90.00000000")
    );
    assert_eq!(result.result.passed, Some(true));
    assert_eq!(result.data.inputs.direct[&key], "75");
    assert!(revise(&mut c, &result.data.record_id, &"a".repeat(4000)).is_ok());
}
fn setup() -> (Connection, Create) {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    quran::install(
        &mut c,
        include_str!("../../src-tauri/resources/quran/quran-uthmani.txt"),
        include_str!("../../src-tauri/resources/quran/quran-data.xml"),
    )
    .unwrap();
    let student = students::save_student(
        &mut c,
        None,
        students::StudentInput {
            code: "S1".into(),
            name: "Ali".into(),
            ..Default::default()
        },
    )
    .unwrap();
    let r = rubrics::create(&mut c, "Awal", "tahfidz_basic").unwrap();
    let v = rubrics::publish(&mut c, &r.id, &r.versions[0].id).unwrap();
    let activity: String = c
        .query_row(
            "SELECT id FROM activity_types WHERE name='Setoran'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    (c,serde_json::from_value(json!({"studentId":student.id,"activityTypeId":activity,"rubricVersionId":v.id,"planned":[{"start":"1:1","end":"1:2"},{"start":"1:3","end":"1:4"}]})).unwrap())
}
fn input(id: &str) -> Save {
    serde_json::from_value(json!({"id":id,"expectedRevision":0,"actual":[{"start":"1:1","end":"1:3"}],"lastAyah":"1:3","notes":"Ulangi","direct":{},"overrides":{},"annotations":[{"clientEventId":"e","ayah":"1:3","kind":"note","active":true}]})).unwrap()
}
#[test]
fn requires_active_reference_and_valid_plan() {
    let (mut c, mut data) = setup();
    assert!(matches!(
        create(&mut db::open(":memory:".as_ref()).unwrap(), data.clone()),
        Err(CoreError::QuranNotReady)
    ));
    data.enrollment_id = Some("unknown".into());
    assert!(create(&mut c, data.clone()).is_err());
    data.enrollment_id = None;
    data.planned[0].end = "2:999".into();
    assert!(create(&mut c, data).is_err());
    assert!(list(&c, Filter::default()).unwrap().items.is_empty());
}
#[test]
fn autosave_conflicts_and_undo_preserve_history() {
    let (mut c, data) = setup();
    let id = create(&mut c, data).unwrap().id;
    assert!(finalize(&mut c, &id, 0).is_err());
    let mut s = input(&id);
    assert_eq!(save(&mut c, s.clone()).unwrap().lock_version, 1);
    assert!(
        matches!(save(&mut c,s.clone()),Err(CoreError::Conflict{current}) if current["notes"]=="Ulangi")
    );
    assert!(
        matches!(finalize(&mut c,&id,0),Err(CoreError::Conflict{current}) if current["lockVersion"]==1)
    );
    s.expected_revision = 1;
    s.inputs.actual[0].end = "1:2".into();
    assert!(
        matches!(save(&mut c,s.clone()),Err(CoreError::Validation(e)) if e.field=="annotations.e")
    );
    s.inputs.actual[0].end = "1:5".into();
    assert!(save(&mut c, s.clone()).is_err());
    s.inputs.actual[0].end = "1:3".into();
    s.inputs.annotations.clear();
    save(&mut c, s).unwrap();
    assert!(!work(&c, &id).unwrap().data.inputs.annotations[0].active);
    let mut retry = input(&id);
    retry.expected_revision = 2;
    assert!(save(&mut c, retry).is_err());
    assert_eq!(work(&c, &id).unwrap().lock_version, 2);
}
#[test]
fn snapshots_penalties_and_revision_pointer() {
    let (mut c, data) = setup();
    let Created { id, record_id } = create(&mut c, data).unwrap();
    c.execute(
        "UPDATE activity_types SET name='Baru' WHERE name='Setoran'",
        [],
    )
    .unwrap();
    let w = work(&c, &id).unwrap();
    assert_eq!(w.data.activity.name, "Setoran");
    let mut s = input(&id);
    s.inputs.annotations[0].kind = "penalty".into();
    s.inputs.annotations[0].rule_id = Some("foreign".into());
    assert!(save(&mut c, s.clone()).is_err());
    s.inputs.annotations[0].rule_id = Some(w.data.rubric.draft.criteria[0].rules[0].id.clone());
    s.inputs.annotations[0].word_id = Some(
        c.query_row(
            "SELECT id FROM edition_words WHERE source_word_key='1:1:1'",
            [],
            |r| r.get(0),
        )
        .unwrap(),
    );
    assert!(save(&mut c, s.clone()).is_err());
    s.inputs.annotations[0].word_id = None;
    let preview = save(&mut c, s).unwrap().preview;
    assert_ne!(preview.display_score.as_deref(), Some("100.00"));
    let result = finalize(&mut c, &id, 1).unwrap();
    assert_eq!(preview.display_score, result.result.display_score);
    assert!(work(&c, &id).is_err());
    assert!(finalize(&mut c, &id, 1).is_err());
    assert!(revise(&mut c, &record_id, " ").is_err());
    let rev = revise(&mut c, &record_id, "Koreksi").unwrap();
    assert!(void(&mut c, &record_id, "Batal").is_err());
    assert!(revise(&mut c, &record_id, "Lagi").is_err());
    cancel(&mut c, &rev.id).unwrap();
    let rev = revise(&mut c, &record_id, "Koreksi").unwrap();
    let current = || Filter {
        status: Some("final".into()),
        ..Default::default()
    };
    let rows = list(&c, current()).unwrap().items;
    assert_eq!(rows[0].assessment_id, id);
    assert!(rows[0].has_draft_revision);
    let w = work(&c, &rev.id).unwrap();
    assert_eq!(w.data.revision, 3);
    assert_eq!(w.preview.display_score, preview.display_score);
    finalize(&mut c, &rev.id, 0).unwrap();
    assert_eq!(get(&c, &id).unwrap().status, "superseded");
    let rows = list(&c, current()).unwrap().items;
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].current_final_id.as_deref(), Some(rev.id.as_str()));
    let profile = || tahfidz_core::mutabaah::progress(&c, &w.data.student.id, None).unwrap();
    assert_eq!(profile().assessments.total, 1);
    assert_eq!(profile().assessments.latest[0].assessment_id, rev.id);
    assert!(void(&mut c, &record_id, "Batal").unwrap().voided);
    let profile = tahfidz_core::mutabaah::progress(&c, &w.data.student.id, None).unwrap();
    assert_eq!(profile.assessments.total, 0);
    assert!(revise(&mut c, &record_id, "Lagi").is_err());
    assert_eq!(
        get(&c, &rev.id).unwrap().void_reason.as_deref(),
        Some("Batal")
    );
}

fn listed(c: &Connection, status: Option<&str>, query: Option<&str>) -> Vec<String> {
    list(
        c,
        Filter {
            status: status.map(Into::into),
            query: query.map(Into::into),
            ..Default::default()
        },
    )
    .unwrap()
    .items
    .into_iter()
    .map(|i| i.assessment_id)
    .collect()
}
#[test]
fn voided_final_is_listed_as_cancelled() {
    let (mut c, v) = setup();
    let kept = create(&mut c, v.clone()).unwrap();
    let voided = create(&mut c, v.clone()).unwrap();
    let dropped = create(&mut c, v).unwrap();
    for id in [&kept.id, &voided.id] {
        save(&mut c, input(id)).unwrap();
        finalize(&mut c, id, 1).unwrap();
    }
    void(&mut c, &voided.record_id, "Salah santri").unwrap();
    cancel(&mut c, &dropped.id).unwrap();

    assert_eq!(listed(&c, Some("final"), None), [kept.id]);
    let mut cancelled = listed(&c, Some("cancelled"), None);
    cancelled.sort();
    let mut expected = vec![voided.id, dropped.id];
    expected.sort();
    assert_eq!(cancelled, expected);
    assert_eq!(listed(&c, None, None).len(), 3);
}
#[test]
fn search_runs_before_pagination() {
    let (mut c, mut v) = setup();
    let oldest = create(&mut c, v.clone()).unwrap();
    c.execute(
        "UPDATE assessments SET assessed_at='2020-01-01T00:00:00.000Z' WHERE id=?",
        [&oldest.id],
    )
    .unwrap();
    v.student_id = students::save_student(
        &mut c,
        None,
        students::StudentInput {
            code: "S2".into(),
            name: "Umar".into(),
            ..Default::default()
        },
    )
    .unwrap()
    .id;
    for _ in 0..2 {
        create(&mut c, v.clone()).unwrap();
    }
    let page = list(
        &c,
        Filter {
            query: Some(" ALI ".into()),
            limit: Some(1),
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(page.items[0].assessment_id, oldest.id);
    assert!(page.next_cursor.is_none());
    assert_eq!(listed(&c, None, Some("s2")).len(), 2);
    assert_eq!(listed(&c, None, Some("setoran")).len(), 3);
    assert!(listed(&c, None, Some("tidak ada")).is_empty());
}
