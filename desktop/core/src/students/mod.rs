mod catalog;
mod detail;
use crate::{
    audit::{self, Page},
    db::tx::write,
    error::{CoreError, Result, invalid},
    ids,
    time::now_utc,
};
pub use catalog::*;
pub use detail::*;
use rusqlite::{Connection, OptionalExtension, Transaction, params};
use serde::{Deserialize, Serialize};

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StudentInput {
    pub code: String,
    pub name: String,
    pub gender: Option<String>,
    pub guardian_name: Option<String>,
    pub guardian_phone: Option<String>,
    pub notes: Option<String>,
    pub group_ids: Vec<String>,
}
#[derive(Serialize)]
pub struct Membership {
    pub id: String,
    pub name: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Student {
    pub id: String,
    pub code: String,
    pub name: String,
    pub gender: Option<String>,
    pub guardian_name: Option<String>,
    pub guardian_phone: Option<String>,
    pub notes: Option<String>,
    pub archived: bool,
    pub groups: Vec<Membership>,
}
#[derive(Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Filter {
    pub query: Option<String>,
    pub group_id: Option<String>,
    pub include_archived: Option<bool>,
    pub cursor: Option<String>,
    pub limit: Option<usize>,
}

const PHONE_DIGITS: std::ops::RangeInclusive<usize> = 8..=15;
fn check_phone(phone: Option<&str>) -> Result<()> {
    let Some(phone) = phone else { return Ok(()) };
    let body = phone.strip_prefix('+').unwrap_or(phone);
    let digits = body.chars().filter(char::is_ascii_digit).count();
    let clean = body
        .chars()
        .all(|c| c.is_ascii_digit() || matches!(c, ' ' | '-' | '.' | '(' | ')'));
    if clean && PHONE_DIGITS.contains(&digits) {
        return Ok(());
    }
    Err(crate::validation::ValidationError::new(
        "guardianPhone",
        "Nomor HP harus berisi 8 sampai 15 angka, misalnya 0812 3456 7890.",
    )
    .into())
}
fn required<'a>(value: &'a str, key: &str, max: usize) -> Result<&'a str> {
    let s = value.trim();
    if s.is_empty() || s.contains('\0') || s.chars().count() > max {
        return Err(invalid(key));
    }
    Ok(s)
}
fn optional<'a>(s: &'a Option<String>, key: &str, max: usize) -> Result<Option<&'a str>> {
    s.as_deref()
        .filter(|v| !v.trim().is_empty())
        .map(|v| required(v, key, max))
        .transpose()
}
fn student_row(r: &rusqlite::Row) -> rusqlite::Result<Student> {
    Ok(Student {
        id: r.get(0)?,
        code: r.get(1)?,
        name: r.get(2)?,
        gender: r.get(3)?,
        guardian_name: r.get(4)?,
        guardian_phone: r.get(5)?,
        notes: r.get(6)?,
        archived: r.get(7)?,
        groups: vec![],
    })
}
pub(crate) fn student(c: &Connection, id: &str) -> Result<Student> {
    let mut s = c
        .query_row(
            "SELECT id,code,name,gender,guardian_name,guardian_phone,notes,archived_at IS NOT NULL
             FROM students
             WHERE id=?",
            [id],
            student_row,
        )
        .optional()?
        .ok_or(CoreError::NotFound)?;
    attach_groups(c, std::slice::from_mut(&mut s))?;
    Ok(s)
}
fn attach_groups(c: &Connection, items: &mut [Student]) -> Result<()> {
    let keys = items.iter().map(|s| &s.id).collect::<Vec<_>>();
    let mut stmt=c.prepare("SELECT m.student_id,g.id,g.name FROM group_memberships m JOIN study_groups g ON g.id=m.group_id
 WHERE m.student_id IN (SELECT value FROM json_each(?)) AND m.left_at IS NULL AND g.archived_at IS NULL ORDER BY g.name,g.id")?;
    let mut rows = stmt.query([serde_json::to_string(&keys)?])?;
    let mut index = items
        .iter_mut()
        .map(|s| (s.id.as_str(), &mut s.groups))
        .collect::<std::collections::HashMap<_, _>>();
    while let Some(r) = rows.next()? {
        if let Some(groups) = index.get_mut(r.get::<_, String>(0)?.as_str()) {
            groups.push(Membership {
                id: r.get(1)?,
                name: r.get(2)?,
            });
        }
    }
    Ok(())
}
pub fn list(c: &Connection, f: Filter) -> Result<Page<Student>> {
    let limit = f.limit.unwrap_or(50);
    if !(1..=200).contains(&limit) {
        return Err(invalid("limit"));
    }
    if let Some(id) = &f.cursor
        && !ids::valid(id)
    {
        return Err(invalid("cursor"));
    }
    let mut stmt=c.prepare("SELECT id,code,name,gender,guardian_name,guardian_phone,notes,archived_at IS NOT NULL FROM students s
 WHERE (?1 OR archived_at IS NULL)
 AND (instr(lower(name),lower(?2))>0 OR instr(lower(code),lower(?2))>0 OR instr(lower(coalesce(guardian_name,'')),lower(?2))>0)
 AND (?3 IS NULL OR EXISTS(SELECT 1 FROM group_memberships WHERE student_id=s.id AND group_id=?3 AND left_at IS NULL))
 AND (?4 IS NULL OR (name COLLATE NOCASE,id)>(SELECT name,id FROM students WHERE id=?4))
 ORDER BY name COLLATE NOCASE,id LIMIT ?5")?;
    let mut items = stmt
        .query_map(
            params![
                f.include_archived.unwrap_or(false),
                f.query.as_deref().unwrap_or_default().trim(),
                f.group_id,
                f.cursor,
                limit as i64 + 1
            ],
            student_row,
        )?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let next_cursor = if items.len() > limit {
        items.pop();
        items.last().map(|s| s.id.clone())
    } else {
        None
    };
    attach_groups(c, &mut items)?;
    Ok(Page { items, next_cursor })
}

fn sync(tx: &Transaction, id: &str, desired: &[String], now: &str) -> Result<()> {
    let mut seen = std::collections::HashSet::new();
    for (i, g) in desired.iter().enumerate() {
        if !seen.insert(g)
            || !tx.query_row(
                "SELECT EXISTS(SELECT 1
             FROM study_groups
             WHERE id=?
             AND archived_at IS NULL)",
                [g],
                |r| r.get::<_, bool>(0),
            )?
        {
            return Err(invalid(&format!("groupIds.{i}")));
        }
    }
    let closed = tx.execute(
        "UPDATE group_memberships
             SET left_at=?
             WHERE student_id=?
             AND left_at IS NULL
             AND group_id NOT IN (SELECT value
             FROM json_each(?))",
        params![now, id, serde_json::to_string(desired)?],
    )?;
    let mut changed = closed > 0;
    for g in desired {
        changed |= tx.execute(
            "INSERT INTO group_memberships(id,group_id,student_id,joined_at) SELECT ?1,?2,?3,?4
             WHERE NOT EXISTS(SELECT 1
             FROM group_memberships
             WHERE group_id=?2
             AND student_id=?3
             AND left_at IS NULL)",
            params![ids::new(), g, id, now],
        )? > 0;
    }
    if changed {
        audit::record(tx, "group_membership", id, "updated", None)?
    }
    Ok(())
}
pub fn save_student(
    c: &mut Connection,
    existing: Option<&str>,
    v: StudentInput,
) -> Result<Student> {
    write(c, |tx| {
        let id = existing.map_or_else(ids::new, str::to_owned);
        let before = existing.map(|id| student(tx, id)).transpose()?;
        if before.as_ref().is_some_and(|s| s.archived) {
            return Err(CoreError::InvalidState(
                "Pulihkan santri sebelum mengubah data.".into(),
            ));
        }
        let code = required(&v.code, "code", 40)?;
        let name = required(&v.name, "name", 160)?;
        if !matches!(v.gender.as_deref(), None | Some("male" | "female")) {
            return Err(invalid("gender"));
        }
        if tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM students WHERE code=? AND id<>?)",
            params![code, id],
            |r| r.get::<_, bool>(0),
        )? {
            return Err(crate::validation::ValidationError::new(
                "code",
                "Kode santri sudah digunakan.",
            )
            .into());
        }
        let guardian = optional(&v.guardian_name, "guardianName", 160)?;
        let phone = optional(&v.guardian_phone, "guardianPhone", 40)?;
        // Nomor lama yang tidak diubah tetap diterima agar pindah halaqah tidak terhalang.
        let saved_phone = before.as_ref().and_then(|s| s.guardian_phone.as_deref());
        if phone != saved_phone {
            check_phone(phone)?;
        }
        let notes = optional(&v.notes, "notes", 4000)?;
        let now = now_utc();
        tx.execute("INSERT INTO students(id,code,name,gender,guardian_name,guardian_phone,notes,created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?8)
 ON CONFLICT(id) DO UPDATE SET code=?2,name=?3,gender=?4,guardian_name=?5,guardian_phone=?6,notes=?7,updated_at=?8",params![id,code,name,v.gender,guardian,phone,notes,now])?;
        sync(tx, &id, &v.group_ids, &now)?;
        audit::record(
            tx,
            "student",
            &id,
            if existing.is_some() {
                "updated"
            } else {
                "created"
            },
            None,
        )?;
        student(tx, &id)
    })
}
pub fn archive_student(c: &mut Connection, id: &str, archive: bool) -> Result<Student> {
    write(c, |tx| {
        let s = student(tx, id)?;
        if s.archived == archive {
            return Ok(s);
        }
        let now = now_utc();
        if archive {
            sync(tx, id, &[], &now)?
        }
        tx.execute(
            "UPDATE students SET archived_at=?,updated_at=? WHERE id=?",
            params![archive.then_some(&now), now, id],
        )?;
        audit::record(
            tx,
            "student",
            id,
            if archive { "archived" } else { "restored" },
            None,
        )?;
        student(tx, id)
    })
}
