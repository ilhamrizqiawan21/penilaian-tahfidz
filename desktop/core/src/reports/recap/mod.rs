use super::*;
use crate::{error::CoreError, language::Language, settings, time};
use mutabaah::{Recap, angka, rentang, tanggal};
mod layout;
mod pdf;
mod xlsx;

/// Isi laporan rekap satu halaqah, sama dengan angka di layar.
pub struct RecapReport {
    pub language: Language,
    pub institution: String,
    pub teacher: String,
    pub group: String,
    /// Periode siap tampil, mis. "14 Des 2026 sampai 20 Des 2026".
    pub period: String,
    /// Tanggal pembuatan siap tampil.
    pub created: String,
    pub footer: String,
    pub recap: Recap,
}
pub fn recap_report(c: &Connection, group: &str, from: &str, to: &str) -> Result<RecapReport> {
    let recap = mutabaah::recap(c, group, from, to)?;
    let name = c
        .query_row("SELECT name FROM study_groups WHERE id=?1", [group], |r| {
            r.get(0)
        })
        .optional()?
        .ok_or(CoreError::NotFound)?;
    let settings = settings::get(c)?;
    let language = settings.language;
    Ok(RecapReport {
        language,
        institution: settings.institution_name,
        teacher: settings.teacher_name,
        group: name,
        period: rentang(time::date(from, "from")?, time::date(to, "to")?, language),
        created: tanggal(time::today_local(&settings.timezone)?, language),
        footer: settings.report_footer,
        recap,
    })
}
/// Menyimpan rekap sebagai Excel atau PDF sesuai ekstensi jalur tujuan.
pub fn export_recap(path: &str, report: &RecapReport) -> Result<Export> {
    let render = match file::extension(path)?.as_str() {
        "xlsx" => xlsx::render,
        "pdf" => pdf::render,
        _ => return Err(invalid("path")),
    };
    file::save(path, &render(report, &layout::table(&report.recap, report.language))?)?;
    Ok(Export {
        path: path.into(),
        rows: report.recap.rows.len(),
    })
}
fn render_error(e: impl std::error::Error + Send + Sync + 'static) -> CoreError {
    std::io::Error::other(e).into()
}
