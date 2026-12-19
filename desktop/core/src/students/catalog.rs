use super::*;
fn check(count: usize) -> Result<()> {
    if count == 0 {
        return Err(CoreError::NotFound);
    }
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Group {
    pub id: String,
    pub name: String,
    pub archived: bool,
    pub member_count: i64,
}
pub fn groups(c: &Connection, include: bool) -> Result<Vec<Group>> {
    Ok(c.prepare(
        "SELECT id,name,archived_at IS NOT NULL,(SELECT count(*)
             FROM group_memberships
             WHERE group_id=t.id
             AND left_at IS NULL)
             FROM study_groups t
             WHERE ? OR archived_at IS NULL
             ORDER BY name COLLATE NOCASE,id",
    )?
    .query_map([include], |r| {
        Ok(Group {
            id: r.get(0)?,
            name: r.get(1)?,
            archived: r.get(2)?,
            member_count: r.get(3)?,
        })
    })?
    .collect::<rusqlite::Result<_>>()?)
}
fn group(c: &Connection, id: &str) -> Result<Group> {
    groups(c, true)?
        .into_iter()
        .find(|x| x.id == id)
        .ok_or(CoreError::NotFound)
}
fn group_name_taken(c: &Connection, id: &str, name: &str) -> Result<bool> {
    Ok(c.query_row(
        "SELECT EXISTS(SELECT 1 FROM study_groups
             WHERE name=? COLLATE NOCASE AND id<>? AND archived_at IS NULL)",
        params![name, id],
        |r| r.get(0),
    )?)
}
pub fn save_group(c: &mut Connection, existing: Option<&str>, name: &str) -> Result<Group> {
    write(c, |tx| {
        let name = required(name, "name", 160)?;
        let now = now_utc();
        let id = existing.map_or_else(ids::new, str::to_owned);
        if group_name_taken(tx, &id, name)? {
            return Err(crate::validation::ValidationError::new(
                "name",
                "Nama halaqah sudah digunakan.",
            )
            .into());
        }

        let values = params![id, name, now];
        if existing.is_some() {
            check(tx.execute(
                "UPDATE study_groups
             SET name=?2,updated_at=?3
             WHERE id=?1
             AND archived_at IS NULL",
                values,
            )?)?;
        } else {
            tx.execute(
                "INSERT INTO study_groups(id,name,created_at,updated_at)
             VALUES (?1,?2,?3,?3)",
                values,
            )?;
        }
        audit::record(
            tx,
            "study_groups",
            &id,
            if existing.is_some() {
                "updated"
            } else {
                "created"
            },
            None,
        )?;
        group(tx, &id)
    })
}
pub fn archive_group(c: &mut Connection, id: &str) -> Result<Group> {
    write(c, |tx| {
        let now = now_utc();

        check(tx.execute(
            "UPDATE study_groups
             SET archived_at=?1,updated_at=?1
             WHERE id=?2
             AND archived_at IS NULL",
            params![now, id],
        )?)?;
        if tx.execute(
            "UPDATE group_memberships
             SET left_at=?
             WHERE group_id=?
             AND left_at IS NULL",
            params![now, id],
        )? > 0
        {
            audit::record(tx, "group_membership", id, "removed", None)?;
        }
        audit::record(tx, "study_groups", id, "archived", None)?;
        group(tx, id)
    })
}
/// Mengaktifkan kembali kelompok arsip. Keanggotaan lama sudah ditutup saat diarsipkan.
pub fn restore_group(c: &mut Connection, id: &str) -> Result<Group> {
    write(c, |tx| {
        let g = group(tx, id)?;
        if !g.archived {
            return Ok(g);
        }
        if group_name_taken(tx, id, &g.name)? {
            return Err(CoreError::InvalidState(format!(
                "Halaqah aktif bernama {} sudah ada. Ganti nama halaqah itu sebelum memulihkan.",
                g.name
            )));
        }
        tx.execute(
            "UPDATE study_groups SET archived_at=NULL,updated_at=? WHERE id=?",
            params![now_utc(), id],
        )?;
        audit::record(tx, "study_groups", id, "restored", None)?;
        group(tx, id)
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
    pub id: String,
    pub name: String,
    pub archived: bool,
    pub counts_toward_progress: bool,
}
pub fn activities(c: &Connection, include: bool) -> Result<Vec<Activity>> {
    Ok(c.prepare(
        "SELECT id,name,archived_at IS NOT NULL,counts_toward_progress
             FROM activity_types t
             WHERE ? OR archived_at IS NULL
             ORDER BY name COLLATE NOCASE,id",
    )?
    .query_map([include], |r| {
        Ok(Activity {
            id: r.get(0)?,
            name: r.get(1)?,
            archived: r.get(2)?,
            counts_toward_progress: r.get(3)?,
        })
    })?
    .collect::<rusqlite::Result<_>>()?)
}
fn activity(c: &Connection, id: &str) -> Result<Activity> {
    activities(c, true)?
        .into_iter()
        .find(|x| x.id == id)
        .ok_or(CoreError::NotFound)
}
pub fn save_activity(
    c: &mut Connection,
    existing: Option<&str>,
    name: &str,
    counts_toward_progress: bool,
) -> Result<Activity> {
    write(c, |tx| {
        let name = required(name, "name", 160)?;
        let now = now_utc();
        let id = existing.map_or_else(ids::new, str::to_owned);

        let values = params![id, name, now, counts_toward_progress];
        if existing.is_some() {
            check(tx.execute(
                "UPDATE activity_types
             SET name=?2,updated_at=?3,counts_toward_progress=?4
             WHERE id=?1
             AND archived_at IS NULL",
                values,
            )?)?;
        } else {
            tx.execute(
                "INSERT INTO activity_types(id,name,created_at,updated_at,counts_toward_progress)
             VALUES (?1,?2,?3,?3,?4)",
                values,
            )?;
        }
        audit::record(
            tx,
            "activity_types",
            &id,
            if existing.is_some() {
                "updated"
            } else {
                "created"
            },
            None,
        )?;
        activity(tx, &id)
    })
}
pub fn archive_activity(c: &mut Connection, id: &str) -> Result<Activity> {
    write(c, |tx| {
        let now = now_utc();

        check(tx.execute(
            "UPDATE activity_types
             SET archived_at=?1,updated_at=?1
             WHERE id=?2
             AND archived_at IS NULL",
            params![now, id],
        )?)?;
        if tx.execute(
            "UPDATE settings
             SET value='null',updated_at=?
             WHERE key='default_activity_type_id'
             AND value=?",
            params![now, serde_json::to_string(id)?],
        )? > 0
        {
            audit::record(tx, "settings", "general", "updated", None)?;
        }
        audit::record(tx, "activity_types", id, "archived", None)?;
        activity(tx, id)
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Fluency {
    pub id: String,
    pub name: String,
    pub archived: bool,
    pub needs_repeat: bool,
    pub sort_order: i64,
}
pub fn fluencies(c: &Connection) -> Result<Vec<Fluency>> {
    Ok(c.prepare(
        "SELECT id,name,archived_at IS NOT NULL,needs_repeat,sort_order
             FROM fluency_levels t
             WHERE archived_at IS NULL
             ORDER BY sort_order",
    )?
    .query_map([], |r| {
        Ok(Fluency {
            id: r.get(0)?,
            name: r.get(1)?,
            archived: r.get(2)?,
            needs_repeat: r.get(3)?,
            sort_order: r.get(4)?,
        })
    })?
    .collect::<rusqlite::Result<_>>()?)
}
fn fluency(c: &Connection, id: &str) -> Result<Fluency> {
    fluencies(c)?
        .into_iter()
        .find(|x| x.id == id)
        .ok_or(CoreError::NotFound)
}
pub fn save_fluency(
    c: &mut Connection,
    existing: Option<&str>,
    name: &str,
    needs_repeat: bool,
    sort_order: Option<i64>,
) -> Result<Fluency> {
    write(c, |tx| {
        let name = required(name, "name", 60)?;
        let now = now_utc();
        let id = existing.map_or_else(ids::new, str::to_owned);
        let order = match sort_order {
            Some(order) => order,
            None if existing.is_some() => fluency(tx, &id)?.sort_order,
            None => tx.query_row(
                "SELECT coalesce(max(sort_order),0)+1
             FROM fluency_levels
             WHERE archived_at IS NULL",
                [],
                |r| r.get(0),
            )?,
        };
        if !(0..=i32::MAX as i64).contains(&order)
            || tx.query_row(
                "SELECT EXISTS(SELECT 1
             FROM fluency_levels
             WHERE sort_order=?
             AND archived_at IS NULL
             AND id<>?)",
                params![order, id],
                |r| r.get::<_, bool>(0),
            )?
        {
            return Err(invalid("sortOrder"));
        }
        let values = params![id, name, now, needs_repeat, order];
        if existing.is_some() {
            check(tx.execute(
                "UPDATE fluency_levels
             SET name=?2,updated_at=?3,needs_repeat=?4,sort_order=?5
             WHERE id=?1
             AND archived_at IS NULL",
                values,
            )?)?;
        } else {
            tx.execute(
                "INSERT INTO fluency_levels(id,name,created_at,updated_at,needs_repeat,sort_order)
             VALUES (?1,?2,?3,?3,?4,?5)",
                values,
            )?;
        }
        audit::record(
            tx,
            "fluency_levels",
            &id,
            if existing.is_some() {
                "updated"
            } else {
                "created"
            },
            None,
        )?;
        fluency(tx, &id)
    })
}
pub fn archive_fluency(c: &mut Connection, id: &str) -> Result<Fluency> {
    write(c, |tx| {
        let now = now_utc();
        let mut item = fluency(tx, id)?;
        check(tx.execute(
            "UPDATE fluency_levels
             SET archived_at=?1,updated_at=?1
             WHERE id=?2
             AND archived_at IS NULL",
            params![now, id],
        )?)?;

        audit::record(tx, "fluency_levels", id, "archived", None)?;
        item.archived = true;
        Ok(item)
    })
}

pub fn reorder(c: &mut Connection, ids: &[String]) -> Result<Vec<Fluency>> {
    write(c, |tx| {
        let current = fluencies(tx)?;
        let mut remaining = current
            .iter()
            .map(|v| &v.id)
            .collect::<std::collections::HashSet<_>>();
        if ids.len() != current.len() || !ids.iter().all(|id| remaining.remove(id)) {
            return Err(invalid("ids"));
        }
        // Pindahkan ke urutan sementara agar pertukaran posisi tidak melanggar indeks unik.
        tx.execute(
            "UPDATE fluency_levels
             SET sort_order=-sort_order-1
             WHERE archived_at IS NULL",
            [],
        )?;
        let now = now_utc();
        for (i, id) in ids.iter().enumerate() {
            tx.execute(
                "UPDATE fluency_levels SET sort_order=?,updated_at=? WHERE id=?",
                params![i as i64 + 1, now, id],
            )?;
        }
        audit::record(tx, "fluency_levels", "order", "updated", None)?;
        fluencies(tx)
    })
}
