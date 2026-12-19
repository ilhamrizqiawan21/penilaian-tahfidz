use super::*;
use crate::students::Enrollment;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Participant {
    #[serde(flatten)]
    pub enrollment: Enrollment,
    pub student_name: String,
}
fn read(r: &rusqlite::Row<'_>) -> rusqlite::Result<Participant> {
    Ok(Participant {
        enrollment: Enrollment {
            id: r.get(0)?,
            student_id: r.get(1)?,
            program_id: r.get(2)?,
            program_name: r.get(3)?,
            version: r.get(4)?,
            started_at: r.get(5)?,
            ended_at: r.get(6)?,
        },
        student_name: r.get(7)?,
    })
}
pub(super) fn participants(c: &Connection, p: &str) -> Result<Vec<Participant>> {
    Ok(c.prepare("SELECT e.id,e.student_id,e.program_id,v.name_snapshot,v.version,e.started_at,e.ended_at,s.name
 FROM enrollments e JOIN students s ON s.id=e.student_id JOIN program_versions v ON v.id=e.program_version_id
 WHERE e.program_id=? ORDER BY e.started_at DESC,e.id")?.query_map([p],read)?.collect::<rusqlite::Result<_>>()?)
}
fn fetch(c: &Connection, id: &str) -> Result<Enrollment> {
    Ok(c.query_row("SELECT e.id,e.student_id,e.program_id,v.name_snapshot,v.version,e.started_at,e.ended_at,s.name
 FROM enrollments e JOIN students s ON s.id=e.student_id JOIN program_versions v ON v.id=e.program_version_id
 WHERE e.id=?",[id],read).optional()?.ok_or(CoreError::NotFound)?.enrollment)
}
fn insert(
    c: &Connection,
    p: &str,
    v: &str,
    s: &str,
    previous: Option<&str>,
    now: &str,
) -> Result<Enrollment> {
    let id = ids::new();
    c.execute("INSERT INTO enrollments(id,student_id,program_id,program_version_id,previous_enrollment_id,started_at) VALUES(?,?,?,?,?,?)",params![id,s,p,v,previous,now])?;
    fetch(c, &id)
}
pub fn enroll(
    c: &mut Connection,
    p: &str,
    v: &str,
    students: &[String],
) -> Result<Vec<Enrollment>> {
    write(c, |tx| {
        active(tx, p)?;
        if students.is_empty() {
            return Err(invalid("studentIds"));
        }
        if version(tx, p, v)?.status != "published" {
            return Err(invalid("versionId"));
        }
        let now = now_utc();
        let mut check=tx.prepare("SELECT EXISTS(SELECT 1 FROM students WHERE id=?1 AND archived_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM enrollments WHERE student_id=?1 AND program_id=?2 AND ended_at IS NULL)")?;
        students
            .iter()
            .map(|s| {
                if !check.query_row(params![s, p], |r| r.get::<_, bool>(0))? {
                    return Err(invalid("studentIds"));
                }
                insert(tx, p, v, s, None, &now)
            })
            .collect()
    })
}
fn close(c: &Connection, id: &str, now: &str) -> Result<Enrollment> {
    if c.execute(
        "UPDATE enrollments SET ended_at=? WHERE id=? AND ended_at IS NULL",
        [now, id],
    )? == 0
    {
        return Err(CoreError::NotFound);
    }
    fetch(c, id)
}
pub fn end(c: &mut Connection, id: &str) -> Result<Enrollment> {
    write(c, |tx| close(tx, id, &now_utc()))
}
pub fn transfer(c: &mut Connection, id: &str, to: &str) -> Result<Enrollment> {
    write(c, |tx| {
        let now = now_utc();
        let old = close(tx, id, &now)?;
        active(tx, &old.program_id)?;
        let target = version(tx, &old.program_id, to)?;
        if target.status != "published" || target.version == old.version {
            return Err(invalid("toVersionId"));
        }
        insert(tx, &old.program_id, to, &old.student_id, Some(id), &now)
    })
}
