mod score;
use crate::{
    db::tx::write,
    error::{CoreError, Result, invalid},
    ids,
    scoring::Method,
    time::now_utc,
};
use rusqlite::{Connection, OptionalExtension, params};
pub use score::*;
use serde::{Deserialize, Serialize};
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rule {
    pub id: String,
    pub name: String,
    pub severity_label: Option<String>,
    pub deduction_points: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Criterion {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub method: Method,
    pub min_score: String,
    pub max_score: String,
    pub weight: String,
    pub min_pass_normalized: Option<String>,
    pub rules: Vec<Rule>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Band {
    pub id: String,
    pub label: String,
    pub lower_bound: String,
    pub upper_bound: String,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Draft {
    pub name: String,
    pub pass_threshold: String,
    pub criteria: Vec<Criterion>,
    pub bands: Vec<Band>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Version {
    pub id: String,
    pub version: i64,
    pub status: String,
    pub published_at: Option<String>,
    #[serde(flatten)]
    pub draft: Draft,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Rubric {
    pub id: String,
    pub name: String,
    pub archived: bool,
    pub versions: Vec<Version>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    pub id: String,
    pub name: String,
    pub archived: bool,
    pub latest_version: i64,
    pub latest_status: String,
    pub has_published: bool,
}

pub fn list(c: &Connection, include_archived: bool) -> Result<Vec<Summary>> {
    let mut stmt=c.prepare("SELECT r.id,r.name,r.archived_at IS NOT NULL,v.version,v.status,EXISTS(SELECT 1 FROM rubric_versions p WHERE p.rubric_id=r.id AND p.status='published') FROM rubrics r JOIN rubric_versions v ON r.id=v.rubric_id WHERE (? OR r.archived_at IS NULL) AND v.version=(SELECT MAX(version) FROM rubric_versions WHERE rubric_id=r.id) ORDER BY r.name COLLATE NOCASE,r.id")?;
    Ok(stmt
        .query_map([include_archived], |r| {
            Ok(Summary {
                id: r.get(0)?,
                name: r.get(1)?,
                archived: r.get(2)?,
                latest_version: r.get(3)?,
                latest_status: r.get(4)?,
                has_published: r.get(5)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}

pub fn version(c: &Connection, rid: &str, id: &str) -> Result<Version> {
    let mut v=c.query_row("SELECT version, CASE WHEN status='published' AND EXISTS(SELECT 1 FROM rubric_versions newer WHERE newer.rubric_id=v.rubric_id AND newer.status='published' AND newer.version>v.version) THEN 'retired' ELSE status END,published_at,name_snapshot,pass_threshold FROM rubric_versions v WHERE rubric_id=? AND id=?",params![rid,id],|r|Ok(Version{id:id.into(),version:r.get(0)?,status:r.get(1)?,published_at:r.get(2)?,draft:Draft{name:r.get(3)?,pass_threshold:r.get(4)?,criteria:vec![],bands:vec![]}})).optional()?.ok_or(CoreError::NotFound)?;
    let mut criteria=c.prepare("SELECT id,name,description,method,min_score,max_score,weight,min_pass_normalized FROM criteria WHERE rubric_version_id=? ORDER BY sort_order")?;
    let mut rules=c.prepare("SELECT id,name,severity_label,deduction_points FROM mistake_rules WHERE criterion_id=? ORDER BY sort_order")?;
    let mut rows = criteria.query([id])?;
    while let Some(row) = rows.next()? {
        let cid: String = row.get(0)?;
        let children = rules
            .query_map([&cid], |r| {
                Ok(Rule {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    severity_label: r.get(2)?,
                    deduction_points: r.get(3)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        v.draft.criteria.push(Criterion {
            id: cid,
            name: row.get(1)?,
            description: row.get(2)?,
            method: if row.get::<_, String>(3)? == "direct" {
                Method::Direct
            } else {
                Method::Deduction
            },
            min_score: row.get(4)?,
            max_score: row.get(5)?,
            weight: row.get(6)?,
            min_pass_normalized: row.get(7)?,
            rules: children,
        });
    }
    v.draft.bands=c.prepare("SELECT id,label,lower_bound,upper_bound FROM grade_bands WHERE rubric_version_id=? ORDER BY sort_order")?.query_map([id],|r|Ok(Band{id:r.get(0)?,label:r.get(1)?,lower_bound:r.get(2)?,upper_bound:r.get(3)?}))?.collect::<rusqlite::Result<_>>()?;
    Ok(v)
}

pub fn get(c: &Connection, id: &str) -> Result<Rubric> {
    let mut rubric = c
        .query_row(
            "SELECT name,archived_at IS NOT NULL FROM rubrics WHERE id=?",
            [id],
            |r| {
                Ok(Rubric {
                    id: id.into(),
                    name: r.get(0)?,
                    archived: r.get(1)?,
                    versions: vec![],
                })
            },
        )
        .optional()?
        .ok_or(CoreError::NotFound)?;
    let mut stmt =
        c.prepare("SELECT id FROM rubric_versions WHERE rubric_id=? ORDER BY version DESC")?;
    for key in stmt.query_map([id], |r| r.get::<_, String>(0))? {
        rubric.versions.push(version(c, id, &key?)?);
    }
    Ok(rubric)
}

fn active(c: &Connection, id: &str) -> Result<()> {
    c.query_row(
        "SELECT 1 FROM rubrics WHERE id=? AND archived_at IS NULL",
        [id],
        |_| Ok(()),
    )
    .optional()?
    .ok_or(CoreError::NotFound)
}
fn editable(c: &Connection, rid: &str, id: &str) -> Result<Version> {
    active(c, rid)?;
    let v = version(c, rid, id)?;
    if v.status != "draft" {
        return Err(CoreError::InvalidState(
            "Versi terbit tidak dapat diubah.".into(),
        ));
    }
    Ok(v)
}

fn children(c: &Connection, id: &str, d: &Draft) -> Result<()> {
    for (i, k) in d.criteria.iter().enumerate() {
        let cid = ids::new();
        let method = match k.method {
            Method::Direct => "direct",
            Method::Deduction => "deduction",
        };
        c.execute("INSERT INTO criteria(id,rubric_version_id,name,description,method,min_score,max_score,weight,min_pass_normalized,sort_order) VALUES(?,?,?,?,?,?,?,?,?,?)",params![cid,id,k.name.trim(),k.description,method,k.min_score,k.max_score,k.weight,k.min_pass_normalized,i as i64+1])?;
        for (j, r) in k.rules.iter().enumerate() {
            c.execute("INSERT INTO mistake_rules(id,criterion_id,name,severity_label,deduction_points,sort_order) VALUES(?,?,?,?,?,?)",params![ids::new(),cid,r.name.trim(),r.severity_label,r.deduction_points,j as i64+1])?;
        }
    }
    for (i, b) in d.bands.iter().enumerate() {
        c.execute("INSERT INTO grade_bands(id,rubric_version_id,label,lower_bound,upper_bound,sort_order) VALUES(?,?,?,?,?,?)",params![ids::new(),id,b.label.trim(),b.lower_bound,b.upper_bound,i as i64+1])?;
    }
    Ok(())
}
fn insert(c: &Connection, rid: &str, d: &Draft) -> Result<Version> {
    let id = ids::new();
    c.execute("INSERT INTO rubric_versions(id,rubric_id,version,name_snapshot,status,pass_threshold,created_at,updated_at) SELECT ?1,?2,COALESCE(MAX(version),0)+1,?3,'draft',?4,?5,?5 FROM rubric_versions WHERE rubric_id=?2",params![id,rid,d.name.trim(),d.pass_threshold,now_utc()])?;
    children(c, &id, d)?;
    version(c, rid, &id)
}
pub fn create(c: &mut Connection, name: &str, preset: &str) -> Result<Rubric> {
    write(c, |tx| {
        let mut d: Draft = match preset {
            "blank" => Draft {
                name: String::new(),
                pass_threshold: "80".into(),
                criteria: vec![],
                bands: vec![],
            },
            "tahfidz_basic" => serde_json::from_str(crate::settings::get(tx)?.language.pick(
                include_str!("rubrics/tahfidz_basic.json"),
                include_str!("rubrics/tahfidz_basic.ms.json"),
            ))?,
            _ => return Err(invalid("preset")),
        };
        d.name = name.trim().into();
        score::validate(&d, false)?;
        let id = ids::new();
        tx.execute(
            "INSERT INTO rubrics(id,name,created_at,updated_at) VALUES(?1,?2,?3,?3)",
            params![id, d.name, now_utc()],
        )?;
        insert(tx, &id, &d)?;
        get(tx, &id)
    })
}
pub fn update(c: &mut Connection, rid: &str, id: &str, d: Draft) -> Result<Version> {
    write(c, |tx| {
        editable(tx, rid, id)?;
        score::validate(&d, false)?;
        let now = now_utc();
        tx.execute(
            "UPDATE rubrics SET name=?,updated_at=? WHERE id=?",
            params![d.name.trim(), now, rid],
        )?;
        tx.execute("UPDATE rubric_versions SET name_snapshot=?,pass_threshold=?,updated_at=? WHERE id=? AND status='draft'",params![d.name.trim(),d.pass_threshold,now,id])?;
        tx.execute("DELETE FROM mistake_rules WHERE criterion_id IN (SELECT id FROM criteria WHERE rubric_version_id=?)",[id])?;
        tx.execute("DELETE FROM criteria WHERE rubric_version_id=?", [id])?;
        tx.execute("DELETE FROM grade_bands WHERE rubric_version_id=?", [id])?;
        children(tx, id, &d)?;
        version(tx, rid, id)
    })
}
pub fn publish(c: &mut Connection, rid: &str, id: &str) -> Result<Version> {
    write(c, |tx| {
        score::validate(&editable(tx, rid, id)?.draft, true)?;
        tx.execute("UPDATE rubric_versions SET status='published',published_at=?1,updated_at=?1 WHERE id=?2 AND status='draft'",params![now_utc(),id])?;
        version(tx, rid, id)
    })
}
pub fn clone_version(c: &mut Connection, rid: &str, id: &str) -> Result<Version> {
    write(c, |tx| {
        active(tx, rid)?;
        let source = version(tx, rid, id)?;
        if tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM rubric_versions WHERE rubric_id=? AND status='draft')",
            [rid],
            |r| r.get::<_, bool>(0),
        )? {
            return Err(CoreError::InvalidState(
                "Selesaikan draf yang ada terlebih dahulu.".into(),
            ));
        }
        insert(tx, rid, &source.draft)
    })
}
pub fn archive(c: &mut Connection, id: &str) -> Result<Rubric> {
    write(c, |tx| {
        active(tx, id)?;
        tx.execute(
            "UPDATE rubrics SET archived_at=?1,updated_at=?1 WHERE id=?2",
            params![now_utc(), id],
        )?;
        if tx.execute(
            "UPDATE settings SET value='null',updated_at=? WHERE key='default_rubric_id' AND value=?",
            params![now_utc(),serde_json::to_string(id)?],
        )? > 0 {
            crate::audit::record(tx,"settings","general","updated",None)?;
        }
        get(tx, id)
    })
}
