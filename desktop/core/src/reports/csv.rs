use super::*;
use std::{
    io::{BufWriter, Write},
    path::Path,
};
pub type CsvRow = [String; 11];
#[derive(Serialize)]
pub struct Export {
    pub path: String,
    pub rows: usize,
}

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
    "Program",
    "Versi program",
    "Kegiatan",
    "Rubrik",
    "Versi rubrik",
    "Nilai",
    "Lulus",
    "Predikat",
];
const RECAP_HEADER: [&str; 8] = [
    "Santri",
    "Ziyadah (ayat)",
    "Target ziyadah (ayat)",
    "Murajaah (halaman)",
    "Hari setor",
    "Hari halaqah",
    "Perlu diulang",
    "Status target",
];
pub fn export(path: &str, data: Vec<CsvRow>) -> Result<Export> {
    write_table(path, ASSESSMENT_HEADER, data)
}
/// Menyimpan rekap hafalan satu halaqah dengan angka yang sama seperti di layar.
pub fn export_recap(path: &str, recap: &mutabaah::Recap) -> Result<Export> {
    let rows = recap
        .rows
        .iter()
        .map(|r| {
            let target = r.target_ayahs.filter(|t| *t > 0);
            let status = match target {
                None => "Tanpa target",
                Some(t) if r.ziyadah_ayahs >= 0 && r.ziyadah_ayahs as u64 >= t => "Tercapai",
                Some(_) => "Belum tercapai",
            };
            [
                r.name.clone(),
                r.ziyadah_ayahs.to_string(),
                target.map(|t| t.to_string()).unwrap_or_default(),
                r.murajaah_pages.clone(),
                r.days_logged.to_string(),
                recap.working_days.to_string(),
                r.needs_repeat.to_string(),
                status.into(),
            ]
        })
        .collect();
    write_table(path, RECAP_HEADER, rows)
}
fn write_table<const N: usize>(
    path: &str,
    header: [&str; N],
    data: Vec<[String; N]>,
) -> Result<Export> {
    let target = Path::new(path);
    if !target.is_absolute()
        || !target
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("csv"))
    {
        return Err(invalid("path"));
    }
    let mut file =
        tempfile::NamedTempFile::new_in(target.parent().ok_or_else(|| invalid("path"))?)?;
    let mut writer = BufWriter::new(&mut file);
    write!(writer, "\u{feff}{}\r\n", header.join(","))?;
    let rows = data.len();
    for row in data {
        let line = row.map(|v| field(&v)).join(",");
        write!(writer, "{line}\r\n")?;
    }
    writer.flush()?;
    drop(writer);
    file.as_file().sync_all()?;
    file.persist(target).map_err(|e| e.error)?;
    Ok(Export {
        path: path.into(),
        rows,
    })
}
