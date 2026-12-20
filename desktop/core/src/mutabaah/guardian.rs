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
    #[serde(skip)]
    pub language: Language,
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
    logs.retain(|l| l.date >= a);
    let days = a
        .iter_days()
        .take_while(|d| *d <= b)
        .filter(|d| !cal.off(*d))
        .collect::<Vec<_>>();
    // Target dinilai untuk seluruh periode laporan (pekan, bulan, atau rentang bebas), sama dengan rekap halaqah.
    let targets = targets::over_period(
        &cal,
        &days,
        b,
        &logs,
        targets::load(c, Some(s), a, b)?.remove(s).unwrap_or_default(),
    )?;
    let sum = Stats::sum(logs.iter());
    let active_days = days.len();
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
        language: settings.language,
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
const BULAN: [&str; 12] = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
];
const BULAN_MELAYU: [&str; 12] = [
    "Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis",
];
/// Tanggal untuk teks wali, mis. "19 Des 2026".
pub(crate) fn tanggal(d: NaiveDate, language: Language) -> String {
    format!("{} {} {}", d.day(), language.pick(BULAN, BULAN_MELAYU)[d.month0() as usize], d.year())
}
/// Angka desimal kanonik tanpa nol berlebih: "1.40" → "1,4" (Indonesia) atau "1.4" (Melayu).
pub(crate) fn angka(n: &str, language: Language) -> String {
    let n = if n.contains('.') { n.trim_end_matches('0').trim_end_matches('.') } else { n };
    n.replace('.', language.pick(",", "."))
}
/// Periode laporan, mis. "14 Des 2026 sampai 20 Des 2026".
pub(crate) fn rentang(a: NaiveDate, b: NaiveDate, language: Language) -> String {
    if a == b {
        return tanggal(a, language);
    }
    let until = language.pick("sampai", "hingga");
    format!("{} {until} {}", tanggal(a, language), tanggal(b, language))
}
pub fn guardian_text(c: &Connection, s: &str, from: &str, to: &str) -> Result<Text> {
    let (a, b) = period(from, to)?;
    let g = guardian(c, s, from, to)?;
    let t = &g.totals;
    let language = g.language;
    let pages = language.pick("halaman", "muka surat");
    let title = language.pick("Rekap hafalan", "Ringkasan hafazan");
    let days = language.pick("Hari setoran", "Hari hantar");
    let of = language.pick("dari", "daripada");
    let target = language.pick("Target", "Sasaran");
    let mut lines = vec![
        g.institution_name.clone(),
        format!("{title} {}", g.student.name),
        rentang(a, b, language),
        String::new(),
        format!("Ziyadah: {} ayat (≈ {} {pages})", t.ziyadah_ayahs, angka(&t.ziyadah_pages, language)),
        format!("Murajaah: ≈ {} {pages}", angka(&t.murajaah_pages, language)),
        format!("{days}: {} {of} {} hari halaqah", t.log_days, t.active_days),
    ];
    for tp in &g.targets {
        let unit = if tp.target.unit == "ayah" { "ayat" } else { pages };
        let kind = if tp.target.kind == "ziyadah" { "ziyadah" } else { "murajaah" };
        lines.push(format!(
            "{target} {kind}: {} / {} {unit} ({})",
            angka(&tp.achieved, language),
            angka(&tp.expected, language),
            if tp.met { "tercapai" } else { "belum tercapai" }
        ));
    }
    let notes = g
        .logs
        .iter()
        .filter_map(|l| l.notes.as_deref().map(str::trim).filter(|n| !n.is_empty()).map(|n| (l.date, n)))
        .collect::<Vec<_>>();
    if !notes.is_empty() {
        lines.push(String::new());
        lines.push("Catatan guru:".into());
        for (day, note) in notes {
            lines.push(format!("- {}: {note}", tanggal(day, language)));
        }
    }
    lines.push(String::new());
    lines.push(g.teacher_name.clone());
    lines.push(g.footer.clone());
    Ok(Text {
        text: lines.join("\n").trim().into(),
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
