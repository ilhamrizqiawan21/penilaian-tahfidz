use super::*;
#[derive(Serialize)]
pub struct Period {
    pub from: String,
    pub to: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GuardianTotals {
    pub ziyadah_ayahs: i64,
    pub ziyadah_pages: String,
    pub murajaah_pages: String,
    pub active_days: usize,
    pub log_days: usize,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Guardian {
    pub student: students::Student,
    pub period: Period,
    pub teacher_name: String,
    pub institution_name: String,
    pub footer: String,
    pub totals: GuardianTotals,
    pub logs: Vec<Log>,
    pub juz_map: Vec<JuzStatus>,
    pub targets: Vec<TargetProgress>,
    pub assessments: Vec<crate::assessments::Item>,
    pub teacher_note: Option<String>,
}
pub fn guardian(c: &Connection, s: &str, from: &str, to: &str) -> Result<Guardian> {
    let (a, b) = period(from, to)?;
    let student = students::student(c, s)?;
    let settings = settings::get(c)?;
    let cal = Calendar::load(c, &settings.week_starts_on)?;
    let mut logs = history(c, Some(s), b)?;
    let juz_map = map(c, &logs)?;
    let targets = targets::achieved(
        &cal,
        b,
        &logs,
        targets::load(c, Some(s), b, b)?
            .remove(s)
            .unwrap_or_default(),
    )?;
    logs.retain(|l| l.date >= a);
    let sum = Stats::sum(logs.iter());
    let active_days = a
        .iter_days()
        .take_while(|d| *d <= b)
        .filter(|d| !cal.off(*d))
        .count();
    let totals = GuardianTotals {
        ziyadah_ayahs: sum.ayahs,
        ziyadah_pages: decimal::canonical(sum.pages),
        murajaah_pages: decimal::canonical(sum.review),
        active_days,
        log_days: sum.days.len(),
    };
    Ok(Guardian {
        student,
        period: Period {
            from: from.into(),
            to: to.into(),
        },
        teacher_name: settings.teacher_name,
        institution_name: settings.institution_name,
        footer: settings.report_footer,
        totals,
        logs,
        juz_map,
        targets,
        assessments: finals(c, Some(s), Some(from), Some(to))?,
        teacher_note: None,
    })
}
#[derive(Serialize)]
pub struct Text {
    pub text: String,
    pub phone: Option<String>,
}
pub fn guardian_text(c: &Connection, s: &str, from: &str, to: &str) -> Result<Text> {
    let g = guardian(c, s, from, to)?;
    let t = g.totals;
    let text = format!(
        "{}\nRekap hafalan {}\n{} sampai {}\n\nZiyadah: {} ayat (≈ {} halaman)\nMurajaah: ≈ {} halaman\nHari setoran: {}\nHari aktif: {}\n\n{}\n{}",
        g.institution_name,
        g.student.name,
        from,
        to,
        t.ziyadah_ayahs,
        t.ziyadah_pages.replace('.', ","),
        t.murajaah_pages.replace('.', ","),
        t.log_days,
        t.active_days,
        g.teacher_name,
        g.footer
    );
    Ok(Text {
        text: text.trim().into(),
        phone: g.student.guardian_phone,
    })
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recap {
    pub working_days: usize,
    pub rows: Vec<RecapRow>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecapRow {
    pub student_id: String,
    pub name: String,
    pub ziyadah_ayahs: i64,
    pub target_ayahs: Option<u64>,
    pub murajaah_pages: String,
    pub days_logged: usize,
    pub needs_repeat: usize,
}
pub fn recap(c: &Connection, group: &str, from: &str, to: &str) -> Result<Recap> {
    let (a, b) = period(from, to)?;
    let students = roster(c, Some(group))?;
    let cal = Calendar::load(c, &settings::get(c)?.week_starts_on)?;
    let days = a
        .iter_days()
        .take_while(|d| *d <= b)
        .filter(|d| !cal.off(*d))
        .collect::<Vec<_>>();
    let logs = grouped(c, Some(a), b)?;
    let targets = targets::load(c, None, a, b)?;
    let mut rows = vec![];
    for s in students {
        let sum = Stats::sum(
            logs.get(&s.id)
                .into_iter()
                .flatten()
                .filter(|l| !cal.off(l.date)),
        );
        let target_ayahs = targets::expected(
            &cal,
            &days,
            targets.get(&s.id).map(Vec::as_slice).unwrap_or_default(),
        )?;
        rows.push(RecapRow {
            student_id: s.id,
            name: s.name,
            ziyadah_ayahs: sum.ayahs,
            target_ayahs,
            murajaah_pages: decimal::canonical(sum.review),
            days_logged: sum.days.len(),
            needs_repeat: sum.repeat,
        });
    }
    Ok(Recap {
        working_days: days.len(),
        rows,
    })
}
