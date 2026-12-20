//! Susunan tabel rekap yang dipakai bersama oleh Excel dan PDF.
use super::*;

pub fn title(language: Language) -> &'static str {
    language.pick("Rekap Hafalan", "Ringkasan Hafazan")
}
/// A4 tegak dalam milimeter.
const A4: (f32, f32) = (210.0, 297.0);
pub const MARGIN: f32 = 15.0;

/// Warna 0xRRGGBB.
pub const INK: u32 = 0x1B_25_1E;
pub const MUTED: u32 = 0x5A_63_5C;
pub const HEAD: u32 = 0xE6_F4_EA;
pub const LINE: u32 = 0xC9_D3_CB;
const GREEN: u32 = 0x0B_7A_3B;
const ORANGE: u32 = 0xA8_46_00;

#[derive(Clone, Copy, PartialEq)]
pub enum Align {
    Left,
    Center,
}
#[derive(Clone, Copy, PartialEq)]
pub enum Tone {
    Plain,
    Good,
    Attention,
    Muted,
}
impl Tone {
    pub fn color(self) -> u32 {
        match self {
            Tone::Plain => INK,
            Tone::Good => GREEN,
            Tone::Attention => ORANGE,
            Tone::Muted => MUTED,
        }
    }
}
pub enum Value {
    Text(String),
    Number(i64),
    /// Desimal kanonik dengan titik, mis. "1.5".
    Decimal(String),
}
pub struct Cell {
    pub value: Value,
    pub tone: Tone,
}
pub struct Column {
    pub title: &'static str,
    pub unit: String,
    /// Lebar dalam milimeter, sudah dibagi rata ke lebar kertas.
    pub width: f32,
    pub align: Align,
}
pub struct Table {
    pub columns: Vec<Column>,
    pub rows: Vec<Vec<Cell>>,
    pub landscape: bool,
    pub language: Language,
}
impl Table {
    /// Lebar dan tinggi halaman A4 dalam milimeter.
    pub fn page(&self) -> (f32, f32) {
        if self.landscape { (A4.1, A4.0) } else { A4 }
    }
}
impl Cell {
    fn new(value: Value, tone: Tone) -> Self {
        Self { value, tone }
    }
    fn number(n: i64) -> Self {
        Self::new(Value::Number(n), Tone::Plain)
    }
    pub fn text(&self, language: Language) -> String {
        match &self.value {
            Value::Text(t) => t.clone(),
            Value::Number(n) => n.to_string(),
            Value::Decimal(d) => angka(d, language),
        }
    }
}
fn count(n: usize) -> i64 {
    i64::try_from(n).unwrap_or(i64::MAX)
}
fn target(row: &mutabaah::RecapRow) -> Option<i64> {
    row.target_ayahs
        .filter(|t| *t > 0)
        .map(|t| i64::try_from(t).unwrap_or(i64::MAX))
}
fn status(row: &mutabaah::RecapRow, language: Language) -> Cell {
    let (text, tone) = match target(row) {
        None => (language.pick("Tanpa target", "Tanpa sasaran").into(), Tone::Muted),
        Some(t) if row.ziyadah_ayahs >= t => ("Tercapai".into(), Tone::Good),
        Some(t) => (
            format!("Kurang {} ayat", t - row.ziyadah_ayahs),
            Tone::Attention,
        ),
    };
    Cell::new(Value::Text(text), tone)
}
/// Kolom target hanya hadir bila ada santri bertarget. Kertas menjadi mendatar
/// ketika lebar wajar seluruh kolom tidak lagi muat di A4 tegak.
pub fn table(recap: &Recap, language: Language) -> Table {
    let targeted = recap.rows.iter().any(|r| target(r).is_some());
    let column = |title, unit: &str, width, align| Column {
        title,
        unit: unit.into(),
        width,
        align,
    };
    let mut columns = vec![
        column("No", "", 14.0, Align::Center),
        column(language.pick("Santri", "Pelajar"), "", 55.0, Align::Left),
        column("Ziyadah", "ayat", 24.0, Align::Center),
    ];
    if targeted {
        columns.push(column(language.pick("Target", "Sasaran"), "ayat", 24.0, Align::Center));
    }
    let days = format!("{} {} hari", language.pick("dari", "daripada"), recap.working_days);
    columns.extend([
        column("Murajaah", language.pick("≈ halaman", "≈ muka surat"), 26.0, Align::Center),
        column(language.pick("Hari setor", "Hari hantar"), &days, 26.0, Align::Center),
        column("Perlu diulang", language.pick("setoran", "bacaan"), 28.0, Align::Center),
    ]);
    if targeted {
        columns.push(column(language.pick("Status target", "Status sasaran"), "", 38.0, Align::Left));
    }
    let natural = columns.iter().map(|c| c.width).sum::<f32>();
    let landscape = natural > A4.0 - 2.0 * MARGIN;
    let usable = if landscape { A4.1 } else { A4.0 } - 2.0 * MARGIN;
    let columns = columns
        .into_iter()
        .map(|c| Column {
            width: c.width * usable / natural,
            ..c
        })
        .collect();
    let rows = recap
        .rows
        .iter()
        .enumerate()
        .map(|(i, r)| {
            let mut cells = vec![
                Cell::number(count(i + 1)),
                Cell::new(Value::Text(r.name.clone()), Tone::Plain),
                Cell::number(r.ziyadah_ayahs),
            ];
            if targeted {
                cells.push(match target(r) {
                    Some(t) => Cell::number(t),
                    None => Cell::new(Value::Text("–".into()), Tone::Muted),
                });
            }
            let repeat = if r.needs_repeat > 0 {
                Tone::Attention
            } else {
                Tone::Plain
            };
            cells.extend([
                Cell::new(Value::Decimal(r.murajaah_pages.clone()), Tone::Plain),
                Cell::number(count(r.days_logged)),
                Cell::new(Value::Number(count(r.needs_repeat)), repeat),
            ]);
            if targeted {
                cells.push(status(r, language));
            }
            cells
        })
        .collect();
    Table {
        columns,
        rows,
        landscape,
        language,
    }
}
/// Baris keterangan di bawah judul; isian pengaturan yang kosong dilewati.
pub fn details(report: &RecapReport) -> Vec<(&'static str, String)> {
    [
        ("Halaqah", report.group.clone()),
        ("Guru", report.teacher.trim().to_string()),
        (report.language.pick("Periode", "Tempoh"), report.period.clone()),
        ("Hari halaqah", format!("{} hari", report.recap.working_days)),
    ]
    .into_iter()
    .filter(|(_, value)| !value.is_empty())
    .collect()
}
pub fn summary(recap: &Recap, language: Language) -> String {
    let targets = recap
        .rows
        .iter()
        .filter_map(|r| target(r).map(|t| r.ziyadah_ayahs >= t))
        .collect::<Vec<_>>();
    if targets.is_empty() {
        let text = language.pick(
            "santri. Belum ada target ziyadah pada periode ini.",
            "pelajar. Belum ada sasaran ziyadah dalam tempoh ini.",
        );
        return format!("{} {text}", recap.rows.len());
    }
    let (total, met, targeted) = (recap.rows.len(), targets.iter().filter(|met| **met).count(), targets.len());
    match language {
        Language::Id => {
            format!("{total} santri. {met} dari {targeted} santri bertarget sudah mencapai target ziyadah.")
        }
        Language::Ms => {
            format!("{total} pelajar. {met} daripada {targeted} pelajar bersasaran sudah mencapai sasaran ziyadah.")
        }
    }
}
