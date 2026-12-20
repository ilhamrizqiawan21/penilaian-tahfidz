use super::{layout::*, *};
use krilla::{
    Document,
    color::rgb,
    geom::{PathBuilder, Point, Rect},
    metadata::Metadata,
    num::NormalizedF32,
    page::PageSettings,
    paint::Fill,
    surface::Surface,
    text::{Font, TextDirection},
};

const REGULAR: &[u8] = include_bytes!("../../../assets/fonts/PJS-Regular.ttf");
const SEMIBOLD: &[u8] = include_bytes!("../../../assets/fonts/PJS-SemiBold.ttf");
const PT_PER_MM: f32 = 72.0 / 25.4;
const BODY_SIZE: f32 = 9.5;
const SMALL_SIZE: f32 = 8.0;
const LEADING: f32 = 1.4;
const PAD_X: f32 = 9.0;
const PAD_Y: f32 = 5.0;
const HEAD_HEIGHT: f32 = 32.0;
const LABEL_WIDTH: f32 = 80.0;
/// Ruang di bawah isi untuk tanggal pembuatan dan nomor halaman.
const PAGE_FOOTER: f32 = 20.0;

/// Huruf untuk menggambar beserta bentuk hurufnya untuk mengukur lebar.
struct Type {
    font: Font,
    face: rustybuzz::Face<'static>,
}
impl Type {
    fn new(data: &'static [u8]) -> Result<Self> {
        let broken = || render_error(std::io::Error::other("huruf laporan rusak"));
        Ok(Self {
            font: Font::new(data.into(), 0).ok_or_else(broken)?,
            face: rustybuzz::Face::from_slice(data, 0).ok_or_else(broken)?,
        })
    }
    fn width(&self, text: &str, size: f32) -> f32 {
        let mut buffer = rustybuzz::UnicodeBuffer::new();
        buffer.push_str(text);
        buffer.guess_segment_properties();
        let units = rustybuzz::shape(&self.face, &[], buffer)
            .glyph_positions()
            .iter()
            .map(|p| p.x_advance)
            .sum::<i32>();
        units as f32 * size / self.face.units_per_em() as f32
    }
    /// Memecah teks per kata; kata yang lebih lebar dari kolom dipecah per huruf.
    fn wrap(&self, text: &str, size: f32, max: f32) -> Vec<String> {
        let mut lines = vec![];
        for paragraph in text.lines() {
            let mut line = String::new();
            for word in paragraph.split_whitespace() {
                let joined = if line.is_empty() {
                    word.to_string()
                } else {
                    format!("{line} {word}")
                };
                if self.width(&joined, size) <= max {
                    line = joined;
                    continue;
                }
                if !line.is_empty() {
                    lines.push(std::mem::take(&mut line));
                }
                for ch in word.chars() {
                    line.push(ch);
                    if line.chars().count() > 1 && self.width(&line, size) > max {
                        line.pop();
                        lines.push(std::mem::replace(&mut line, ch.to_string()));
                    }
                }
            }
            lines.push(line);
        }
        lines
    }
}
/// Huruf laporan tidak memuat tanda ain dan hamzah transliterasi.
fn printable(text: &str) -> String {
    text.chars()
        .map(|c| match c {
            'ʿ' => '‘',
            'ʾ' | 'ʼ' => '’',
            '\t' => ' ',
            c => c,
        })
        .filter(|c| !c.is_control() || *c == '\n')
        .collect()
}
enum Shape {
    Text {
        x: f32,
        baseline: f32,
        size: f32,
        bold: bool,
        color: u32,
        text: String,
    },
    Box {
        x: f32,
        y: f32,
        w: f32,
        h: f32,
        color: u32,
    },
}
/// Menyusun seluruh halaman lebih dulu agar jumlah halaman diketahui saat digambar.
struct Composer<'a> {
    table: &'a Table,
    regular: Type,
    bold: Type,
    width: f32,
    height: f32,
    margin: f32,
    y: f32,
    pages: Vec<Vec<Shape>>,
}
impl<'a> Composer<'a> {
    fn new(table: &'a Table) -> Result<Self> {
        let (width, height) = table.page();
        let margin = MARGIN * PT_PER_MM;
        Ok(Self {
            table,
            regular: Type::new(REGULAR)?,
            bold: Type::new(SEMIBOLD)?,
            width: width * PT_PER_MM,
            height: height * PT_PER_MM,
            margin,
            y: margin,
            pages: vec![vec![]],
        })
    }
    fn face(&self, bold: bool) -> &Type {
        if bold { &self.bold } else { &self.regular }
    }
    fn inner(&self) -> f32 {
        self.width - 2.0 * self.margin
    }
    fn fits(&self, height: f32) -> bool {
        self.y + height <= self.height - self.margin - PAGE_FOOTER
    }
    fn new_page(&mut self) {
        self.pages.push(vec![]);
        self.y = self.margin;
    }
    fn push(&mut self, shape: Shape) {
        if let Some(page) = self.pages.last_mut() {
            page.push(shape);
        }
    }
    fn text(&mut self, x: f32, top: f32, size: f32, bold: bool, color: u32, text: String) {
        // Garis dasar huruf agar teks berada di tengah tinggi barisnya.
        let baseline = top + size * (LEADING / 2.0 + 0.35);
        self.push(Shape::Text {
            x,
            baseline,
            size,
            bold,
            color,
            text,
        });
    }
    /// Teks bebas selebar halaman yang boleh berlanjut ke halaman berikutnya.
    fn paragraph(&mut self, text: &str, size: f32, bold: bool, color: u32) {
        let lines = self
            .face(bold)
            .wrap(&printable(text), size, self.inner());
        for line in lines {
            if !self.fits(size * LEADING) {
                self.new_page();
            }
            self.text(self.margin, self.y, size, bold, color, line);
            self.y += size * LEADING;
        }
    }
    fn heading(&mut self, report: &RecapReport) {
        let institution = report.institution.trim();
        if !institution.is_empty() {
            self.paragraph(institution, 11.0, true, MUTED);
        }
        self.paragraph(title(report.language), 20.0, true, INK);
        self.y += 6.0;
        for (label, value) in details(report) {
            self.text(self.margin, self.y, BODY_SIZE, false, MUTED, label.into());
            let max = self.inner() - LABEL_WIDTH;
            for line in self.bold.wrap(&printable(&value), BODY_SIZE, max) {
                let x = self.margin + LABEL_WIDTH;
                self.text(x, self.y, BODY_SIZE, true, INK, line);
                self.y += BODY_SIZE * LEADING;
            }
        }
        self.y += 12.0;
    }
    fn cell_x(&self, left: f32, width: f32, align: Align, text: f32) -> f32 {
        match align {
            Align::Left => left + PAD_X,
            Align::Center => left + (width - text) / 2.0,
        }
    }
    fn table_head(&mut self) {
        let table = self.table;
        let (top, mut left) = (self.y, self.margin);
        self.push(Shape::Box {
            x: left,
            y: top,
            w: self.inner(),
            h: HEAD_HEIGHT,
            color: HEAD,
        });
        for c in &table.columns {
            let width = c.width * PT_PER_MM;
            let title_height = 9.0 * LEADING;
            let block = if c.unit.is_empty() {
                title_height
            } else {
                title_height + SMALL_SIZE * LEADING
            };
            let y = top + (HEAD_HEIGHT - block) / 2.0;
            let x = self.cell_x(left, width, c.align, self.bold.width(c.title, 9.0));
            self.text(x, y, 9.0, true, INK, c.title.into());
            if !c.unit.is_empty() {
                let x = self.cell_x(left, width, c.align, self.regular.width(&c.unit, SMALL_SIZE));
                self.text(x, y + title_height, SMALL_SIZE, false, MUTED, c.unit.clone());
            }
            left += width;
        }
        self.y += HEAD_HEIGHT;
    }
    fn table_row(&mut self, cells: &[Cell]) {
        let table = self.table;
        let lines = cells
            .iter()
            .zip(&table.columns)
            .map(|(cell, c)| {
                let max = c.width * PT_PER_MM - 2.0 * PAD_X;
                match &cell.value {
                    Value::Text(t) => self.regular.wrap(&printable(t), BODY_SIZE, max),
                    // Angka tidak boleh terpecah menjadi dua baris.
                    Value::Number(_) | Value::Decimal(_) => vec![cell.text(table.language)],
                }
            })
            .collect::<Vec<_>>();
        let tallest = lines.iter().map(Vec::len).max().unwrap_or(1).max(1);
        let height = tallest as f32 * BODY_SIZE * LEADING + 2.0 * PAD_Y;
        if !self.fits(height) {
            self.new_page();
            self.table_head();
        }
        let mut left = self.margin;
        for ((cell, c), lines) in cells.iter().zip(&table.columns).zip(lines) {
            let width = c.width * PT_PER_MM;
            let color = cell.tone.color();
            for (i, line) in lines.into_iter().enumerate() {
                let x = self.cell_x(left, width, c.align, self.regular.width(&line, BODY_SIZE));
                let y = self.y + PAD_Y + i as f32 * BODY_SIZE * LEADING;
                self.text(x, y, BODY_SIZE, false, color, line);
            }
            left += width;
        }
        self.y += height;
        self.push(Shape::Box {
            x: self.margin,
            y: self.y - 0.6,
            w: self.inner(),
            h: 0.6,
            color: LINE,
        });
    }
    fn page_footers(&mut self, created: &str) {
        let language = self.table.language;
        let of = language.pick("dari", "daripada");
        let made = language.pick("Dibuat", "Dijana");
        let total = self.pages.len();
        let baseline = self.height - self.margin;
        for i in 0..total {
            let number = format!("Halaman {} {of} {total}", i + 1);
            let right = self.width - self.margin - self.regular.width(&number, SMALL_SIZE);
            for (x, text) in [(self.margin, format!("{made} {created}")), (right, number)] {
                self.pages[i].push(Shape::Text {
                    x,
                    baseline,
                    size: SMALL_SIZE,
                    bold: false,
                    color: MUTED,
                    text,
                });
            }
        }
    }
}
fn draw(surface: &mut Surface, shape: &Shape, regular: &Font, bold_font: &Font) {
    let fill = |color: u32| {
        let [_, r, g, b] = color.to_be_bytes();
        Some(Fill {
            paint: rgb::Color::new(r, g, b).into(),
            opacity: NormalizedF32::ONE,
            rule: Default::default(),
        })
    };
    match shape {
        Shape::Text {
            x,
            baseline,
            size,
            bold,
            color,
            text,
        } => {
            let font = if *bold { bold_font } else { regular };
            surface.set_fill(fill(*color));
            surface.draw_text(
                Point::from_xy(*x, *baseline),
                font.clone(),
                *size,
                text,
                false,
                TextDirection::Auto,
            );
        }
        Shape::Box { x, y, w, h, color } => {
            let mut path = PathBuilder::new();
            if let Some(rect) = Rect::from_xywh(*x, *y, *w, *h) {
                path.push_rect(rect);
            }
            if let Some(path) = path.finish() {
                surface.set_fill(fill(*color));
                surface.draw_path(&path);
            }
        }
    }
}
pub fn render(report: &RecapReport, table: &Table) -> Result<Vec<u8>> {
    let mut composer = Composer::new(table)?;
    composer.heading(report);
    composer.table_head();
    for cells in &table.rows {
        composer.table_row(cells);
    }
    composer.y += 10.0;
    composer.paragraph(&summary(&report.recap, report.language), BODY_SIZE, true, INK);
    let footer = report.footer.trim();
    if !footer.is_empty() {
        composer.y += 4.0;
        composer.paragraph(footer, BODY_SIZE, false, MUTED);
    }
    composer.page_footers(&report.created);

    let mut document = Document::new();
    document.set_metadata(
        Metadata::new()
            .title(format!("{} {}", title(report.language), report.group))
            .language(report.language.code().into()),
    );
    for shapes in &composer.pages {
        let settings = PageSettings::from_wh(composer.width, composer.height)
            .ok_or_else(|| invalid("path"))?;
        let mut page = document.start_page_with(settings);
        let mut surface = page.surface();
        for shape in shapes {
            draw(&mut surface, shape, &composer.regular.font, &composer.bold.font);
        }
        surface.finish();
        page.finish();
    }
    document
        .finish()
        .map_err(|e| render_error(std::io::Error::other(format!("{e:?}"))))
}
