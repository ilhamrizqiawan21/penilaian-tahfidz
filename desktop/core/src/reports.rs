use crate::{
    assessments::Item,
    error::{Result, invalid},
    mutabaah, students,
};
use rusqlite::{Connection, OptionalExtension, params};
use rust_decimal::{Decimal, RoundingStrategy};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
mod csv;
mod file;
mod recap;
pub use csv::{csv_rows, export};
pub use file::Export;
pub use recap::{RecapReport, export_recap, recap_report};

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportFilter {
    pub from: Option<String>,
    pub to: Option<String>,
    pub student_id: Option<String>,
    pub program_id: Option<String>,
    pub activity_type_id: Option<String>,
    pub rubric_id: Option<String>,
}
#[derive(Serialize)]
pub struct Summary {
    pub sessions: usize,
    pub passed: usize,
    pub students: usize,
    pub murajaah: usize,
}
#[derive(Serialize)]
pub struct Overview {
    pub summary: Summary,
    pub rows: Vec<Item>,
}
struct Snapshot {
    counts: bool,
    program: Option<String>,
    version: Option<i64>,
    rubric: String,
    rubric_version: i64,
}
fn keys(items: &[Item]) -> Result<String> {
    Ok(serde_json::to_string(
        &items.iter().map(|i| &i.assessment_id).collect::<Vec<_>>(),
    )?)
}
fn select(c: &Connection, f: &ReportFilter) -> Result<Vec<(Item, Snapshot)>> {
    let items = mutabaah::finals(
        c,
        f.student_id.as_deref(),
        f.from.as_deref(),
        f.to.as_deref(),
    )?;
    let mut stmt=c.prepare("SELECT a.id,a.counts_toward_progress_snapshot,p.name_snapshot,p.version,v.name_snapshot,v.version
 FROM assessments a JOIN rubric_versions v ON v.id=a.rubric_version_id
 LEFT JOIN enrollments e ON e.id=a.enrollment_id LEFT JOIN program_versions p ON p.id=e.program_version_id
 WHERE a.id IN (SELECT value FROM json_each(?1))
 AND (?2 IS NULL OR e.program_id=?2) AND (?3 IS NULL OR a.activity_type_id=?3) AND (?4 IS NULL OR v.rubric_id=?4)")?;
    let mut snapshots = stmt
        .query_map(
            params![keys(&items)?, f.program_id, f.activity_type_id, f.rubric_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    Snapshot {
                        counts: r.get(1)?,
                        program: r.get(2)?,
                        version: r.get(3)?,
                        rubric: r.get(4)?,
                        rubric_version: r.get(5)?,
                    },
                ))
            },
        )?
        .collect::<rusqlite::Result<HashMap<_, _>>>()?;
    Ok(items
        .into_iter()
        .filter_map(|i| snapshots.remove(&i.assessment_id).map(|s| (i, s)))
        .collect())
}
pub fn overview(c: &Connection, f: &ReportFilter) -> Result<Overview> {
    let data = select(c, f)?;
    let summary = Summary {
        sessions: data.len(),
        passed: data.iter().filter(|(i, _)| i.passed == Some(true)).count(),
        students: data
            .iter()
            .map(|(i, _)| &i.student.id)
            .collect::<HashSet<_>>()
            .len(),
        murajaah: data.iter().filter(|(_, s)| !s.counts).count(),
    };
    Ok(Overview {
        summary,
        rows: data.into_iter().map(|(i, _)| i).collect(),
    })
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Position {
    pub surah: String,
    pub surah_number: i32,
    pub ayah_number: i32,
}
fn position(r: &rusqlite::Row) -> rusqlite::Result<Position> {
    Ok(Position {
        surah: r.get(0)?,
        surah_number: r.get(1)?,
        ayah_number: r.get(2)?,
    })
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Mistake {
    #[serde(flatten)]
    pub position: Position,
    pub rule_name: String,
    pub event_count: i64,
    pub session_count: i64,
}
fn mistakes(c: &Connection, ids: &str) -> Result<Vec<Mistake>> {
    Ok(c.prepare("SELECT s.name_local,s.number,a.number,m.name,count(*),count(DISTINCT n.assessment_id)
 FROM annotations n JOIN ayahs a ON a.id=n.ayah_id JOIN surahs s ON s.id=a.surah_id
 JOIN mistake_rules m ON m.id=n.mistake_rule_id
 WHERE n.assessment_id IN (SELECT value FROM json_each(?1)) AND n.kind='penalty' AND n.retracted_at IS NULL
 GROUP BY a.id,m.id ORDER BY 6 DESC,5 DESC,a.global_order,m.id LIMIT 20")?
 .query_map([ids],|r|Ok(Mistake{position:position(r)?,rule_name:r.get(3)?,event_count:r.get(4)?,session_count:r.get(5)?}))?.collect::<rusqlite::Result<_>>()?)
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    pub id: String,
    pub program_name: String,
    pub version: i64,
    pub version_name: String,
    pub active: bool,
    pub unique_ayahs: i32,
    pub target_ayahs: i32,
    pub percent: String,
    pub sessions: i64,
}
fn progress(c: &Connection, id: &str, program: Option<&str>, ids: &str) -> Result<Vec<Progress>> {
    let mut stmt=c.prepare("WITH selected AS (
 SELECT * FROM assessments WHERE id IN (SELECT value FROM json_each(?3))
 ), targets AS (
 SELECT g.program_version_id,y.id FROM program_ranges g
 JOIN ayahs b ON b.id=g.start_ayah_id JOIN ayahs z ON z.id=g.end_ayah_id
 JOIN ayahs y ON y.dataset_id=b.dataset_id AND y.global_order BETWEEN b.global_order AND z.global_order
 ), earned AS (
 SELECT DISTINCT a.enrollment_id,y.id FROM selected a JOIN assessment_ranges g ON g.assessment_id=a.id
 JOIN ayahs b ON b.id=g.start_ayah_id JOIN ayahs z ON z.id=g.end_ayah_id
 JOIN ayahs y ON y.dataset_id=b.dataset_id AND y.global_order BETWEEN b.global_order AND z.global_order
 WHERE g.kind='actual' AND a.passed=1 AND a.counts_toward_progress_snapshot=1
 )
 SELECT e.id,p.name,v.version,v.name_snapshot,e.ended_at IS NULL,count(DISTINCT h.id),count(DISTINCT t.id),
 (SELECT count(*) FROM selected WHERE enrollment_id=e.id)
 FROM enrollments e JOIN programs p ON p.id=e.program_id JOIN program_versions v ON v.id=e.program_version_id
 LEFT JOIN targets t ON t.program_version_id=v.id LEFT JOIN earned h ON h.enrollment_id=e.id AND h.id=t.id
 WHERE e.student_id=?1 AND (?2 IS NULL OR e.program_id=?2)
 GROUP BY e.id ORDER BY e.started_at DESC,e.id DESC")?;
    Ok(stmt
        .query_map(params![id, program, ids], |r| {
            let unique_ayahs: i32 = r.get(5)?;
            let target_ayahs: i32 = r.get(6)?;
            let ratio = Decimal::from(unique_ayahs * 100) / Decimal::from(target_ayahs.max(1));
            let percent = format!(
                "{:.1}",
                ratio.round_dp_with_strategy(1, RoundingStrategy::MidpointAwayFromZero)
            );
            Ok(Progress {
                id: r.get(0)?,
                program_name: r.get(1)?,
                version: r.get(2)?,
                version_name: r.get(3)?,
                active: r.get(4)?,
                unique_ayahs,
                target_ayahs,
                percent,
                sessions: r.get(7)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StudentSummary {
    pub sessions: usize,
    pub murajaah: usize,
    pub last_ayah: Option<Position>,
}
#[derive(Serialize)]
pub struct Profile {
    pub student: students::Student,
    pub summary: StudentSummary,
    pub history: Vec<Item>,
    pub mistakes: Vec<Mistake>,
    pub progress: Vec<Progress>,
}
pub fn student(c: &Connection, f: &ReportFilter) -> Result<Profile> {
    let id = f
        .student_id
        .as_deref()
        .ok_or_else(|| invalid("studentId"))?;
    let student = students::student(c, id)?;
    let Overview { summary, rows } = overview(c, f)?;
    let ids = keys(&rows)?;
    let last_ayah=c.query_row("SELECT s.name_local,s.number,y.number FROM assessments a JOIN ayahs y ON y.id=a.last_ayah_id JOIN surahs s ON s.id=y.surah_id WHERE a.id=?1",[rows.first().map(|i|&i.assessment_id)],position).optional()?;
    Ok(Profile {
        student,
        summary: StudentSummary {
            sessions: summary.sessions,
            murajaah: summary.murajaah,
            last_ayah,
        },
        history: rows,
        mistakes: mistakes(c, &ids)?,
        progress: progress(c, id, f.program_id.as_deref(), &ids)?,
    })
}
