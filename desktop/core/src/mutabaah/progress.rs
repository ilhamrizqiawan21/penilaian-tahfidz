use super::*;
use crate::{assessments, quran};
#[derive(Default)]
pub(super) struct Stats {
    pub ayahs: i64,
    pub pages: Decimal,
    pub review: Decimal,
    pub days: HashSet<NaiveDate>,
    pub repeat: usize,
}
impl Stats {
    pub fn sum<'a>(logs: impl Iterator<Item = &'a Log>) -> Self {
        let mut out = Self::default();
        for l in logs {
            out.days.insert(l.date);
            if l.repeat() {
                out.repeat += 1
            }
            match l.kind.as_str() {
                "ziyadah" => {
                    out.ayahs += i64::from(l.summary.ayah_count);
                    out.pages += l.pages
                }
                "murajaah" => out.review += l.pages,
                _ => {}
            }
        }
        out
    }
}
pub(super) fn memorized(logs: &[Log]) -> Vec<(i32, i32)> {
    ranges::union(
        logs.iter()
            .filter(|l| l.kind == "ziyadah" && !l.repeat())
            .map(|l| l.span)
            .collect(),
    )
}
#[derive(Serialize)]
pub struct JuzStatus {
    pub juz: i32,
    pub percent: i32,
    pub status: &'static str,
}
fn strict_bounds(c: &Connection) -> Result<Vec<(i32, i32)>> {
    Ok(quran::juz(c)?
        .into_iter()
        .map(|j| (j.number, j.ayah_count))
        .collect())
}
/// Nomor juz dan jumlah ayatnya, berurutan. Kosong bila Al-Qur'an belum siap.
pub(super) fn juz_bounds(c: &Connection) -> Result<Vec<(i32, i32)>> {
    if !settings::quran_ready(c)? {
        return Ok(vec![]);
    }
    strict_bounds(c)
}
pub(super) fn map_spans(bounds: &[(i32, i32)], spans: &[(i32, i32)]) -> Vec<JuzStatus> {
    let mut start = 1;
    let mut out = Vec::with_capacity(bounds.len());
    for &(juz, ayahs) in bounds {
        let end = start + ayahs - 1;
        let count: i32 = spans
            .iter()
            .map(|&(a, b)| (end.min(b) - start.max(a) + 1).max(0))
            .sum();
        let status = if count == 0 {
            "none"
        } else if count == ayahs {
            "memorized"
        } else {
            "partial"
        };
        out.push(JuzStatus {
            juz,
            percent: 100 * count / ayahs,
            status,
        });
        start = end + 1;
    }
    out
}
pub(super) fn map(c: &Connection, logs: &[Log]) -> Result<Vec<JuzStatus>> {
    Ok(map_spans(&strict_bounds(c)?, &memorized(logs)))
}
/// Peta 30 juz untuk banyak santri sekaligus dengan satu query; setiap ID yang diminta
/// mendapat entri. Aturannya sama dengan `progress`: ziyadah sah sampai hari ini, tanpa
/// setoran yang dibatalkan atau berlabel perlu diulang.
pub fn juz_maps(c: &Connection, student_ids: &[String]) -> Result<HashMap<String, Vec<JuzStatus>>> {
    let bounds = juz_bounds(c)?;
    let mut spans = HashMap::<String, Vec<(i32, i32)>>::new();
    if !bounds.is_empty() && !student_ids.is_empty() {
        let today = time::today_local(&settings::get(c)?.timezone)?;
        let mut stmt = c.prepare(
            "SELECT l.student_id,a.global_order,b.global_order
            FROM recitation_logs l JOIN ayahs a ON a.id=l.start_ayah_id JOIN ayahs b ON b.id=l.end_ayah_id
            WHERE l.kind='ziyadah' AND l.voided_at IS NULL AND l.needs_repeat_snapshot=0 AND l.logged_on<=?1
            AND l.student_id IN (SELECT value FROM json_each(?2))",
        )?;
        let rows = stmt.query_map(
            params![today.to_string(), serde_json::to_string(student_ids)?],
            |r| Ok((r.get::<_, String>(0)?, (r.get(1)?, r.get(2)?))),
        )?;
        for row in rows {
            let (student, span) = row?;
            spans.entry(student).or_default().push(span);
        }
    }
    Ok(student_ids
        .iter()
        .map(|id| {
            let union = ranges::union(spans.remove(id).unwrap_or_default());
            (id.clone(), map_spans(&bounds, &union))
        })
        .collect())
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeekStats {
    pub week_start: String,
    pub ziyadah_ayahs: i64,
    pub murajaah_pages: String,
    pub active_days: usize,
    pub off_days: usize,
}
fn weekly(cal: &Calendar, logs: &[Log], day: NaiveDate, weeks: u16) -> Vec<WeekStats> {
    let current = cal.week(day);
    (0..weeks)
        .rev()
        .map(|i| {
            let start = current - Days::new(7 * u64::from(i));
            let end = day.min(start + Days::new(6));
            let sum = Stats::sum(logs.iter().filter(|l| (start..=end).contains(&l.date)));
            let off_days = start
                .iter_days()
                .take_while(|d| *d <= end)
                .filter(|d| cal.off(*d))
                .count();
            WeekStats {
                week_start: start.to_string(),
                ziyadah_ayahs: sum.ayahs,
                murajaah_pages: decimal::canonical(sum.review),
                active_days: sum.days.iter().filter(|d| !cal.off(**d)).count(),
                off_days,
            }
        })
        .collect()
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Assessments {
    pub latest: Vec<assessments::Item>,
    pub passed_count: usize,
    pub total: usize,
}
pub(crate) fn finals(
    c: &Connection,
    s: Option<&str>,
    from: Option<&str>,
    to: Option<&str>,
) -> Result<Vec<assessments::Item>> {
    let mut cursor = None;
    let mut out = vec![];
    loop {
        let page = assessments::list(
            c,
            assessments::Filter {
                student_id: s.map(str::to_owned),
                from: from.map(str::to_owned),
                to: to.map(str::to_owned),
                status: Some("final".into()),
                cursor,
                limit: Some(200),
                ..Default::default()
            },
        )?;
        out.extend(
            page.items
                .into_iter()
                .filter(|i| !i.voided && i.current_final_id.as_ref() == Some(&i.assessment_id)),
        );
        cursor = page.next_cursor;
        if cursor.is_none() {
            return Ok(out);
        }
    }
}
#[derive(Serialize)]
pub struct Mistake {
    pub ayah: String,
    pub label: String,
    pub events: i64,
    pub sessions: i64,
}
fn mistakes(c: &Connection, s: &str) -> Result<Vec<Mistake>> {
    Ok(c.prepare("SELECT u.number||':'||a.number,u.name_local||' '||a.number,count(*),count(DISTINCT n.assessment_id)
FROM assessment_records r JOIN annotations n ON n.assessment_id=r.current_final_id
JOIN ayahs a ON a.id=n.ayah_id JOIN surahs u ON u.id=a.surah_id
WHERE r.student_id=? AND r.voided_at IS NULL AND n.kind='penalty' AND n.retracted_at IS NULL
GROUP BY a.id HAVING count(*)>1 ORDER BY 4 DESC,3 DESC,a.global_order")?.query_map([s],|r|Ok(Mistake{ayah:r.get(0)?,label:r.get(1)?,events:r.get(2)?,sessions:r.get(3)?}))?.collect::<rusqlite::Result<_>>()?)
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub student: students::Student,
    pub unique_ayahs: i32,
    pub unique_pages: String,
    pub juz_map: Vec<JuzStatus>,
    pub weekly: Vec<WeekStats>,
    pub streak: usize,
    pub last_ziyadah: Option<Log>,
    pub last_murajaah: Option<Log>,
    pub targets: Vec<TargetProgress>,
    pub assessments: Assessments,
    pub repeated_mistakes: Vec<Mistake>,
}
fn unique(c: &Connection, logs: &[Log]) -> Result<(i32, String)> {
    let mut keys = HashMap::new();
    for l in logs {
        keys.insert(l.span.0, &l.range.start);
        keys.insert(l.span.1, &l.range.end);
    }
    let ranges = memorized(logs)
        .into_iter()
        .map(|(start, end)| {
            Ok(AyahRange {
                start: keys
                    .get(&start)
                    .ok_or(CoreError::QuranNotReady)?
                    .to_string(),
                end: keys.get(&end).ok_or(CoreError::QuranNotReady)?.to_string(),
            })
        })
        .collect::<Result<Vec<_>>>()?;
    if ranges.is_empty() {
        return Ok((0, "0.00".into()));
    }
    let sum = ranges::summary(c, &ranges)?;
    Ok((sum.ayah_count, sum.page_count))
}
pub fn progress(c: &Connection, s: &str, weeks: Option<u16>) -> Result<Progress> {
    let weeks = weeks.unwrap_or(12);
    if !(1..=520).contains(&weeks) {
        return Err(invalid("weeks"));
    }
    let student = students::student(c, s)?;
    let settings = settings::get(c)?;
    let day = time::today_local(&settings.timezone)?;
    let cal = Calendar::load(c, &settings.week_starts_on)?;
    let logs = history(c, Some(s), day)?;
    let (unique_ayahs, unique_pages) = unique(c, &logs)?;
    let juz_map = map(c, &logs)?;
    let weekly = weekly(&cal, &logs, day, weeks);
    let streak = cal.streak(&logs, day);
    let targets = targets::achieved(
        &cal,
        day,
        &logs,
        targets::load(c, Some(s), day, day)?
            .remove(s)
            .unwrap_or_default(),
    )?;
    let mut latest = finals(c, Some(s), None, None)?;
    let total = latest.len();
    let passed_count = latest.iter().filter(|i| i.passed == Some(true)).count();
    latest.truncate(5);
    let mut last_ziyadah = None;
    let mut last_murajaah = None;
    for l in logs {
        match l.kind.as_str() {
            "ziyadah" if last_ziyadah.is_none() => last_ziyadah = Some(l),
            "murajaah" if last_murajaah.is_none() => last_murajaah = Some(l),
            _ => {}
        }
    }
    Ok(Progress {
        student,
        unique_ayahs,
        unique_pages,
        juz_map,
        weekly,
        streak,
        last_ziyadah,
        last_murajaah,
        targets,
        assessments: Assessments {
            latest,
            passed_count,
            total,
        },
        repeated_mistakes: mistakes(c, s)?,
    })
}
