use super::*;
pub fn finalize(c: &mut Connection, id: &str, expected: i64) -> Result<AssessmentResult> {
    write(c, |tx| {
        let d = checked(tx, id, expected)?;
        if d.inputs.actual.is_empty() {
            return Err(invalid("actual"));
        }
        let now = time::now_utc();
        let result = drafts::score(&d, &d.inputs, Mode::Final)?;
        drafts::scores(tx, id, &d.inputs, &result)?;
        let previous = d.previous_final.as_ref().map(|p| &p.assessment_id);
        if let Some(old)=previous && tx.execute("UPDATE assessments SET status='superseded',updated_at=? WHERE id=? AND record_id=? AND status='final'",params![now,old,d.record_id])?!=1{return Err(state())}
        tx.execute("UPDATE assessments SET status='final',final_score=?1,display_score=?2,passed=?3,grade_label_snapshot=?4,assessed_at=?5,finalized_at=?5,updated_at=?5,lock_version=lock_version+1 WHERE id=?6",params![result.unrounded_score,result.display_score,result.passed,result.grade,now,id])?;
        if tx.execute("UPDATE assessment_records SET current_final_id=?,updated_at=? WHERE id=? AND current_final_id IS ? AND voided_at IS NULL",params![id,now,d.record_id,previous])?!=1{return Err(state())}
        audit::record(tx, "assessment_record", &d.record_id, "finalized", None)?;
        get(tx, id)
    })
}
pub fn cancel(c: &mut Connection, id: &str) -> Result<()> {
    write(c, |tx| {
        let d = work(tx, id)?.data;
        tx.execute(
            "UPDATE assessments SET status='cancelled',updated_at=? WHERE id=?",
            params![time::now_utc(), id],
        )?;
        audit::record(tx, "assessment_record", &d.record_id, "cancelled", None)
    })
}
fn current(tx: &Transaction, record: &str, reason: &str) -> Result<String> {
    if !(1..=4000).contains(&reason.trim().chars().count()) {
        return Err(invalid("reason"));
    }
    tx.query_row("SELECT a.id FROM assessment_records r LEFT JOIN assessments a ON a.id=r.current_final_id AND a.record_id=r.id AND a.status='final' AND r.voided_at IS NULL AND NOT EXISTS(SELECT 1 FROM assessments d WHERE d.record_id=r.id AND d.status='draft') WHERE r.id=?",[record],|r|r.get::<_,Option<String>>(0)).optional()?.ok_or(CoreError::NotFound)?.ok_or_else(state)
}
pub fn revise(c: &mut Connection, record: &str, reason: &str) -> Result<Id> {
    write(c, |tx| {
        let old = current(tx, record, reason)?;
        let mut d = get(tx, &old)?.data;
        let id = ids::new();
        let now = time::now_utc();
        tx.execute("INSERT INTO assessments(id,record_id,revision_number,previous_assessment_id,enrollment_id,activity_type_id,activity_name_snapshot,counts_toward_progress_snapshot,rubric_version_id,edition_id,status,assessed_at,revision_reason,created_at,updated_at)
 SELECT ?1,record_id,(SELECT MAX(revision_number)+1 FROM assessments WHERE record_id=?2),id,enrollment_id,activity_type_id,activity_name_snapshot,counts_toward_progress_snapshot,rubric_version_id,edition_id,'draft',?3,?4,?3,?3 FROM assessments WHERE id=?5",params![id,record,now,reason.trim(),old])?;
        d.id = id.clone();
        drafts::store_ranges(tx, &id, &d.edition.dataset, "planned", &d.planned, None)?;
        drafts::store(tx, &d, &d.inputs, &now)?;
        audit::record(
            tx,
            "assessment_record",
            record,
            "revised",
            Some(reason.trim()),
        )?;
        Ok(Id { id })
    })
}
pub fn void(c: &mut Connection, record: &str, reason: &str) -> Result<Item> {
    write(c, |tx| {
        let id = current(tx, record, reason)?;
        tx.execute(
            "UPDATE assessment_records SET voided_at=?1,void_reason=?2,updated_at=?1 WHERE id=?3",
            params![time::now_utc(), reason.trim(), record],
        )?;
        audit::record(
            tx,
            "assessment_record",
            record,
            "voided",
            Some(reason.trim()),
        )?;
        read::items(tx, Filter::default(), Some(&id))?
            .items
            .pop()
            .ok_or(CoreError::NotFound)
    })
}
