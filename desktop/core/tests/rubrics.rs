use serde_json::json;
use tahfidz_core::{db, error::CoreError, rubrics::*};
fn draft() -> Draft {
    serde_json::from_value(json!({"name":"Tahfidz","passThreshold":"80","criteria":[
{"id":"new:a","name":"Kelancaran","method":"deduction","minScore":"0","maxScore":"100","weight":"60","rules":[{"id":"new:r","name":"Terhenti","severityLabel":"Ringan","deductionPoints":"5"}]},
{"id":"new:b","name":"Fashahah","method":"direct","minScore":"1","maxScore":"5","weight":"40","rules":[]}],
"bands":[{"id":"new:d","label":"Perlu latihan","lowerBound":"0","upperBound":"80"},{"id":"new:e","label":"Baik","lowerBound":"80","upperBound":"100"}]})).unwrap()
}
#[test]
fn publish_checks_saved_draft() {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    let r = create(&mut c, "Awal", "blank").unwrap();
    let v = &r.versions[0].id;
    assert!(
        matches!(publish(&mut c, &r.id, v), Err(CoreError::Validation(e)) if e.message.contains("minimal satu kriteria"))
    );
    for (path, value, field) in [
        ("/criteria/1/weight", json!("39.9999"), "criteria"),
        ("/criteria/1/maxScore", json!("1"), "criteria.1.maxScore"),
        (
            "/criteria/1/minPassNormalized",
            json!("101"),
            "criteria.1.minPassNormalized",
        ),
        ("/passThreshold", json!("100.0001"), "passThreshold"),
        (
            "/criteria/0/rules/0/deductionPoints",
            json!("0"),
            "criteria.0.rules.0.deductionPoints",
        ),
        (
            "/criteria/1/rules",
            json!([{"id":"new:z","name":"Salah","deductionPoints":"1"}]),
            "criteria.1.rules",
        ),
        ("/bands/1/lowerBound", json!("79"), "bands"),
        ("/bands/1/lowerBound", json!("81"), "bands"),
        ("/bands/1/upperBound", json!("99"), "bands"),
    ] {
        let mut data = json!(draft());
        *data.pointer_mut(path).unwrap() = value;
        update(&mut c, &r.id, v, serde_json::from_value(data).unwrap()).unwrap();
        assert!(
            matches!(publish(&mut c,&r.id,v),Err(CoreError::Validation(e)) if e.field==field),
            "{path}"
        );
    }
    let mut d = draft();
    d.bands.clear();
    update(&mut c, &r.id, v, d).unwrap();
    assert_eq!(publish(&mut c, &r.id, v).unwrap().status, "published");
}
#[test]
fn history_is_isolated_and_archive_blocks_changes() {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    let r = create(&mut c, "Awal", "blank").unwrap();
    let v = &r.versions[0].id;
    update(&mut c, &r.id, v, draft()).unwrap();
    let first = publish(&mut c, &r.id, v).unwrap();
    assert!(matches!(
        update(&mut c, &r.id, v, draft()),
        Err(CoreError::InvalidState(_))
    ));
    assert!(matches!(
        clone_version(&mut c, "other", v),
        Err(CoreError::NotFound)
    ));
    let next = clone_version(&mut c, &r.id, v).unwrap();
    assert!(clone_version(&mut c, &r.id, v).is_err());
    assert_ne!(
        next.draft.criteria[0].rules[0].id,
        first.draft.criteria[0].rules[0].id
    );
    assert_ne!(next.draft.bands[0].id, first.draft.bands[0].id);
    let mut d = next.draft;
    d.name = "Lanjut".into();
    update(&mut c, &r.id, &next.id, d).unwrap();
    publish(&mut c, &r.id, &next.id).unwrap();
    assert_eq!(list(&c, false).unwrap()[0].latest_version, 2);
    tahfidz_core::settings::update(&mut c, json!({"defaultRubricId":r.id})).unwrap();
    archive(&mut c, &r.id).unwrap();
    assert!(
        tahfidz_core::settings::get(&c)
            .unwrap()
            .default_rubric_id
            .is_none()
    );
    assert!(list(&c, false).unwrap().is_empty());
    assert_eq!(list(&c, true).unwrap().len(), 1);
    let old = &get(&c, &r.id).unwrap().versions[1];
    assert_eq!(old.status, "retired");
    assert_eq!(old.draft.name, "Tahfidz");
    assert!(matches!(
        clone_version(&mut c, &r.id, v),
        Err(CoreError::NotFound)
    ));
}
#[test]
fn preview_uses_transient_ids_and_counts_once() {
    let event =
        json!({"kind":"penalty","id":"once","criterionId":"new:a","ruleId":"new:r","active":true});
    let input=serde_json::from_value(json!({"direct":{"new:b":"4"},"overrides":{},"events":[event,event,{"kind":"note","id":"note","active":true},{"kind":"penalty","id":"off","criterionId":"new:a","ruleId":"new:r","active":false}]})).unwrap();
    let result = json!(preview(&draft(), input).unwrap());
    assert_eq!(result["displayScore"], "87.00");
    assert_eq!(result["criteria"][0]["deductions"][0]["eventId"], "once");
    assert!(!preview(&draft(), Default::default()).unwrap().complete);
}
#[test]
fn preset_covers_boundaries_and_invalid_edit_rolls_back() {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    let r = create(&mut c, "Awal", "tahfidz_basic").unwrap();
    let v = &r.versions[0];
    assert_eq!(v.draft.criteria.len(), 3);
    let mut d = draft();
    d.criteria[0].weight = "60.00001".into();
    assert!(update(&mut c, &r.id, &v.id, d).is_err());
    assert_eq!(publish(&mut c, &r.id, &v.id).unwrap().draft.bands.len(), 5);
}

#[test]
fn summary_tells_whether_a_version_is_published() {
    let mut c = db::open(":memory:".as_ref()).unwrap();
    let r = create(&mut c, "Awal", "tahfidz_basic").unwrap();
    assert!(!list(&c, false).unwrap()[0].has_published);
    publish(&mut c, &r.id, &r.versions[0].id).unwrap();
    assert!(list(&c, false).unwrap()[0].has_published);
    clone_version(&mut c, &r.id, &r.versions[0].id).unwrap();
    let summary = &list(&c, false).unwrap()[0];
    assert_eq!(summary.latest_status, "draft");
    assert!(summary.has_published);
}
