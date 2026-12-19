mod import;
pub mod ranges;
use crate::{
    error::{CoreError, Result, invalid},
    settings,
};
pub use import::{NOTICE, install};

/// Perapian idempoten data referensi (nama surah Indonesia, basmalah pembuka sebagai hiasan).
pub const REFERENCE_FIXUPS: &str = include_str!("reference_fixups.sql");
use rusqlite::Connection;
use serde::Serialize;

fn ready(c: &Connection) -> Result<()> {
    if !settings::quran_ready(c)? {
        return Err(CoreError::QuranNotReady);
    }
    Ok(())
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SurahInfo {
    pub number: i32,
    pub name_arabic: String,
    pub name_latin: String,
    pub name_local: String,
    pub ayah_count: i32,
    pub revelation: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JuzInfo {
    pub number: i32,
    pub start: String,
    pub end: String,
    pub ayah_count: i32,
}
#[derive(Serialize)]
pub struct Word {
    pub id: String,
    pub position: i32,
    pub text: String,
    /// `word` untuk kata ayat; `decoration` untuk basmalah pembuka yang tidak dinilai.
    pub kind: String,
}
#[derive(Serialize)]
pub struct Ayah {
    pub key: String,
    pub surah: i32,
    pub number: i32,
    pub juz: i32,
    pub page: i32,
    pub text: String,
    pub words: Vec<Word>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub page: i32,
    pub ayahs: Vec<Ayah>,
    pub surahs_starting: Vec<i32>,
}

pub fn surahs(c: &Connection) -> Result<Vec<SurahInfo>> {
    ready(c)?;
    let mut q = c.prepare(
        "SELECT number,name_arabic,name_latin,name_local,ayah_count,revelation
        FROM surahs s
        JOIN quran_datasets d ON d.id=s.dataset_id
        WHERE d.validation_status='active'
        ORDER BY number",
    )?;
    Ok(q.query_map([], |r| {
        Ok(SurahInfo {
            number: r.get(0)?,
            name_arabic: r.get(1)?,
            name_latin: r.get(2)?,
            name_local: r.get(3)?,
            ayah_count: r.get(4)?,
            revelation: r.get(5)?,
        })
    })?
    .collect::<rusqlite::Result<_>>()?)
}
pub fn juz(c: &Connection) -> Result<Vec<JuzInfo>> {
    ready(c)?;
    let mut q = c.prepare(
        "SELECT j.juz_number,s.number||':'||a.number,t.number||':'||b.number,b.global_order-a.global_order+1
        FROM juz_ranges j
        JOIN quran_datasets d ON d.id=j.dataset_id
        JOIN ayahs a ON a.id=j.start_ayah_id
        JOIN ayahs b ON b.id=j.end_ayah_id
        JOIN surahs s ON s.id=a.surah_id
        JOIN surahs t ON t.id=b.surah_id
        WHERE d.validation_status='active'
        ORDER BY j.juz_number")?;
    Ok(q.query_map([], |r| {
        Ok(JuzInfo {
            number: r.get(0)?,
            start: r.get(1)?,
            end: r.get(2)?,
            ayah_count: r.get(3)?,
        })
    })?
    .collect::<rusqlite::Result<_>>()?)
}
fn read(c: &Connection, start: i32, end: i32) -> Result<Vec<Ayah>> {
    let mut q = c.prepare(
        "SELECT s.number,a.number,a.juz_number,a.page_number,a.text_uthmani,w.id,w.position,w.text_or_glyph,w.token_kind
        FROM quran_datasets d
        JOIN ayahs a ON a.dataset_id=d.id
        JOIN surahs s ON s.id=a.surah_id
        JOIN mushaf_editions e ON e.dataset_id=d.id
        JOIN edition_words w ON w.edition_id=e.id AND w.ayah_id=a.id
        WHERE d.validation_status='active' AND e.status='active' AND a.global_order BETWEEN ? AND ?
        ORDER BY a.global_order,w.position")?;
    let mut rows = q.query([start, end])?;
    let mut out: Vec<Ayah> = Vec::new();
    while let Some(r) = rows.next()? {
        let surah = r.get(0)?;
        let number = r.get(1)?;
        if out
            .last()
            .is_none_or(|a| (a.surah, a.number) != (surah, number))
        {
            out.push(Ayah {
                key: format!("{surah}:{number}"),
                surah,
                number,
                juz: r.get(2)?,
                page: r.get(3)?,
                text: r.get(4)?,
                words: vec![],
            });
        }
        out.last_mut()
            .ok_or(CoreError::QuranNotReady)?
            .words
            .push(Word {
                id: r.get(5)?,
                position: r.get(6)?,
                text: r.get(7)?,
                kind: r.get(8)?,
            });
    }
    if out.len() as i32 != end - start + 1 {
        return Err(CoreError::QuranNotReady);
    }
    Ok(out)
}
pub fn ayahs(c: &Connection, range: &ranges::AyahRange) -> Result<Vec<Ayah>> {
    ready(c)?;
    let (start, end) = ranges::orders(c, range, "range")?;
    if end - start >= 300 {
        return Err(invalid("range"));
    }
    read(c, start, end)
}
pub fn page(c: &Connection, page: i32) -> Result<Page> {
    ready(c)?;
    if !(1..=604).contains(&page) {
        return Err(invalid("page"));
    }
    let (start, end) = c.query_row(
        "SELECT min(global_order),max(global_order)
        FROM ayahs a
        JOIN quran_datasets d ON d.id=a.dataset_id
        WHERE d.validation_status='active' AND a.page_number=?",
        [page],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    let ayahs = read(c, start, end)?;
    let surahs_starting = ayahs
        .iter()
        .filter(|a| a.number == 1)
        .map(|a| a.surah)
        .collect();
    Ok(Page {
        page,
        ayahs,
        surahs_starting,
    })
}
