use crate::{
    db,
    error::{CoreError, Result},
    ids, settings, time,
};
use roxmltree::{Document, Node};
use rusqlite::{Connection, params};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

const TEXT: &str = "bf4f57b968d03f4131c070b1e285da9be0e0a108a21c910e872801ca273312c8";
const META: &str = "8867c1d88191472adec9db694b3cd9f135b1a2ef580574d32cf888dcb22c5c7a";
pub const NOTICE: &str = include_str!("../../../src-tauri/resources/quran/LICENSE-TANZIL.txt");

fn corrupt() -> CoreError {
    CoreError::InvalidState("Berkas referensi Tanzil tidak sesuai. Pasang ulang aplikasi.".into())
}
fn attr<'a>(n: Node<'a, '_>, key: &str) -> Result<&'a str> {
    n.attribute(key).ok_or_else(corrupt)
}
fn number(n: Node<'_, '_>, key: &str) -> Result<i32> {
    attr(n, key)?.parse().map_err(|_| corrupt())
}
fn partitions(doc: &Document, tag: &str, size: usize) -> Result<BTreeMap<(i32, i32), i32>> {
    let mut starts = BTreeMap::new();
    for n in doc.descendants().filter(|n| n.has_tag_name(tag)) {
        let key = (number(n, "sura")?, number(n, "aya")?);
        if starts
            .last_key_value()
            .is_some_and(|(last, _)| *last >= key)
            || number(n, "index")? != starts.len() as i32 + 1
        {
            return Err(corrupt());
        }
        starts.insert(key, number(n, "index")?);
    }
    if starts.len() != size || starts.get(&(1, 1)) != Some(&1) {
        return Err(corrupt());
    }
    Ok(starts)
}
pub fn install(c: &mut Connection, text: &str, xml: &str) -> Result<()> {
    if settings::quran_ready(c)? {
        return crate::seed::ensure(c);
    }
    let checksum = |data: &str| {
        Sha256::digest(data)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>()
    };
    if checksum(text) != TEXT || checksum(xml) != META {
        return Err(corrupt());
    }
    let doc = Document::parse(xml).map_err(|_| corrupt())?;
    let surahs: Vec<_> = doc
        .descendants()
        .filter(|n| n.has_tag_name("sura"))
        .collect();
    let mut pages = partitions(&doc, "page", 604)?;
    let mut juzs = partitions(&doc, "juz", 30)?;
    if surahs.len() != 114 {
        return Err(corrupt());
    }
    let mut lines = text
        .lines()
        .filter(|l| !l.is_empty() && !l.starts_with('#'));
    let mut rows = Vec::new();
    let (mut juz, mut page) = (0, 0);
    for (i, &s) in surahs.iter().enumerate() {
        let sn = number(s, "index")?;
        if sn != i as i32 + 1 {
            return Err(corrupt());
        }
        for an in 1..=number(s, "ayas")? {
            let key = (sn, an);
            juz = juzs.remove(&key).unwrap_or(juz);
            page = pages.remove(&key).unwrap_or(page);
            let line = lines.next().ok_or_else(corrupt)?;
            let body = line
                .strip_prefix(&format!("{sn}|{an}|"))
                .filter(|s| !s.trim().is_empty())
                .ok_or_else(corrupt)?;
            rows.push((i, an, juz, page, body));
        }
    }
    if rows.len() != 6236 || lines.next().is_some() || !pages.is_empty() || !juzs.is_empty() {
        return Err(corrupt());
    }
    db::tx::write(c, |tx| {
        if settings::quran_ready(tx)? {
            return crate::seed::master(tx);
        }
        let dataset = ids::new();
        let edition = ids::new();
        let now = time::now_utc();
        tx.execute(
            "INSERT INTO quran_datasets(id,source_name,source_url,version,riwayah,license_metadata,text_checksum,metadata_checksum,validation_status,imported_at) VALUES(?,'Tanzil Project','https://tanzil.net/download/','1.1',?,?,?,?, 'imported',?)",
            params![dataset,"Hafs 'an 'Asim",NOTICE,TEXT,META,now])?;
        tx.execute(
            "INSERT INTO mushaf_editions(id,dataset_id,name,version,status,checksum,license_metadata,created_at) VALUES(?,?,'Tanzil Uthmani','1.1','imported',?,?,?)",
            params![edition,dataset,TEXT,NOTICE,now])?;
        let mut sids = Vec::new();
        for s in surahs {
            let sid = ids::new();
            tx.execute(
                "INSERT INTO surahs(id,dataset_id,number,name_arabic,name_latin,name_local,revelation,ayah_count) VALUES(?,?,?,?,?,?,?,?)",
                params![sid,dataset,number(s,"index")?,attr(s,"name")?,attr(s,"tname")?,attr(s,"ename")?,attr(s,"type")?.to_ascii_lowercase(),number(s,"ayas")?])?;
            sids.push(sid);
        }
        let mut ayah = tx.prepare(
            "INSERT INTO ayahs(id,dataset_id,surah_id,number,global_order,juz_number,page_number,text_uthmani) VALUES(?,?,?,?,?,?,?,?)")?;
        let mut word = tx.prepare(
            "INSERT INTO edition_words(id,edition_id,ayah_id,position,source_word_key,text_or_glyph,token_kind) VALUES(?,?,?,?,?,?,'word')")?;
        let mut bounds = BTreeMap::new();
        for (order, (i, an, juz, page, body)) in rows.into_iter().enumerate() {
            let id = ids::new();
            ayah.execute(params![
                id,
                dataset,
                sids[i],
                an,
                order as i32 + 1,
                juz,
                page,
                body
            ])?;
            for (k, w) in body.split_whitespace().enumerate() {
                let position = k as i32 + 1;
                word.execute(params![
                    ids::new(),
                    edition,
                    id,
                    position,
                    format!("{}:{an}:{position}", i + 1),
                    w
                ])?;
            }
            let bound = bounds
                .entry(juz)
                .or_insert_with(|| (id.clone(), String::new()));
            bound.1 = id;
        }
        for (j, (start, end)) in bounds {
            tx.execute(
                "INSERT INTO juz_ranges(id,dataset_id,juz_number,start_ayah_id,end_ayah_id) VALUES(?,?,?,?,?)",
                params![ids::new(),dataset,j,start,end])?;
        }
        tx.execute(
            "UPDATE mushaf_editions SET status='active' WHERE id=?",
            [edition],
        )?;
        tx.execute(
            "UPDATE quran_datasets SET validation_status='active' WHERE id=?",
            [dataset],
        )?;
        tx.execute_batch(super::REFERENCE_FIXUPS)?;
        crate::seed::master(tx)
    })
}
