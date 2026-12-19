use super::Draft;
use crate::{
    decimal,
    error::{CoreError, Result, invalid},
    scoring::{self, Method},
};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};

fn number(s: &str, path: &str) -> Result<Decimal> {
    let (whole, fraction) = s.split_once('.').map_or((s, None), |(a, b)| (a, Some(b)));
    let digits =
        |s: &str, max| !s.is_empty() && s.len() <= max && s.bytes().all(|b| b.is_ascii_digit());
    if !digits(whole, 8) || fraction.is_some_and(|f| !digits(f, 4)) {
        return Err(invalid(path));
    }
    decimal::parse(s, path)
}
fn name(s: &str, path: &str) -> Result<()> {
    if !(1..=160).contains(&s.trim().chars().count()) {
        return Err(invalid(path));
    }
    Ok(())
}
fn reject(field: &str, message: &str) -> CoreError {
    crate::validation::ValidationError::new(field, message).into()
}
fn bands_gap() -> CoreError {
    reject(
        "bands",
        "Rentang predikat harus bersambung dari 0 sampai 100 tanpa celah.",
    )
}
pub(super) fn validate(d: &Draft, publish: bool) -> Result<scoring::Rubric> {
    name(&d.name, "name")?;
    let pass_threshold = number(&d.pass_threshold, "passThreshold")?;
    let hundred = Decimal::ONE_HUNDRED;
    if publish && pass_threshold > hundred {
        return Err(invalid("passThreshold"));
    }
    if publish && d.criteria.is_empty() {
        return Err(reject("criteria", "Tambahkan minimal satu kriteria sebelum menerbitkan."));
    }
    if d.criteria.len() > 30 {
        return Err(invalid("criteria"));
    }
    let mut total = Decimal::ZERO;
    let mut criteria = vec![];
    let mut ids = HashSet::new();
    for (i, c) in d.criteria.iter().enumerate() {
        let p = format!("criteria.{i}");
        if c.id.trim().is_empty() || !ids.insert(&c.id) {
            return Err(invalid(&format!("{p}.id")));
        }
        name(&c.name, &format!("{p}.name"))?;
        if c.description
            .as_ref()
            .is_some_and(|s| s.chars().count() > 4000)
        {
            return Err(invalid(&format!("{p}.description")));
        }
        let min_score = number(&c.min_score, &format!("{p}.minScore"))?;
        let max_score = number(&c.max_score, &format!("{p}.maxScore"))?;
        let weight = number(&c.weight, &format!("{p}.weight"))?;
        let min_pass_normalized = c
            .min_pass_normalized
            .as_ref()
            .map(|s| number(s, &format!("{p}.minPassNormalized")))
            .transpose()?;
        if publish {
            if max_score <= min_score {
                return Err(reject(
                    &format!("{p}.maxScore"),
                    &format!("Nilai tertinggi {} harus lebih besar dari nilai terendahnya.", c.name.trim()),
                ));
            }
            if weight.is_zero() {
                return Err(reject(
                    &format!("{p}.weight"),
                    &format!("Bobot {} belum diisi.", c.name.trim()),
                ));
            }
            if min_pass_normalized.is_some_and(|v| v > hundred) {
                return Err(invalid(&format!("{p}.minPassNormalized")));
            }
        }
        total += weight;
        if c.rules.len() > 100 || (publish && c.method == Method::Direct && !c.rules.is_empty()) {
            return Err(invalid(&format!("{p}.rules")));
        }
        let mut rules = vec![];
        for (j, r) in c.rules.iter().enumerate() {
            let path = format!("{p}.rules.{j}");
            if r.id.trim().is_empty() || !ids.insert(&r.id) {
                return Err(invalid(&format!("{path}.id")));
            }
            name(&r.name, &format!("{path}.name"))?;
            if r.severity_label
                .as_ref()
                .is_some_and(|s| s.chars().count() > 80)
            {
                return Err(invalid(&format!("{path}.severityLabel")));
            }
            let field = format!("{path}.deductionPoints");
            let deduction_points = number(&r.deduction_points, &field)?;
            if publish && deduction_points.is_zero() {
                return Err(reject(
                    &field,
                    &format!("Potongan nilai untuk {} belum diisi.", r.name.trim()),
                ));
            }
            rules.push(scoring::MistakeRule {
                id: r.id.clone(),
                name: r.name.clone(),
                deduction_points,
            });
        }
        criteria.push(scoring::Criterion {
            id: c.id.clone(),
            name: c.name.clone(),
            method: c.method,
            min_score,
            max_score,
            weight,
            min_pass_normalized,
            rules,
        });
    }
    if publish && total != hundred {
        return Err(reject(
            "criteria",
            &format!("Jumlah bobot harus 100, sekarang {}.", total.normalize().to_string().replace('.', ",")),
        ));
    }
    if d.bands.len() > 30 {
        return Err(invalid("bands"));
    }
    let mut expected = Decimal::ZERO;
    let mut bands = vec![];
    for (i, b) in d.bands.iter().enumerate() {
        if b.id.trim().is_empty() || !ids.insert(&b.id) {
            return Err(invalid(&format!("bands.{i}.id")));
        }
        name(&b.label, &format!("bands.{i}.label"))?;
        let lower_bound = number(&b.lower_bound, &format!("bands.{i}.lowerBound"))?;
        let upper_bound = number(&b.upper_bound, &format!("bands.{i}.upperBound"))?;
        if publish
            && (lower_bound != expected || upper_bound <= lower_bound || upper_bound > hundred)
        {
            return Err(bands_gap());
        }
        expected = upper_bound;
        bands.push(scoring::GradeBand {
            label: b.label.clone(),
            lower_bound,
            upper_bound,
        });
    }
    if publish && !bands.is_empty() && expected != hundred {
        return Err(bands_gap());
    }
    Ok(scoring::Rubric {
        pass_threshold,
        criteria,
        bands,
    })
}

#[derive(Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Event {
    Penalty {
        id: String,
        criterion_id: String,
        rule_id: String,
        active: bool,
    },
    Note {
        id: String,
        active: bool,
    },
}
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ScoreInputDto {
    pub direct: BTreeMap<String, String>,
    pub overrides: BTreeMap<String, scoring::Override>,
    pub events: Vec<Event>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScoreResultDto {
    pub complete: bool,
    pub unrounded_score: Option<String>,
    pub display_score: Option<String>,
    pub passed: Option<bool>,
    pub grade: Option<String>,
    pub criteria: Vec<Item>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Item {
    pub id: String,
    pub name: String,
    pub method: Method,
    pub computed_raw: Option<String>,
    pub effective_raw: Option<String>,
    pub normalized: Option<String>,
    pub weighted: Option<String>,
    pub deductions: Vec<Deduction>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Deduction {
    pub event_id: String,
    pub rule_id: String,
    pub name: String,
    pub points: String,
}

impl From<scoring::ScoreResult> for ScoreResultDto {
    fn from(r: scoring::ScoreResult) -> Self {
        Self {
            complete: r.complete,
            unrounded_score: r.unrounded_score,
            display_score: r.display_score,
            passed: r.passed,
            grade: r.grade,
            criteria: r
                .criteria
                .into_iter()
                .map(|c| Item {
                    id: c.id,
                    name: c.name,
                    method: c.method,
                    computed_raw: c.computed_raw,
                    effective_raw: c.effective_raw,
                    normalized: c.normalized,
                    weighted: c.weighted,
                    deductions: c
                        .deductions
                        .into_iter()
                        .map(|d| Deduction {
                            event_id: d.event_id,
                            rule_id: d.rule_id,
                            name: d.name,
                            points: d.points.to_string(),
                        })
                        .collect(),
                })
                .collect(),
        }
    }
}
pub fn preview(d: &Draft, input: ScoreInputDto) -> Result<ScoreResultDto> {
    evaluate(d, input, scoring::Mode::Draft)
}
pub(crate) fn evaluate(
    d: &Draft,
    input: ScoreInputDto,
    mode: scoring::Mode,
) -> Result<ScoreResultDto> {
    let rubric = validate(d, true)?;
    if input.events.len() > 500 {
        return Err(invalid("events"));
    }
    for id in input.direct.keys() {
        if !rubric
            .criteria
            .iter()
            .any(|c| c.id == *id && c.method == Method::Direct)
        {
            return Err(invalid(&format!("direct.{id}")));
        }
    }
    for (id, v) in &input.overrides {
        let criterion = rubric
            .criteria
            .iter()
            .find(|c| c.id == *id)
            .ok_or_else(|| invalid(&format!("overrides.{id}")))?;
        if v.reason.trim().is_empty() || v.reason.chars().count() > 2000 {
            return Err(invalid(&format!("overrides.{id}.reason")));
        }
        let field = format!("overrides.{id}.raw");
        let raw = number(&v.raw, &field)?;
        if raw < criterion.min_score || raw > criterion.max_score {
            return Err(invalid(&field));
        }
    }
    let mut events = vec![];
    for (i, e) in input.events.into_iter().enumerate() {
        let (id, active, kind) = match e {
            Event::Penalty {
                id,
                criterion_id,
                rule_id,
                active,
            } => (
                id,
                active,
                scoring::EventKind::Penalty {
                    criterion_id,
                    rule_id,
                },
            ),
            Event::Note { id, active } => (id, active, scoring::EventKind::Note),
        };
        if id.trim().is_empty() || id.chars().count() > 64 {
            return Err(invalid(&format!("events.{i}.id")));
        }
        events.push(scoring::ScoringEvent { id, active, kind });
    }
    let scores = scoring::ScoreInput {
        direct: input.direct,
        overrides: input.overrides,
        events,
    };
    Ok(scoring::calculate(&rubric, &scores, mode)?.into())
}
