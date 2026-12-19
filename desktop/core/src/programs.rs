mod enrollment;
use crate::{
    db::tx::write,
    error::{CoreError, Result, invalid},
    ids,
    quran::ranges::{self, AyahRange, RangeSummary},
    settings,
    time::{date, now_utc},
};
pub use enrollment::*;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgramInput {
    pub name: String,
    pub description: Option<String>,
    pub start_date: Option<String>,
    pub target_date: Option<String>,
    pub ranges: Vec<AyahRange>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgramVersion {
    pub id: String,
    pub version: i64,
    pub status: String,
    pub name: String,
    pub description: Option<String>,
    pub start_date: Option<String>,
    pub target_date: Option<String>,
    pub ranges: Vec<AyahRange>,
    /// Jumlah ayat tiap baris `ranges`, berurutan sama; tumpang tindih antarbaris tidak dikurangi.
    pub range_ayah_counts: Vec<i32>,
    pub summary: RangeSummary,
    pub published_at: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Program {
    pub id: String,
    pub name: String,
    pub archived: bool,
    pub versions: Vec<ProgramVersion>,
    pub active_enrollments: i64,
}
#[derive(Serialize)]
pub struct Detail {
    #[serde(flatten)]
    pub program: Program,
    pub enrollments: Vec<Participant>,
}

fn active(c: &Connection, id: &str) -> Result<()> {
    c.query_row(
        "SELECT 1 FROM programs WHERE id=? AND archived_at IS NULL",
        [id],
        |_| Ok(()),
    )
    .optional()?
    .ok_or(CoreError::NotFound)
}
fn dataset(c: &Connection) -> Result<String> {
    if !settings::quran_ready(c)? {
        return Err(CoreError::QuranNotReady);
    }
    Ok(c.query_row(
        "SELECT id FROM quran_datasets WHERE validation_status='active'",
        [],
        |r| r.get(0),
    )?)
}
fn validate(data: &ProgramInput) -> Result<()> {
    if !(1..=160).contains(&data.name.trim().chars().count()) {
        return Err(invalid("name"));
    }
    if data
        .description
        .as_ref()
        .is_some_and(|d| d.chars().count() > 4000)
    {
        return Err(invalid("description"));
    }
    if !(1..=100).contains(&data.ranges.len()) {
        return Err(invalid("ranges"));
    }
    let start = data
        .start_date
        .as_ref()
        .map(|s| date(s, "startDate"))
        .transpose()?;
    if let Some(s) = &data.target_date {
        let target = date(s, "targetDate")?;
        if start.is_some_and(|d| d > target) {
            return Err(invalid("targetDate"));
        }
    }
    Ok(())
}

fn load_ranges(c: &Connection, id: &str) -> Result<Vec<(AyahRange, i32)>> {
    Ok(c.prepare(
        "SELECT s.number||':'||a.number,t.number||':'||b.number,b.global_order-a.global_order+1
 FROM program_ranges r JOIN ayahs a ON a.id=r.start_ayah_id JOIN surahs s ON s.id=a.surah_id
 JOIN ayahs b ON b.id=r.end_ayah_id JOIN surahs t ON t.id=b.surah_id
 WHERE r.program_version_id=? ORDER BY r.sort_order",
    )?
    .query_map([id], |r| {
        Ok((
            AyahRange {
                start: r.get(0)?,
                end: r.get(1)?,
            },
            r.get(2)?,
        ))
    })?
    .collect::<rusqlite::Result<_>>()?)
}

// Versi terbit lama tetap utuh. Hanya publikasi terbaru menerima peserta baru.
fn version(c: &Connection, p: &str, id: &str) -> Result<ProgramVersion> {
    let mut stmt=c.prepare("SELECT version,CASE WHEN status='published' AND EXISTS(
 SELECT 1 FROM program_versions n WHERE n.program_id=v.program_id AND n.status='published' AND n.version>v.version
 ) THEN 'retired' ELSE status END,name_snapshot,description,start_date,target_date,published_at,dataset_id
 FROM program_versions v WHERE program_id=? AND id=?")?;
    let mut rows = stmt.query([p, id])?;
    let r = rows.next()?.ok_or(CoreError::NotFound)?;
    if r.get::<_, String>(7)? != dataset(c)? {
        return Err(CoreError::QuranNotReady);
    }
    let (ranges, range_ayah_counts): (Vec<_>, Vec<_>) = load_ranges(c, id)?.into_iter().unzip();
    Ok(ProgramVersion {
        id: id.into(),
        version: r.get(0)?,
        status: r.get(1)?,
        name: r.get(2)?,
        description: r.get(3)?,
        start_date: r.get(4)?,
        target_date: r.get(5)?,
        published_at: r.get(6)?,
        summary: ranges::summary(c, &ranges)?,
        ranges,
        range_ayah_counts,
    })
}

fn program(c: &Connection, id: &str, compact: bool) -> Result<Program> {
    let mut item=c.query_row("SELECT name,archived_at IS NOT NULL,
 (SELECT count(*) FROM enrollments WHERE program_id=p.id AND ended_at IS NULL) FROM programs p WHERE id=?",[id],
 |r|Ok(Program{id:id.into(),name:r.get(0)?,archived:r.get(1)?,active_enrollments:r.get(2)?,versions:vec![]})).optional()?.ok_or(CoreError::NotFound)?;
    let mut stmt =
        c.prepare("SELECT id FROM program_versions WHERE program_id=? ORDER BY version DESC")?;
    for row in stmt.query_map([id], |r| r.get::<_, String>(0))? {
        let mut v = version(c, id, &row?)?;
        if compact && v.status == "retired" {
            v.ranges.clear();
            v.range_ayah_counts.clear();
        }
        item.versions.push(v);
    }
    Ok(item)
}
pub fn list(c: &Connection, include_archived: bool) -> Result<Vec<Program>> {
    c.prepare("SELECT id FROM programs WHERE ? OR archived_at IS NULL ORDER BY name,id")?
        .query_map([include_archived], |r| r.get::<_, String>(0))?
        .map(|row| program(c, &row?, true))
        .collect()
}
pub fn get(c: &Connection, id: &str) -> Result<Detail> {
    Ok(Detail {
        program: program(c, id, false)?,
        enrollments: enrollment::participants(c, id)?,
    })
}
pub fn archive(c: &mut Connection, id: &str) -> Result<Program> {
    write(c, |tx| {
        active(tx, id)?;
        tx.execute(
            "UPDATE programs SET archived_at=?1,updated_at=?1 WHERE id=?2",
            [&now_utc(), id],
        )?;
        program(tx, id, false)
    })
}

fn save_ranges(c: &Connection, id: &str, ds: &str, items: &[AyahRange]) -> Result<()> {
    let mut stmt = c.prepare(
        "INSERT INTO program_ranges(id,program_version_id,start_ayah_id,end_ayah_id,sort_order)
 VALUES(?1,?2,(SELECT id FROM ayahs WHERE dataset_id=?3 AND global_order=?4),
 (SELECT id FROM ayahs WHERE dataset_id=?3 AND global_order=?5),?6)",
    )?;
    for (i, item) in items.iter().enumerate() {
        let (a, b) = ranges::orders(c, item, &format!("ranges.{i}"))?;
        stmt.execute(params![ids::new(), id, ds, a, b, i as i64 + 1])?;
    }
    Ok(())
}
fn draft(c: &Connection, p: &str, data: ProgramInput) -> Result<String> {
    let ds = dataset(c)?;
    validate(&data)?;
    let id = ids::new();
    c.execute("INSERT INTO program_versions(id,program_id,version,dataset_id,name_snapshot,description,start_date,target_date,status,created_at,updated_at)
 VALUES(?1,?2,(SELECT COALESCE(MAX(version),0)+1 FROM program_versions WHERE program_id=?2),?3,?4,?5,?6,?7,'draft',?8,?8)",
 params![id,p,ds,data.name.trim(),data.description,data.start_date,data.target_date,now_utc()])?;
    save_ranges(c, &id, &ds, &data.ranges)?;
    Ok(id)
}
pub fn create(c: &mut Connection, data: ProgramInput) -> Result<Program> {
    write(c, |tx| {
        validate(&data)?;
        let p = ids::new();
        tx.execute(
            "INSERT INTO programs(id,name,created_at,updated_at) VALUES(?1,?2,?3,?3)",
            params![p, data.name.trim(), now_utc()],
        )?;
        draft(tx, &p, data)?;
        program(tx, &p, false)
    })
}
pub fn clone_version(c: &mut Connection, p: &str, from: &str) -> Result<ProgramVersion> {
    write(c, |tx| {
        active(tx, p)?;
        let v = version(tx, p, from)?;
        if tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM program_versions WHERE program_id=? AND status='draft')",
            [p],
            |r| r.get::<_, bool>(0),
        )? {
            return Err(CoreError::InvalidState(
                "Kurikulum ini masih memiliki draf.".into(),
            ));
        }
        let id = draft(
            tx,
            p,
            ProgramInput {
                name: v.name,
                description: v.description,
                start_date: v.start_date,
                target_date: v.target_date,
                ranges: v.ranges,
            },
        )?;
        version(tx, p, &id)
    })
}
fn require_draft(c: &Connection, p: &str, id: &str) -> Result<()> {
    active(c, p)?;
    if version(c, p, id)?.status != "draft" {
        return Err(CoreError::InvalidState("Versi sudah diterbitkan.".into()));
    }
    Ok(())
}
pub fn update(c: &mut Connection, p: &str, id: &str, data: ProgramInput) -> Result<ProgramVersion> {
    write(c, |tx| {
        require_draft(tx, p, id)?;
        validate(&data)?;
        let now = now_utc();
        tx.execute(
            "UPDATE programs SET name=?,updated_at=? WHERE id=?",
            params![data.name.trim(), now, p],
        )?;
        tx.execute("UPDATE program_versions SET name_snapshot=?,description=?,start_date=?,target_date=?,updated_at=? WHERE id=? AND status='draft'",params![data.name.trim(),data.description,data.start_date,data.target_date,now,id])?;
        tx.execute(
            "DELETE FROM program_ranges WHERE program_version_id=?",
            [id],
        )?;
        save_ranges(tx, id, &dataset(tx)?, &data.ranges)?;
        version(tx, p, id)
    })
}
pub fn publish(c: &mut Connection, p: &str, id: &str) -> Result<ProgramVersion> {
    write(c, |tx| {
        require_draft(tx, p, id)?;
        tx.execute("UPDATE program_versions SET status='published',published_at=?1,updated_at=?1 WHERE id=?2 AND status='draft'",[&now_utc(),id])?;
        version(tx, p, id)
    })
}
