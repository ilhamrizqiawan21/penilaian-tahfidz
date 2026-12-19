use super::*;
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Enrollment {
    pub id: String,
    pub student_id: String,
    pub program_id: String,
    pub program_name: String,
    pub version: i64,
    pub started_at: String,
    pub ended_at: Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecitationTarget {
    pub id: String,
    pub kind: String,
    pub unit: String,
    pub amount: String,
    pub period: String,
    pub effective_from: String,
    pub effective_to: Option<String>,
}
#[derive(Serialize)]
pub struct Detail {
    #[serde(flatten)]
    pub student: Student,
    pub enrollments: Vec<Enrollment>,
    pub targets: Vec<RecitationTarget>,
}
pub fn get(c: &Connection, id: &str) -> Result<Detail> {
    let student = student(c, id)?;
    let enrollments = c
        .prepare(
            "SELECT e.id,e.program_id,v.name_snapshot,v.version,e.started_at,e.ended_at
             FROM enrollments e
             JOIN program_versions v ON v.id=e.program_version_id
             WHERE e.student_id=?
             ORDER BY e.started_at DESC,e.id",
        )?
        .query_map([id], |r| {
            Ok(Enrollment {
                id: r.get(0)?,
                student_id: id.into(),
                program_id: r.get(1)?,
                program_name: r.get(2)?,
                version: r.get(3)?,
                started_at: r.get(4)?,
                ended_at: r.get(5)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    let targets = c
        .prepare(
            "SELECT id,kind,unit,amount,period,effective_from,effective_to
             FROM recitation_targets
             WHERE student_id=?
             ORDER BY effective_from DESC,id",
        )?
        .query_map([id], |r| {
            Ok(RecitationTarget {
                id: r.get(0)?,
                kind: r.get(1)?,
                unit: r.get(2)?,
                amount: r.get(3)?,
                period: r.get(4)?,
                effective_from: r.get(5)?,
                effective_to: r.get(6)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(Detail {
        student,
        enrollments,
        targets,
    })
}
