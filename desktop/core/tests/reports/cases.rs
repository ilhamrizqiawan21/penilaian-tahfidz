use super::*;
use tahfidz_core::{
    language::Language,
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
    let out = reports::export(path.to_str().unwrap(), data.clone(), Language::Id).unwrap();
    assert_eq!(out.rows, 1);
    let csv = std::fs::read_to_string(path).unwrap();
    assert_eq!(csv.lines().count(), 2);
    assert!(csv.contains("\"'=Santri, \"\"Uji\"\"\""));
    assert!(csv.contains("100.00"));
    let path = dir.path().join("melayu.csv");
    reports::export(path.to_str().unwrap(), data, Language::Ms).unwrap();
    assert!(std::fs::read_to_string(path).unwrap().contains("Tarikh,Kod pelajar,Pelajar,"));
    assert!(reports::export("data.sqlite", vec![], Language::Id).is_err());
}
fn recap_report(count: usize, target: Option<u64>) -> reports::RecapReport {
    use tahfidz_core::mutabaah::{Recap, RecapRow};
    let names = ["=Ali \"Uji\"", "Budi", "Muḥammad ʿAbdurraḥmān bin Abdullah Al-Faruqi Nasution", "Citra"];
    reports::RecapReport {
        language: Default::default(),
        institution: "Rumah Tahfidz Al-Furqan".into(),
        teacher: "Ustadz Ahmad".into(),
        group: "Halaqah Subuh".into(),
        period: "14 Des 2026 sampai 20 Des 2026".into(),
        created: "20 Des 2026".into(),
        footer: "Laporan ini dibuat untuk wali santri dan pengurus.".into(),
        recap: Recap {
            working_days: 5,
            rows: (0..count)
                .map(|i| RecapRow {
                    student_id: i.to_string(),
                    name: names[i % names.len()].into(),
                    ziyadah_ayahs: if i % 2 == 0 { 10 } else { 3 },
                    target_ayahs: target.filter(|_| i % 4 != 3),
                    murajaah_pages: "1.5".into(),
                    days_logged: 2,
                    needs_repeat: i % 3,
                })
                .collect(),
        },
    }
}
fn save_recap(dir: &std::path::Path, name: &str, report: &reports::RecapReport) -> std::path::PathBuf {
    let path = dir.join(name);
    let out = reports::export_recap(path.to_str().unwrap(), report).unwrap();
    assert_eq!(out.rows, report.recap.rows.len());
    path
}
fn sheet_xml(path: &std::path::Path) -> String {
    use std::io::Read;
    let mut archive = zip::ZipArchive::new(std::fs::File::open(path).unwrap()).unwrap();
    let mut xml = String::new();
    archive.by_name("xl/worksheets/sheet1.xml").unwrap().read_to_string(&mut xml).unwrap();
    xml
}
#[test]
fn recap_excel_matches_the_screen() {
    use calamine::{Data, Reader};
    let dir = tempfile::tempdir().unwrap();
    let path = save_recap(dir.path(), "rekap.xlsx", &recap_report(4, Some(10)));
    let mut book: calamine::Xlsx<_> = calamine::open_workbook(&path).unwrap();
    let sheet = book.worksheet_range("Rekap Hafalan").unwrap();
    let rows = sheet.rows().map(<[Data]>::to_vec).collect::<Vec<_>>();
    let head = rows.iter().position(|r| r[0] == Data::String("No".into())).unwrap();
    assert_eq!(rows[head].len(), 8);
    let text = |t: &str| Data::String(t.into());
    assert_eq!(
        rows[head + 1],
        [
            Data::Float(1.0),
            text("=Ali \"Uji\""),
            Data::Float(10.0),
            Data::Float(10.0),
            Data::Float(1.5),
            Data::Float(2.0),
            Data::Float(0.0),
            text("Tercapai"),
        ]
    );
    assert_eq!(rows[head + 2][7], text("Kurang 7 ayat"));
    assert_eq!(rows[head + 4][7], text("Tanpa target"));
    assert!(!sheet_xml(&path).contains("<f>"));
    let all = format!("{rows:?}");
    assert!(all.contains("2 dari 3 santri bertarget"));
    assert!(all.contains("Halaqah Subuh") && all.contains("14 Des 2026 sampai 20 Des 2026"));
}
#[test]
fn recap_paper_is_a4_and_follows_the_columns() {
    let dir = tempfile::tempdir().unwrap();
    for (target, orientation, media_box) in [
        (Some(10), "landscape", "[0 0 841.8898 595.27563]"),
        (None, "portrait", "[0 0 595.27563 841.8898]"),
    ] {
        let report = recap_report(60, target);
        let xml = sheet_xml(&save_recap(dir.path(), "rekap.xlsx", &report));
        assert!(xml.contains(r#"paperSize="9""#), "{xml}");
        assert_eq!(xml.contains(r#"orientation="landscape""#), orientation == "landscape");
        let pdf = std::fs::read(save_recap(dir.path(), "rekap.PDF", &report)).unwrap();
        assert!(pdf.starts_with(b"%PDF-"));
        let text = String::from_utf8_lossy(&pdf);
        assert!(text.contains(&format!("/MediaBox{media_box}")), "{media_box}");
        assert!(text.matches("/MediaBox").count() > 1);
    }
}
#[test]
fn recap_export_rejects_other_files() {
    let dir = tempfile::tempdir().unwrap();
    let report = recap_report(1, None);
    for name in ["rekap.csv", "rekap.xls", "rekap"] {
        let path = dir.path().join(name);
        assert!(reports::export_recap(path.to_str().unwrap(), &report).is_err());
        assert!(!path.exists());
    }
    assert!(reports::export_recap("rekap.pdf", &report).is_err());
}
/// Menyimpan contoh untuk diperiksa mata: CONTOH_REKAP=/folder cargo test contoh_rekap -- --ignored
#[test]
#[ignore]
fn contoh_rekap() {
    let dir = std::path::PathBuf::from(std::env::var("CONTOH_REKAP").unwrap());
    for (name, target) in [("mendatar", Some(10)), ("tegak", None)] {
        let report = recap_report(45, target);
        save_recap(&dir, &format!("{name}.pdf"), &report);
        save_recap(&dir, &format!("{name}.xlsx"), &report);
    }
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
