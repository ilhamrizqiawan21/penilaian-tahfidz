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
pub fn export(path: &str, data: Vec<CsvRow>) -> Result<Export> {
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
    write!(
        writer,
        "\u{feff}Tanggal,Kode santri,Santri,Program,Versi program,Kegiatan,Rubrik,Versi rubrik,Nilai,Lulus,Predikat\r\n"
    )?;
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
