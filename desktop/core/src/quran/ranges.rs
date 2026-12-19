use crate::error::{CoreError, Result, invalid};
use rusqlite::Connection;
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

pub type AyahKey = String;
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct AyahRange {
    pub start: AyahKey,
    pub end: AyahKey,
}
#[derive(Serialize)]
pub struct Pages {
    pub from: i32,
    pub to: i32,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RangeSummary {
    pub label: String,
    pub ayah_count: i32,
    pub page_count: String,
    pub pages: Pages,
    pub juz: Vec<i32>,
    pub union: Vec<AyahRange>,
}

pub fn global_order(c: &Connection, key: &str, field: &str) -> Result<i32> {
    let (s, a) = key.split_once(':').ok_or_else(|| invalid(field))?;
    let s: i32 = s.parse().map_err(|_| invalid(field))?;
    let a: i32 = a.parse().map_err(|_| invalid(field))?;
    if format!("{s}:{a}") != key {
        return Err(invalid(field));
    }
    c.query_row(
        "SELECT a.global_order
        FROM ayahs a
        JOIN surahs s ON s.id=a.surah_id
        JOIN quran_datasets d ON d.id=a.dataset_id
        WHERE d.validation_status='active' AND s.number=? AND a.number=?",
        [s, a],
        |r| r.get(0),
    )
    .map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => invalid(field),
        _ => e.into(),
    })
}
pub fn orders(c: &Connection, r: &AyahRange, path: &str) -> Result<(i32, i32)> {
    let a = global_order(c, &r.start, &format!("{path}.start"))?;
    let b = global_order(c, &r.end, &format!("{path}.end"))?;
    if b < a {
        return Err(invalid(&format!("{path}.end")));
    }
    Ok((a, b))
}
pub fn union(mut ranges: Vec<(i32, i32)>) -> Vec<(i32, i32)> {
    ranges.sort_unstable();
    let mut out: Vec<(i32, i32)> = Vec::new();
    for (a, b) in ranges {
        if let Some(last) = out.last_mut()
            && a <= last.1 + 1
        {
            last.1 = last.1.max(b)
        } else {
            out.push((a, b))
        }
    }
    out
}
fn page_count(counts: &BTreeMap<i32, (i32, i32)>) -> String {
    let total: Decimal = counts
        .values()
        .map(|&(selected, all)| Decimal::from(selected) / Decimal::from(all))
        .sum();
    format!(
        "{:.2}",
        total.round_dp_with_strategy(2, RoundingStrategy::MidpointAwayFromZero)
    )
}
pub fn summary(c: &Connection, ranges: &[AyahRange]) -> Result<RangeSummary> {
    super::ready(c)?;
    if ranges.is_empty() {
        return Err(invalid("ranges"));
    }
    let spans = union(
        ranges
            .iter()
            .enumerate()
            .map(|(i, r)| orders(c, r, &format!("ranges.{i}")))
            .collect::<Result<_>>()?,
    );
    let mut query = c.prepare(
        "SELECT a.global_order,s.number,a.number,s.name_latin,a.page_number,a.juz_number
        FROM ayahs a
        JOIN surahs s ON s.id=a.surah_id
        JOIN quran_datasets d ON d.id=a.dataset_id
        WHERE d.validation_status='active'
        ORDER BY a.global_order",
    )?;
    let mut rows = query.query([])?;
    let mut counts = BTreeMap::new();
    let mut juz = BTreeSet::new();
    let mut labels = Vec::new();
    let mut merged = Vec::new();
    let mut start = String::new();
    let mut label = String::new();
    let mut first_surah = 0;
    let mut pages = Pages { from: 0, to: 0 };
    let mut ayah_count = 0;
    while let Some(row) = rows.next()? {
        let order: i32 = row.get(0)?;
        let page: i32 = row.get(4)?;
        let count = counts.entry(page).or_insert((0, 0));
        count.1 += 1;
        let Some(&(a, b)) = spans.get(merged.len()) else {
            continue;
        };
        if order < a {
            continue;
        }
        if pages.from == 0 {
            pages.from = page
        }
        pages.to = page;
        count.0 += 1;
        ayah_count += 1;
        juz.insert(row.get::<_, i32>(5)?);
        if order == a || order == b {
            let sn: i32 = row.get(1)?;
            let an: i32 = row.get(2)?;
            let name: String = row.get(3)?;
            if order == a {
                start = format!("{sn}:{an}");
                first_surah = sn;
                label = format!("{name} {an}")
            }
            if order == b {
                if a != b {
                    if first_surah == sn {
                        label.push_str(&format!("–{an}"))
                    } else {
                        label.push_str(&format!(" – {name} {an}"))
                    }
                }
                labels.push(std::mem::take(&mut label));
                merged.push(AyahRange {
                    start: std::mem::take(&mut start),
                    end: format!("{sn}:{an}"),
                });
            }
        }
    }
    if merged.len() != spans.len() {
        return Err(CoreError::QuranNotReady);
    }
    Ok(RangeSummary {
        label: labels.join(", "),
        ayah_count,
        page_count: page_count(&counts),
        pages,
        juz: juz.into_iter().collect(),
        union: merged,
    })
}
