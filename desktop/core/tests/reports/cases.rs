use super::*;
use tahfidz_core::{
    programs,
    reports::{self, ReportFilter},
};
fn finish(c: &mut Connection, v: &Create, n: usize) -> Created {
    let a = create(c, v.clone()).unwrap();
    let mut s = input(&a.id);
    let rule = work(c, &a.id).unwrap().data.rubric.draft.criteria[0].rules[0]
        .id
        .clone();
    for i in 0..=n {
        let mut p = s.inputs.annotations[0].clone();
        p.client_event_id = format!("p{i}");
        p.kind = "penalty".into();
        p.rule_id = Some(rule.clone());
        p.active = i < n;
        s.inputs.annotations.push(p);
    }
    save(c, s).unwrap();
    finalize(c, &a.id, 1).unwrap();
    a
}
#[test]
fn current_finals_and_penalties() {
    let (mut c, v) = setup();
    let a = finish(&mut c, &v, 2);
    let rev = revise(&mut c, &a.record_id, "Koreksi").unwrap();
    finalize(&mut c, &rev.id, 0).unwrap();
    finish(&mut c, &v, 1);
    let b = finish(&mut c, &v, 2);
    void(&mut c, &b.record_id, "Batal").unwrap();
    create(&mut c, v.clone()).unwrap();
    let f = ReportFilter {
        student_id: Some(v.student_id),
        ..Default::default()
    };
    let r = reports::student(&c, &f).unwrap();
    assert_eq!(r.history.len(), 2);
    assert_eq!(reports::csv_rows(&c, &f).unwrap().len(), 2);
    let another = ReportFilter {
        student_id: Some(tahfidz_core::ids::new()),
        ..Default::default()
    };
    assert!(matches!(
        reports::student(&c, &another),
        Err(CoreError::NotFound)
    ));
    assert!(reports::csv_rows(&c, &another).unwrap().is_empty());
    assert_eq!(r.mistakes.len(), 1);
    assert_eq!(
        (r.mistakes[0].event_count, r.mistakes[0].session_count),
        (3, 2)
    );
    assert_eq!(r.summary.last_ayah.unwrap().ayah_number, 3);
    assert!(reports::student(&c, &ReportFilter::default()).is_err());
}
#[test]
fn unique_progress_and_filters() {
    let (mut c, mut v) = setup();
    let p = programs::create(
        &mut c,
        programs::ProgramInput {
            name: "Hafalan".into(),
            ranges: v.planned.clone(),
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
    finish(&mut c, &v, 0);
    finish(&mut c, &v, 0);
    let activity = v.activity_type_id.clone();
    v.activity_type_id = c
        .query_row(
            "SELECT id FROM activity_types WHERE name='Murajaah'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    finish(&mut c, &v, 0);
    let mut f = ReportFilter {
        student_id: Some(v.student_id.clone()),
        program_id: Some(p.id.clone()),
        ..Default::default()
    };
    let r = reports::student(&c, &f).unwrap();
    assert_eq!((r.summary.sessions, r.summary.murajaah), (3, 1));
    let g = &r.progress[0];
    assert_eq!((g.unique_ayahs, g.target_ayahs, g.sessions), (3, 4, 3));
    assert_eq!(g.percent, "75.0");
    f.activity_type_id = Some(activity.clone());
    let s = reports::overview(&c, &f).unwrap().summary;
    assert_eq!((s.sessions, s.students, s.passed), (2, 1, 2));
    transfer_history(&mut c, &mut v, &p.id, ver, activity, &f);
    f.from = Some("2099-01-01".into());
    assert_eq!(reports::overview(&c, &f).unwrap().summary.sessions, 0);
    f.to = Some("2000-01-01".into());
    assert!(reports::overview(&c, &f).is_err());
}
fn transfer_history(
    c: &mut Connection,
    v: &mut Create,
    p: &str,
    ver: &str,
    activity: String,
    f: &ReportFilter,
) {
    let next = programs::clone_version(c, p, ver).unwrap();
    let mut ranges = v.planned.clone();
    ranges[1].end = "1:6".into();
    programs::update(
        c,
        p,
        &next.id,
        programs::ProgramInput {
            name: "Lanjutan".into(),
            ranges,
            ..Default::default()
        },
    )
    .unwrap();
    programs::publish(c, p, &next.id).unwrap();
    v.enrollment_id = Some(
        programs::transfer(c, v.enrollment_id.as_deref().unwrap(), &next.id)
            .unwrap()
            .id,
    );
    v.activity_type_id = activity;
    finish(c, v, 0);
    let r = reports::student(c, f).unwrap();
    assert_eq!(r.progress.len(), 2);
    let old = r.progress.iter().find(|g| !g.active).unwrap();
    let current = r.progress.iter().find(|g| g.active).unwrap();
    assert_eq!(
        (old.target_ayahs, old.unique_ayahs, old.sessions),
        (4, 3, 2)
    );
    assert_eq!(
        (current.target_ayahs, current.unique_ayahs, current.sessions),
        (6, 3, 1)
    );
}
#[test]
fn csv_escapes_formula_and_quotes() {
    let (mut c, v) = setup();
    finish(&mut c, &v, 0);
    c.execute("UPDATE students SET name=?1", ["=Santri, \"Uji\""])
        .unwrap();
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("hasil.csv");
    let data = reports::csv_rows(&c, &Default::default()).unwrap();
    let out = reports::export(path.to_str().unwrap(), data).unwrap();
    assert_eq!(out.rows, 1);
    let csv = std::fs::read_to_string(path).unwrap();
    assert_eq!(csv.lines().count(), 2);
    assert!(csv.contains("\"'=Santri, \"\"Uji\"\"\""));
    assert!(csv.contains("100.00"));
    assert!(reports::export("data.sqlite", vec![]).is_err());
}
#[test]
fn recap_csv_matches_the_screen() {
    use tahfidz_core::mutabaah::{Recap, RecapRow};
    let row = |name: &str, ziyadah, target| RecapRow {
        student_id: "x".into(),
        name: name.into(),
        ziyadah_ayahs: ziyadah,
        target_ayahs: target,
        murajaah_pages: "1.5".into(),
        days_logged: 2,
        needs_repeat: 1,
    };
    let recap = Recap {
        working_days: 5,
        rows: vec![row("Ali", 10, Some(10)), row("Budi", 3, Some(10)), row("Citra", 4, None)],
    };
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("rekap.csv");
    assert_eq!(reports::export_recap(path.to_str().unwrap(), &recap).unwrap().rows, 3);
    let csv = std::fs::read_to_string(path).unwrap();
    let lines = csv.lines().collect::<Vec<_>>();
    assert!(lines[0].contains("Santri,Ziyadah (ayat),Target ziyadah (ayat)"));
    assert_eq!(lines[1], r#""Ali","10","10","1.5","2","5","1","Tercapai""#);
    assert!(lines[2].ends_with(r#""Belum tercapai""#));
    assert_eq!(lines[3], r#""Citra","4","","1.5","2","5","1","Tanpa target""#);
}
#[test]
fn list_without_status_hides_replaced_revisions() {
    let (mut c, v) = setup();
    let a = finish(&mut c, &v, 1);
    let statuses = |c: &Connection, status: Option<&str>| {
        list(c, Filter { status: status.map(str::to_owned), ..Default::default() })
            .unwrap()
            .items
            .into_iter()
            .map(|i| i.status)
            .collect::<Vec<_>>()
    };
    let rev = revise(&mut c, &a.record_id, "Koreksi").unwrap();
    assert_eq!(statuses(&c, None).len(), 2);
    finalize(&mut c, &rev.id, 0).unwrap();
    assert_eq!(statuses(&c, None), ["final"]);
    assert_eq!(statuses(&c, Some("superseded")), ["superseded"]);
    let rev = revise(&mut c, &a.record_id, "Batal koreksi").unwrap();
    cancel(&mut c, &rev.id).unwrap();
    assert_eq!(statuses(&c, None), ["final"]);
    assert_eq!(statuses(&c, Some("cancelled")), ["cancelled"]);
}
