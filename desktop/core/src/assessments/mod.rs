mod drafts;
mod read;
mod revisions;
use crate::{
    audit,
    db::tx::write,
    error::{CoreError, Result, invalid},
    ids,
    quran::ranges::{self, AyahRange},
    rubrics::{self, ScoreResultDto},
    scoring::{Mode, Override},
    students, time,
};
pub use drafts::{create, save};
pub use read::{get, list, work};
pub use revisions::{cancel, finalize, revise, void};
use rusqlite::{Connection, OptionalExtension, Transaction, params};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Create {
    pub student_id: String,
    pub activity_type_id: String,
    pub rubric_version_id: String,
    pub enrollment_id: Option<String>,
    pub planned: Vec<AyahRange>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Created {
    pub id: String,
    pub record_id: String,
}
#[derive(Serialize)]
pub struct Id {
    pub id: String,
}
#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Annotation {
    pub client_event_id: String,
    pub ayah: String,
    pub word_id: Option<String>,
    pub kind: String,
    pub rule_id: Option<String>,
    pub note: Option<String>,
    pub active: bool,
}
#[derive(Clone, Deserialize, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Inputs {
    pub actual: Vec<AyahRange>,
    pub last_ayah: Option<String>,
    pub notes: Option<String>,
    pub direct: BTreeMap<String, String>,
    pub overrides: BTreeMap<String, Override>,
    pub annotations: Vec<Annotation>,
}
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Save {
    pub id: String,
    pub expected_revision: i64,
    #[serde(flatten)]
    pub inputs: Inputs,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    pub lock_version: i64,
    pub preview: ScoreResultDto,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity {
    pub id: String,
    pub name: String,
    pub counts_toward_progress: bool,
}
#[derive(Serialize)]
pub struct Edition {
    pub id: String,
    pub name: String,
    pub attribution: String,
    #[serde(skip)]
    dataset: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Previous {
    pub assessment_id: String,
    pub display_score: Option<String>,
    pub passed: Option<bool>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Data {
    pub id: String,
    pub record_id: String,
    pub revision: i64,
    pub student: students::Student,
    pub activity: Activity,
    pub rubric: rubrics::Version,
    pub edition: Edition,
    pub planned: Vec<AyahRange>,
    #[serde(flatten)]
    pub inputs: Inputs,
    pub previous_final: Option<Previous>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Work {
    #[serde(flatten)]
    pub data: Data,
    pub lock_version: i64,
    pub status: String,
    pub preview: ScoreResultDto,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssessmentResult {
    #[serde(flatten)]
    pub data: Data,
    pub status: String,
    pub result: ScoreResultDto,
    pub finalized_at: String,
    pub voided: bool,
    pub void_reason: Option<String>,
    pub revision_reason: Option<String>,
}
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Filter {
    pub student_id: Option<String>,
    /// Nama atau kode santri, atau nama kegiatan.
    pub query: Option<String>,
    pub status: Option<String>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub cursor: Option<String>,
    pub limit: Option<usize>,
}
#[derive(Serialize)]
pub struct StudentRef {
    pub id: String,
    pub name: String,
    pub code: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub record_id: String,
    pub assessment_id: String,
    pub student: StudentRef,
    pub activity_name: String,
    pub status: String,
    pub voided: bool,
    pub assessed_at: String,
    pub actual_label: Option<String>,
    pub display_score: Option<String>,
    pub passed: Option<bool>,
    pub grade: Option<String>,
    pub current_final_id: Option<String>,
    pub has_draft_revision: bool,
}
fn state() -> CoreError {
    CoreError::InvalidState("Status penilaian tidak mengizinkan tindakan ini.".into())
}
fn checked(c: &Connection, id: &str, expected: i64) -> Result<Data> {
    let w = work(c, id)?;
    if expected != w.lock_version {
        return Err(CoreError::Conflict {
            current: serde_json::to_value(w)?,
        });
    }
    Ok(w.data)
}
