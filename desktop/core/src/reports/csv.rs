use super::*;
use crate::language::Language;
pub type CsvRow = [String; 11];

pub fn csv_rows(c: &Connection, f: &ReportFilter) -> Result<Vec<CsvRow>> {
    let mut selected = select(c, f)?;
    selected.sort_unstable_by(|a, b| a.0.assessment_id.cmp(&b.0.assessment_id));
    Ok(selected
        .into_iter()
        .map(|(i, s)| {
            [
                i.assessed_at,
                i.student.code,
                i.student.name,
                s.program.unwrap_or_default(),
                s.version.map(|v| v.to_string()).unwrap_or_default(),
                i.activity_name,
                s.rubric,
                s.rubric_version.to_string(),
                i.display_score.unwrap_or_default(),
                if i.passed == Some(true) {
                    "Ya"
                } else {
                    "Tidak"
                }
                .into(),
                i.grade.unwrap_or_default(),
            ]
        })
        .collect())
}
fn field(value: &str) -> String {
    let trimmed =
        value.trim_start_matches(|c: char| c.is_whitespace() || c.is_control() || c == '\u{feff}');
    let prefix = if trimmed.starts_with(['=', '+', '-', '@']) {
        "'"
    } else {
        ""
    };
    format!("\"{prefix}{}\"", value.replace('"', "\"\""))
}
const ASSESSMENT_HEADER: [&str; 11] = [
    "Tanggal",
    "Kode santri",
    "Santri",
    "Kurikulum",
    "Versi kurikulum",
    "Kegiatan",
    "Kriteria nilai",
    "Versi kriteria",
    "Nilai",
    "Lulus",
    "Predikat",
];
const ASSESSMENT_HEADER_MS: [&str; 11] = [
    "Tarikh",
    "Kod pelajar",
    "Pelajar",
    "Kurikulum",
    "Versi kurikulum",
    "Aktiviti",
    "Kriteria markah",
    "Versi kriteria",
    "Markah",
    "Lulus",
    "Gred",
];
pub fn export(path: &str, data: Vec<CsvRow>, language: Language) -> Result<Export> {
    if file::extension(path)? != "csv" {
        return Err(invalid("path"));
    }
    let rows = data.len();
    let mut text = format!("\u{feff}{}\r\n", language.pick(ASSESSMENT_HEADER, ASSESSMENT_HEADER_MS).join(","));
    for row in data {
        text.push_str(&row.map(|v| field(&v)).join(","));
        text.push_str("\r\n");
    }
    file::save(path, text.as_bytes())?;
    Ok(Export {
        path: path.into(),
        rows,
    })
}
