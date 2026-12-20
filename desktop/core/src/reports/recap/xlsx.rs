use super::{layout::*, *};
use rust_xlsxwriter::{
    Color, DocProperties, Format, FormatAlign, FormatBorder, Workbook, Worksheet, XlsxError,
};

const PAPER_A4: u8 = 9;
const MM_PER_INCH: f64 = 25.4;

pub fn render(report: &RecapReport, table: &Table) -> Result<Vec<u8>> {
    build(report, table).map_err(render_error)
}
fn build(report: &RecapReport, table: &Table) -> std::result::Result<Vec<u8>, XlsxError> {
    let mut book = Workbook::new();
    book.set_properties(&DocProperties::new().set_title(format!("{} {}", title(report.language), report.group)));
    let sheet = book.add_worksheet();
    sheet.set_name(title(report.language))?;
    for (i, c) in (0u16..).zip(&table.columns) {
        // Satu satuan lebar Excel sekitar 7 piksel pada 96 dpi, ditambah 5 piksel jarak tepi.
        sheet.set_column_width(i, (f64::from(c.width) / MM_PER_INCH * 96.0 - 5.0) / 7.0)?;
    }
    let last = u16::try_from(table.columns.len() - 1).unwrap_or(u16::MAX);
    let text = |size: f64, color: u32| {
        Format::new()
            .set_font_size(size)
            .set_font_color(Color::RGB(color))
            .set_align(FormatAlign::VerticalCenter)
    };
    let mut row = 0;
    let institution = report.institution.trim();
    if !institution.is_empty() {
        let format = text(11.0, MUTED).set_shrink();
        sheet.merge_range(row, 0, row, last, institution, &format)?;
        row += 1;
    }
    sheet.merge_range(row, 0, row, last, title(report.language), &text(18.0, INK).set_bold())?;
    sheet.set_row_height(row, 28)?;
    row += 1;
    for (label, value) in details(report) {
        let format = text(10.0, INK).set_shrink();
        sheet.merge_range(row, 0, row, last, &format!("{label}: {value}"), &format)?;
        row += 1;
    }
    row = body(sheet, table, row + 1)?;
    sheet.merge_range(row + 1, 0, row + 1, last, &summary(&report.recap, report.language), &text(10.0, INK))?;
    let footer = report.footer.trim();
    if !footer.is_empty() {
        let format = text(10.0, MUTED)
            .set_text_wrap()
            .set_align(FormatAlign::Top);
        // Sel gabungan tidak melebar sendiri, jadi tingginya diperkirakan dari panjang teks.
        let per_line = if table.landscape { 125 } else { 85 };
        let lines = footer
            .lines()
            .map(|l| l.chars().count().div_ceil(per_line).max(1))
            .sum::<usize>();
        sheet.merge_range(row + 2, 0, row + 2, last, footer, &format)?;
        sheet.set_row_height(row + 2, (lines.min(25) * 15) as f64)?;
    }
    page_setup(sheet, report, table);
    book.save_to_buffer()
}
/// Menulis kepala dan isi tabel; mengembalikan baris kosong pertama di bawahnya.
fn body(sheet: &mut Worksheet, table: &Table, head: u32) -> std::result::Result<u32, XlsxError> {
    let base = |align: Align| {
        let format = if align == Align::Center {
            Format::new()
        } else {
            Format::new().set_indent(1)
        };
        format
            .set_border(FormatBorder::Thin)
            .set_border_color(Color::RGB(LINE))
            .set_align(FormatAlign::VerticalCenter)
            .set_align(match align {
                Align::Left => FormatAlign::Left,
                Align::Center => FormatAlign::Center,
            })
            .set_text_wrap()
    };
    for (i, c) in (0u16..).zip(&table.columns) {
        let heading = if c.unit.is_empty() {
            c.title.to_string()
        } else {
            format!("{}\n({})", c.title, c.unit)
        };
        let format = base(c.align)
            .set_bold()
            .set_font_color(Color::RGB(INK))
            .set_background_color(Color::RGB(HEAD));
        sheet.write_string_with_format(head, i, heading, &format)?;
    }
    sheet.set_row_height(head, 34)?;
    let mut row = head + 1;
    for cells in &table.rows {
        for ((i, cell), c) in (0u16..).zip(cells).zip(&table.columns) {
            let format = base(c.align).set_font_color(Color::RGB(cell.tone.color()));
            match &cell.value {
                // Teks ditulis sebagai string, jadi nama berawalan "=" tidak menjadi rumus.
                Value::Text(t) => sheet.write_string_with_format(row, i, t, &format)?,
                Value::Number(n) => sheet.write_number_with_format(row, i, *n as f64, &format)?,
                Value::Decimal(d) => match d.parse::<f64>() {
                    Ok(n) => sheet.write_number_with_format(row, i, n, &format)?,
                    Err(_) => sheet.write_string_with_format(row, i, d, &format)?,
                },
            };
        }
        row += 1;
    }
    sheet.set_repeat_rows(head, head)?;
    sheet.set_freeze_panes(head + 1, 0)?;
    Ok(row)
}
fn page_setup(sheet: &mut Worksheet, report: &RecapReport, table: &Table) {
    sheet.set_paper_size(PAPER_A4);
    if table.landscape {
        sheet.set_landscape();
    } else {
        sheet.set_portrait();
    }
    let side = f64::from(MARGIN) / MM_PER_INCH;
    sheet
        .set_margins(side, side, side, 0.75, 0.3, 0.35)
        .set_print_fit_to_pages(1, 0)
        .set_print_center_horizontally(true)
        .set_screen_gridlines(false)
        .set_footer(format!(
            "&L&9{} {}&R&9Halaman &P {} &N",
            report.language.pick("Dibuat", "Dijana"),
            report.created,
            report.language.pick("dari", "daripada"),
        ));
}
