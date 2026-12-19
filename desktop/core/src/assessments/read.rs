use super::*;
pub(super) fn ranges(c: &Connection, id: &str, kind: &str) -> Result<Vec<AyahRange>> {
    Ok(c.prepare(
        "SELECT s.number||':'||a.number,t.number||':'||b.number FROM assessment_ranges x
 JOIN ayahs a ON a.id=x.start_ayah_id JOIN surahs s ON s.id=a.surah_id
 JOIN ayahs b ON b.id=x.end_ayah_id JOIN surahs t ON t.id=b.surah_id
 WHERE x.assessment_id=? AND x.kind=? ORDER BY x.sort_order",
    )?
    .query_map(params![id, kind], |r| {
        Ok(AyahRange {
            start: r.get(0)?,
            end: r.get(1)?,
        })
    })?
    .collect::<rusqlite::Result<_>>()?)
}
fn load(c: &Connection, id: &str) -> Result<Data> {
    let mut q = c.prepare(
        "SELECT a.*,r.student_id,v.rubric_id,e.name,e.dataset_id,e.license_metadata,
 s.number||':'||y.number AS last_key,p.display_score AS old_score,p.passed AS old_pass
 FROM assessments a JOIN assessment_records r ON r.id=a.record_id
 JOIN rubric_versions v ON v.id=a.rubric_version_id JOIN mushaf_editions e ON e.id=a.edition_id
 LEFT JOIN ayahs y ON y.id=a.last_ayah_id LEFT JOIN surahs s ON s.id=y.surah_id
 LEFT JOIN assessments p ON p.id=a.previous_assessment_id AND p.record_id=r.id WHERE a.id=?",
    )?;
    let mut rows = q.query([id])?;
    let r = rows.next()?.ok_or(CoreError::NotFound)?;
    let mut inputs = Inputs {
        actual: ranges(c, id, "actual")?,
        notes: r.get("notes")?,
        last_ayah: r.get("last_key")?,
        ..Default::default()
    };
    let mut scores=c.prepare("SELECT criterion_id,direct_input,override_raw,override_reason FROM criterion_scores WHERE assessment_id=?")?;
    let mut values = scores.query([id])?;
    while let Some(v) = values.next()? {
        if let Some(raw) = v.get(1)? {
            inputs.direct.insert(v.get(0)?, raw);
        }
        if let Some(raw) = v.get(2)? {
            inputs.overrides.insert(
                v.get(0)?,
                Override {
                    raw,
                    reason: v.get(3)?,
                },
            );
        }
    }
    inputs.annotations=c.prepare("SELECT n.client_event_id,s.number||':'||a.number,n.edition_word_id,n.kind,n.mistake_rule_id,n.note,n.retracted_at IS NULL
 FROM annotations n JOIN ayahs a ON a.id=n.ayah_id JOIN surahs s ON s.id=a.surah_id WHERE n.assessment_id=? ORDER BY n.rowid")?
 .query_map([id],|v|Ok(Annotation{client_event_id:v.get(0)?,ayah:v.get(1)?,word_id:v.get(2)?,kind:v.get(3)?,rule_id:v.get(4)?,note:v.get(5)?,active:v.get(6)?}))?.collect::<rusqlite::Result<_>>()?;
    Ok(Data {
        id: id.into(),
        record_id: r.get("record_id")?,
        revision: r.get("revision_number")?,
        student: students::student(c, &r.get::<_, String>("student_id")?)?,
        activity: Activity {
            id: r.get("activity_type_id")?,
            name: r.get("activity_name_snapshot")?,
            counts_toward_progress: r.get("counts_toward_progress_snapshot")?,
        },
        edition: Edition {
            id: r.get("edition_id")?,
            name: r.get("name")?,
            attribution: r.get("license_metadata")?,
            dataset: r.get("dataset_id")?,
        },
        rubric: rubrics::version(
            c,
            &r.get::<_, String>("rubric_id")?,
            &r.get::<_, String>("rubric_version_id")?,
        )?,
        planned: ranges(c, id, "planned")?,
        inputs,
        previous_final: match r.get("previous_assessment_id")? {
            Some(assessment_id) => Some(Previous {
                assessment_id,
                display_score: r.get("old_score")?,
                passed: r.get("old_pass")?,
            }),
            None => None,
        },
    })
}
pub fn work(c: &Connection, id: &str) -> Result<Work> {
    let (status,lock_version,voided):(String,i64,bool)=c.query_row("SELECT status,lock_version,voided_at IS NOT NULL FROM assessments a JOIN assessment_records r ON r.id=a.record_id WHERE a.id=?",[id],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?))).optional()?.ok_or(CoreError::NotFound)?;
    if status != "draft" || voided {
        return Err(state());
    }
    let data = load(c, id)?;
    let preview = drafts::score(&data, &data.inputs, Mode::Draft)?;
    Ok(Work {
        data,
        lock_version,
        status,
        preview,
    })
}
pub fn get(c: &Connection, id: &str) -> Result<AssessmentResult> {
    let mut q=c.prepare("SELECT a.*,r.void_reason FROM assessments a JOIN assessment_records r ON r.id=a.record_id WHERE a.id=?")?;
    let mut rows = q.query([id])?;
    let r = rows.next()?.ok_or(CoreError::NotFound)?;
    let status: String = r.get("status")?;
    if !matches!(status.as_str(), "final" | "superseded") {
        return Err(state());
    }
    let data = load(c, id)?;
    let mut result = drafts::score(&data, &data.inputs, Mode::Final)?;
    result.unrounded_score = r.get("final_score")?;
    result.display_score = r.get("display_score")?;
    result.grade = r.get("grade_label_snapshot")?;
    result.passed = r.get("passed")?;
    let void_reason: Option<String> = r.get("void_reason")?;
    Ok(AssessmentResult {
        data,
        status,
        result,
        finalized_at: r.get("finalized_at")?,
        voided: void_reason.is_some(),
        void_reason,
        revision_reason: r.get("revision_reason")?,
    })
}
pub(super) fn items(c: &Connection, f: Filter, only: Option<&str>) -> Result<audit::Page<Item>> {
    let limit = f.limit.unwrap_or(50);
    if !(1..=200).contains(&limit) {
        return Err(invalid("limit"));
    }
    if f.cursor.as_ref().is_some_and(|s| !ids::valid(s)) {
        return Err(invalid("cursor"));
    }
    if f.status
        .as_deref()
        .is_some_and(|s| !matches!(s, "draft" | "final" | "cancelled" | "superseded"))
    {
        return Err(invalid("status"));
    }
    let from = f.from.map(|d| time::date(&d, "from")).transpose()?;
    let to = f.to.map(|d| time::date(&d, "to")).transpose()?;
    if matches!((from,to),(Some(a),Some(b)) if a>b) {
        return Err(invalid("to"));
    }
    let tz = crate::settings::get(c)?.timezone;
    let mut stmt=c.prepare("SELECT r.id,a.id,s.id,s.name,s.code,a.activity_name_snapshot,a.status,r.voided_at IS NOT NULL,a.assessed_at,a.display_score,a.passed,a.grade_label_snapshot,r.current_final_id,
 EXISTS(SELECT 1 FROM assessments d WHERE d.record_id=r.id AND d.status='draft' AND d.revision_number>1),
 (SELECT group_concat(label, ', ') FROM (SELECT x.number||':'||b.number||CASE WHEN b.id=e.id THEN '' ELSE '–'||y.number||':'||e.number END label FROM assessment_ranges g JOIN ayahs b ON b.id=g.start_ayah_id JOIN ayahs e ON e.id=g.end_ayah_id JOIN surahs x ON x.id=b.surah_id JOIN surahs y ON y.id=e.surah_id WHERE g.assessment_id=a.id AND kind='actual' ORDER BY sort_order))
 FROM assessments a JOIN assessment_records r ON r.id=a.record_id JOIN students s ON s.id=r.student_id
 WHERE (?1 IS NULL OR s.id=?1) AND (?2 IS NULL OR ?2=CASE WHEN a.status='final' AND r.voided_at IS NOT NULL THEN 'cancelled' ELSE a.status END) AND (?3 IS NULL OR a.id=?3)
 AND (?2 IS NOT NULL OR ?3 IS NOT NULL OR (a.status<>'superseded' AND NOT (a.status='cancelled' AND r.current_final_id IS NOT NULL)))
 AND (?4 IS NULL OR (a.assessed_at,a.id)<(SELECT assessed_at,id FROM assessments WHERE id=?4))
 AND (instr(lower(s.name),lower(?5))>0 OR instr(lower(s.code),lower(?5))>0 OR instr(lower(a.activity_name_snapshot),lower(?5))>0)
 ORDER BY a.assessed_at DESC,a.id DESC")?;
    let query = f.query.as_deref().unwrap_or_default().trim();
    let mut rows = stmt.query(params![f.student_id, f.status, only, f.cursor, query])?;
    let mut items = Vec::<Item>::new();
    while let Some(r) = rows.next()? {
        let assessed_at: String = r.get(8)?;
        let day = time::local_date(&assessed_at, &tz)?;
        if from.is_some_and(|d| day < d) || to.is_some_and(|d| day > d) {
            continue;
        }
        if items.len() == limit {
            return Ok(audit::Page {
                next_cursor: items.last().map(|i| i.assessment_id.clone()),
                items,
            });
        }
        items.push(Item {
            record_id: r.get(0)?,
            assessment_id: r.get(1)?,
            student: StudentRef {
                id: r.get(2)?,
                name: r.get(3)?,
                code: r.get(4)?,
            },
            activity_name: r.get(5)?,
            status: r.get(6)?,
            voided: r.get(7)?,
            assessed_at,
            display_score: r.get(9)?,
            passed: r.get(10)?,
            grade: r.get(11)?,
            current_final_id: r.get(12)?,
            has_draft_revision: r.get(13)?,
            actual_label: r.get(14)?,
        });
    }
    Ok(audit::Page {
        items,
        next_cursor: None,
    })
}
pub fn list(c: &Connection, f: Filter) -> Result<audit::Page<Item>> {
    items(c, f, None)
}
