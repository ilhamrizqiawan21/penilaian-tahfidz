use super::*;
use std::collections::HashSet;
struct Point {
    id: String,
    order: i32,
}
fn point(c: &Connection, dataset: &str, key: &str, path: &str) -> Result<Point> {
    let (s, a) = key.split_once(':').ok_or_else(|| invalid(path))?;
    let s: i32 = s.parse().map_err(|_| invalid(path))?;
    let a: i32 = a.parse().map_err(|_| invalid(path))?;
    if format!("{s}:{a}") != key {
        return Err(invalid(path));
    }
    c.prepare_cached("SELECT a.id,a.global_order FROM surahs s JOIN ayahs a ON a.surah_id=s.id WHERE s.dataset_id=?1 AND a.dataset_id=?1 AND s.number=?2 AND a.number=?3")?
 .query_row(params![dataset,s,a],|r|Ok(Point{id:r.get(0)?,order:r.get(1)?})).optional()?.ok_or_else(||invalid(path))
}
type Bounds = Vec<(i32, i32)>;
fn covered(bounds: &Bounds, a: i32, b: i32) -> bool {
    bounds.iter().any(|&(start, end)| start <= a && end >= b)
}
pub(super) fn store_ranges(
    tx: &Transaction,
    id: &str,
    dataset: &str,
    kind: &str,
    values: &[AyahRange],
    bounds: Option<&Bounds>,
) -> Result<Bounds> {
    if values.len() > 100 || kind == "planned" && values.is_empty() {
        return Err(invalid(kind));
    }
    let mut spans = vec![];
    for (i, v) in values.iter().enumerate() {
        let a = point(tx, dataset, &v.start, kind)?;
        let b = point(tx, dataset, &v.end, kind)?;
        if a.order > b.order || bounds.is_some_and(|u| !covered(u, a.order, b.order)) {
            return Err(invalid(kind));
        }
        tx.execute("INSERT INTO assessment_ranges(id,assessment_id,kind,start_ayah_id,end_ayah_id,sort_order) VALUES(?,?,?,?,?,?)",params![ids::new(),id,kind,a.id,b.id,i as i64])?;
        spans.push((a.order, b.order));
    }
    Ok(ranges::union(spans))
}
fn targets(tx: &Transaction, v: &Create, dataset: &str) -> Result<Option<Bounds>> {
    let Some(e) = &v.enrollment_id else {
        return Ok(None);
    };
    let spans=tx.prepare("SELECT a.global_order,b.global_order FROM enrollments e JOIN program_versions p ON p.id=e.program_version_id AND p.program_id=e.program_id JOIN program_ranges g ON g.program_version_id=p.id JOIN ayahs a ON a.id=g.start_ayah_id JOIN ayahs b ON b.id=g.end_ayah_id WHERE e.id=? AND e.student_id=? AND e.ended_at IS NULL AND p.dataset_id=?")?
 .query_map(params![e,v.student_id,dataset],|r|Ok((r.get(0)?,r.get(1)?)))?.collect::<rusqlite::Result<Vec<_>>>()?;
    if spans.is_empty() {
        return Err(invalid("enrollmentId"));
    }
    Ok(Some(ranges::union(spans)))
}
pub fn create(c: &mut Connection, v: Create) -> Result<Created> {
    write(c, |tx| {
        let (edition,dataset):(String,String)=tx.query_row("SELECT e.id,e.dataset_id FROM mushaf_editions e JOIN quran_datasets d ON d.id=e.dataset_id WHERE e.status='active' AND d.validation_status='active'",[],|r|Ok((r.get(0)?,r.get(1)?))).optional()?.ok_or(CoreError::QuranNotReady)?;
        tx.query_row(
            "SELECT 1 FROM students WHERE id=? AND archived_at IS NULL",
            [&v.student_id],
            |_| Ok(()),
        )
        .optional()?
        .ok_or_else(|| invalid("studentId"))?;
        let (name,counts):(String,bool)=tx.query_row("SELECT name,counts_toward_progress FROM activity_types WHERE id=? AND archived_at IS NULL",[&v.activity_type_id],|r|Ok((r.get(0)?,r.get(1)?))).optional()?.ok_or_else(||invalid("activityTypeId"))?;
        let rid:String=tx.query_row("SELECT r.id FROM rubrics r JOIN rubric_versions v ON v.rubric_id=r.id WHERE v.id=? AND r.archived_at IS NULL",[&v.rubric_version_id],|r|r.get(0)).optional()?.ok_or_else(||invalid("rubricVersionId"))?;
        if rubrics::version(tx, &rid, &v.rubric_version_id)?.status != "published" {
            return Err(invalid("rubricVersionId"));
        }
        let bounds = targets(tx, &v, &dataset)?;
        let record_id = ids::new();
        let id = ids::new();
        let now = time::now_utc();
        tx.execute("INSERT INTO assessment_records(id,student_id,created_at,updated_at) VALUES(?1,?2,?3,?3)",params![record_id,v.student_id,now])?;
        tx.execute("INSERT INTO assessments(id,record_id,revision_number,enrollment_id,activity_type_id,activity_name_snapshot,counts_toward_progress_snapshot,rubric_version_id,edition_id,status,assessed_at,created_at,updated_at) VALUES(?1,?2,1,?3,?4,?5,?6,?7,?8,'draft',?9,?9,?9)",params![id,record_id,v.enrollment_id,v.activity_type_id,name,counts,v.rubric_version_id,edition,now])?;
        store_ranges(tx, &id, &dataset, "planned", &v.planned, bounds.as_ref())?;
        audit::record(tx, "assessment_record", &record_id, "created", None)?;
        Ok(Created { id, record_id })
    })
}
pub(super) fn score(d: &Data, v: &Inputs, mode: Mode) -> Result<ScoreResultDto> {
    let mut events = vec![];
    for a in &v.annotations {
        if !a.active {
            continue;
        }
        let id = a.client_event_id.clone();
        events.push(match (a.kind.as_str(), &a.rule_id) {
            ("note", None) => rubrics::Event::Note { id, active: true },
            ("penalty", Some(rule)) => {
                let criterion = d
                    .rubric
                    .draft
                    .criteria
                    .iter()
                    .find(|c| c.rules.iter().any(|r| r.id == *rule))
                    .ok_or_else(|| invalid(&format!("annotations.{id}")))?;
                rubrics::Event::Penalty {
                    id,
                    criterion_id: criterion.id.clone(),
                    rule_id: rule.clone(),
                    active: true,
                }
            }
            _ => return Err(invalid(&format!("annotations.{id}"))),
        });
    }
    rubrics::evaluate(
        &d.rubric.draft,
        rubrics::ScoreInputDto {
            events,
            direct: v.direct.clone(),
            overrides: v.overrides.clone(),
        },
        mode,
    )
}
pub(super) fn scores(
    tx: &Transaction,
    id: &str,
    v: &Inputs,
    result: &ScoreResultDto,
) -> Result<()> {
    for item in &result.criteria {
        let o = v.overrides.get(&item.id);
        tx.execute("INSERT INTO criterion_scores(id,assessment_id,criterion_id,direct_input,computed_raw,override_raw,override_reason,normalized_score,weighted_score)
 VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(assessment_id,criterion_id) DO UPDATE SET direct_input=excluded.direct_input,computed_raw=excluded.computed_raw,override_raw=excluded.override_raw,override_reason=excluded.override_reason,normalized_score=excluded.normalized_score,weighted_score=excluded.weighted_score",
 params![ids::new(),id,item.id,v.direct.get(&item.id),item.computed_raw,o.map(|x|&x.raw),o.map(|x|&x.reason),item.normalized,item.weighted])?;
    }
    Ok(())
}
fn annotations(tx: &Transaction, d: &Data, v: &Inputs, actual: &Bounds, now: &str) -> Result<()> {
    let mut seen = HashSet::new();
    for a in &v.annotations {
        let key = &a.client_event_id;
        let path = format!("annotations.{key}");
        let p = point(tx, &d.edition.dataset, &a.ayah, &path)?;
        if !seen.insert(key)
            || key.trim().is_empty()
            || key.chars().count() > 64
            || a.note.as_ref().is_some_and(|n| n.chars().count() > 4000)
            || a.active && !covered(actual, p.order, p.order)
        {
            return Err(invalid(&path));
        }
        match (&a.rule_id, a.kind.as_str()) {
            (None, "note") => {}
            (Some(rule), "penalty")
                if d.rubric
                    .draft
                    .criteria
                    .iter()
                    .any(|c| c.rules.iter().any(|r| r.id == *rule)) => {}
            _ => return Err(invalid(&path)),
        }
        if let Some(word) = &a.word_id {
            tx.query_row(
                "SELECT 1 FROM edition_words WHERE id=? AND edition_id=? AND ayah_id=? AND token_kind='word'",
                params![word, d.edition.id, p.id],
                |_| Ok(()),
            )
            .optional()?
            .ok_or_else(|| invalid(&path))?;
        }
        let changed=tx.execute("INSERT INTO annotations(id,assessment_id,client_event_id,ayah_id,edition_word_id,kind,mistake_rule_id,note,retracted_at,created_at,updated_at)
 VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?10)
 ON CONFLICT(assessment_id,client_event_id) DO UPDATE SET note=excluded.note,retracted_at=coalesce(annotations.retracted_at,excluded.retracted_at),updated_at=excluded.updated_at
 WHERE annotations.ayah_id=excluded.ayah_id AND annotations.edition_word_id IS excluded.edition_word_id AND annotations.kind=excluded.kind AND annotations.mistake_rule_id IS excluded.mistake_rule_id AND (annotations.retracted_at IS NULL OR excluded.retracted_at IS NOT NULL)",
 params![ids::new(),d.id,key,p.id,a.word_id,a.kind,a.rule_id,a.note,(!a.active).then_some(now),now])?;
        if changed == 0 {
            return Err(state());
        }
    }
    for old in &d.inputs.annotations {
        if old.active && !seen.contains(&old.client_event_id) {
            tx.execute("UPDATE annotations SET retracted_at=?1,updated_at=?1 WHERE assessment_id=?2 AND client_event_id=?3",params![now,d.id,old.client_event_id])?;
        }
    }
    Ok(())
}
pub(super) fn store(tx: &Transaction, d: &Data, v: &Inputs, now: &str) -> Result<ScoreResultDto> {
    if v.notes.as_ref().is_some_and(|n| n.chars().count() > 4000) {
        return Err(invalid("notes"));
    }
    let dataset = &d.edition.dataset;
    let last = v
        .last_ayah
        .as_ref()
        .map(|k| point(tx, dataset, k, "lastAyah"))
        .transpose()?
        .map(|p| p.id);
    let spans=tx.prepare("SELECT a.global_order,b.global_order FROM assessment_ranges g JOIN ayahs a ON a.id=g.start_ayah_id JOIN ayahs b ON b.id=g.end_ayah_id WHERE assessment_id=? AND kind='planned'")?.query_map([&d.id],|r|Ok((r.get(0)?,r.get(1)?)))?.collect::<rusqlite::Result<_>>()?;
    tx.execute(
        "DELETE FROM assessment_ranges WHERE assessment_id=? AND kind='actual'",
        [&d.id],
    )?;
    let bounds = store_ranges(
        tx,
        &d.id,
        dataset,
        "actual",
        &v.actual,
        Some(&ranges::union(spans)),
    )?;
    annotations(tx, d, v, &bounds, now)?;
    let preview = score(d, v, Mode::Draft)?;
    scores(tx, &d.id, v, &preview)?;
    tx.execute(
        "UPDATE assessments SET notes=?,last_ayah_id=?,updated_at=? WHERE id=? AND status='draft'",
        params![v.notes, last, now, d.id],
    )?;
    Ok(preview)
}
pub fn save(c: &mut Connection, s: Save) -> Result<Saved> {
    write(c, |tx| {
        let d = checked(tx, &s.id, s.expected_revision)?;
        if s.inputs.annotations.len() > 500 {
            return Err(invalid("annotations"));
        }
        let preview = store(tx, &d, &s.inputs, &time::now_utc())?;
        tx.execute(
            "UPDATE assessments SET lock_version=lock_version+1 WHERE id=?",
            [&s.id],
        )?;
        Ok(Saved {
            lock_version: s.expected_revision + 1,
            preview,
        })
    })
}
