//! Mesin nilai gabungan CAP-04 (docs/PRD.md). Port dari `app/Services/ScoreCalculator.php`.
//!
//! Aritmetika meniru bcmath skala 12: setiap hasil kali dan bagi dipotong (bukan dibulatkan)
//! pada 12 desimal, sehingga angka yang tersimpan identik dengan versi PHP.

use std::collections::{BTreeMap, HashMap};

use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};

use crate::validation::ValidationError;

/// Presisi perhitungan, sama dengan `ScoreCalculator::SCALE` di PHP.
const SCALE: u32 = 12;
/// Desimal yang disimpan dan ditampilkan untuk nilai per kriteria.
const STORED_SCALE: u32 = 8;
/// Desimal tampilan nilai akhir.
const DISPLAY_SCALE: u32 = 2;
/// Batas format input guru: maksimal 8 digit bulat dan 4 desimal.
const MAX_INTEGER_DIGITS: usize = 8;
const MAX_FRACTION_DIGITS: usize = 4;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Method {
    Direct,
    Deduction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MistakeRule {
    pub id: String,
    pub name: String,
    pub deduction_points: Decimal,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Criterion {
    pub id: String,
    pub name: String,
    pub method: Method,
    pub min_score: Decimal,
    pub max_score: Decimal,
    pub min_pass_normalized: Option<Decimal>,
    pub rules: Vec<MistakeRule>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GradeBand {
    pub label: String,
    pub lower_bound: Decimal,
    pub upper_bound: Decimal,
}

/// Versi rubrik yang sudah terbit, dibaca dari database.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Rubric {
    pub pass_threshold: Decimal,
    pub criteria: Vec<Criterion>,
    pub bands: Vec<GradeBand>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum EventKind {
    Penalty { criterion_id: String, rule_id: String },
    Note,
}

/// Kejadian dari lembar penilaian. `id` stabil dari klien agar retry tidak memotong dua kali.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScoringEvent {
    pub id: String,
    #[serde(flatten)]
    pub kind: EventKind,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Override {
    pub raw: String,
    pub reason: String,
}

/// Masukan guru. Nilai berupa teks agar format dapat divalidasi persis seperti versi web.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ScoreInput {
    pub direct: BTreeMap<String, String>,
    pub overrides: BTreeMap<String, Override>,
    pub events: Vec<ScoringEvent>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    /// Draf boleh belum lengkap.
    Draft,
    /// Finalisasi: semua nilai langsung wajib terisi.
    Final,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Deduction {
    pub event_id: String,
    pub rule_id: String,
    pub name: String,
    pub points: Decimal,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CriterionResult {
    pub id: String,
    pub name: String,
    pub method: Method,
    pub computed_raw: Option<String>,
    pub effective_raw: Option<String>,
    pub normalized: Option<String>,
    pub deductions: Vec<Deduction>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ScoreResult {
    pub complete: bool,
    pub unrounded_score: Option<String>,
    pub display_score: Option<String>,
    /// Lulus diputuskan dari nilai sebelum pembulatan.
    pub passed: Option<bool>,
    pub grade: Option<String>,
    pub criteria: Vec<CriterionResult>,
}

pub fn calculate(rubric: &Rubric, input: &ScoreInput, mode: Mode) -> Result<ScoreResult, ValidationError> {
    let mut deductions = collect_deductions(&input.events, &rubric.criteria)?;
    let mut items = Vec::with_capacity(rubric.criteria.len());
    let mut direct_total = Decimal::ZERO;
    let mut direct_count = 0_u32;
    let mut deducted = Decimal::ZERO;
    let mut complete = true;
    let mut criteria_passed = true;

    for criterion in &rubric.criteria {
        let own = deductions.remove(criterion.id.as_str()).unwrap_or_default();
        let Some(raw) = computed_raw(criterion, input, &own, mode)? else {
            complete = false;
            items.push(empty_item(criterion));
            continue;
        };
        let effective = effective_raw(criterion, input, raw)?;
        let normalized = div(
            mul(effective - criterion.min_score, Decimal::ONE_HUNDRED),
            criterion.max_score - criterion.min_score,
        );
        match criterion.method {
            Method::Direct => {
                direct_total += normalized;
                direct_count += 1;
            }
            Method::Deduction => deducted += criterion.max_score - effective,
        }
        if criterion.min_pass_normalized.is_some_and(|threshold| normalized < threshold) {
            criteria_passed = false;
        }
        items.push(CriterionResult {
            id: criterion.id.clone(),
            name: criterion.name.clone(),
            method: criterion.method,
            computed_raw: Some(fixed(raw)),
            effective_raw: Some(fixed(effective)),
            normalized: Some(fixed(normalized)),
            deductions: own,
        });
    }

    if !complete {
        return Ok(ScoreResult {
            complete: false,
            unrounded_score: None,
            display_score: None,
            passed: None,
            grade: None,
            criteria: items,
        });
    }

    // Nilai dasar 100, atau rata-rata nilai langsung bila ada; potongan mengurangi apa adanya
    let base = if direct_count == 0 { Decimal::ONE_HUNDRED } else { div(direct_total, Decimal::from(direct_count)) };
    let total = (base - deducted).max(Decimal::ZERO);

    Ok(ScoreResult {
        complete: true,
        unrounded_score: Some(fixed(total)),
        display_score: Some(display(total)),
        passed: Some(criteria_passed && total >= rubric.pass_threshold),
        grade: grade_for(total, &rubric.bands),
        criteria: items,
    })
}

/// Nilai mentah hasil hitung. `None` berarti nilai langsung belum diisi pada draf.
fn computed_raw(criterion: &Criterion, input: &ScoreInput, own: &[Deduction], mode: Mode) -> Result<Option<Decimal>, ValidationError> {
    match criterion.method {
        Method::Direct => {
            let field = format!("direct.{}", criterion.id);
            match input.direct.get(&criterion.id).filter(|value| !value.is_empty()) {
                Some(value) => parse_in_range(value, criterion, &field).map(Some),
                None if mode == Mode::Final => Err(ValidationError::new(field, "Isi nilai ini sebelum menyimpan hasil.")),
                None => Ok(None),
            }
        }
        Method::Deduction => {
            let sum: Decimal = own.iter().map(|d| d.points).sum();
            Ok(Some((criterion.max_score - sum).max(criterion.min_score)))
        }
    }
}

fn effective_raw(criterion: &Criterion, input: &ScoreInput, raw: Decimal) -> Result<Decimal, ValidationError> {
    let Some(over) = input.overrides.get(&criterion.id) else {
        return Ok(raw);
    };
    if over.reason.trim().is_empty() {
        return Err(ValidationError::new(format!("overrides.{}.reason", criterion.id), "Alasan mengubah nilai wajib diisi."));
    }
    parse_in_range(&over.raw, criterion, &format!("overrides.{}.raw", criterion.id))
}

fn empty_item(criterion: &Criterion) -> CriterionResult {
    CriterionResult {
        id: criterion.id.clone(),
        name: criterion.name.clone(),
        method: criterion.method,
        computed_raw: None,
        effective_raw: None,
        normalized: None,
        deductions: Vec::new(),
    }
}

/// Mengelompokkan potongan aktif per kriteria. Kejadian dengan ID sama dihitung sekali,
/// tetapi ditolak bila isinya berbeda.
fn collect_deductions(events: &[ScoringEvent], criteria: &[Criterion]) -> Result<HashMap<String, Vec<Deduction>>, ValidationError> {
    let rules: HashMap<&str, (&str, &MistakeRule)> = criteria
        .iter()
        .flat_map(|c| c.rules.iter().map(move |r| (r.id.as_str(), (c.id.as_str(), r))))
        .collect();
    let mut seen: HashMap<&str, &ScoringEvent> = HashMap::new();
    let mut result: HashMap<String, Vec<Deduction>> = HashMap::new();

    for event in events {
        if event.id.is_empty() {
            return Err(ValidationError::new("events", "Tanda kesalahan tidak lengkap. Hapus lalu tandai ulang."));
        }
        if let Some(previous) = seen.get(event.id.as_str()) {
            if *previous != event {
                return Err(ValidationError::new("events", "Ada tanda kesalahan yang tercatat ganda. Hapus lalu tandai ulang."));
            }
            continue;
        }
        seen.insert(event.id.as_str(), event);
        let EventKind::Penalty { criterion_id, rule_id } = &event.kind else { continue };
        if !event.active {
            continue;
        }
        let Some((owner, rule)) = rules.get(rule_id.as_str()).filter(|(owner, _)| owner == criterion_id) else {
            return Err(ValidationError::new("events", "Jenis kesalahan ini tidak ada di kriteria nilai yang dipakai."));
        };
        result.entry((*owner).to_string()).or_default().push(Deduction {
            event_id: event.id.clone(),
            rule_id: rule.id.clone(),
            name: rule.name.clone(),
            points: rule.deduction_points,
        });
    }
    Ok(result)
}

/// Predikat dari nilai sebelum pembulatan; interval [bawah, atas), interval terakhir mencakup batas atas.
fn grade_for(total: Decimal, bands: &[GradeBand]) -> Option<String> {
    let last = bands.len().checked_sub(1)?;
    bands
        .iter()
        .enumerate()
        .find(|(index, band)| total >= band.lower_bound && (total < band.upper_bound || (*index == last && total == band.upper_bound)))
        .map(|(_, band)| band.label.clone())
}

fn parse_in_range(value: &str, criterion: &Criterion, field: &str) -> Result<Decimal, ValidationError> {
    let error = || ValidationError::new(field, "Nilai di luar rentang kriteria ini.");
    if !is_plain_decimal(value) {
        return Err(error());
    }
    let parsed: Decimal = value.parse().map_err(|_| error())?;
    if parsed < criterion.min_score || parsed > criterion.max_score {
        return Err(error());
    }
    Ok(parsed)
}

/// Setara regex PHP `^\d{1,8}(?:\.\d{1,4})?$`.
fn is_plain_decimal(value: &str) -> bool {
    let (integer, fraction) = match value.split_once('.') {
        Some((i, f)) => (i, Some(f)),
        None => (value, None),
    };
    let digits = |s: &str, max: usize| (1..=max).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_digit());
    digits(integer, MAX_INTEGER_DIGITS) && fraction.is_none_or(|f| digits(f, MAX_FRACTION_DIGITS))
}

fn mul(a: Decimal, b: Decimal) -> Decimal {
    (a * b).trunc_with_scale(SCALE)
}

fn div(a: Decimal, b: Decimal) -> Decimal {
    (a / b).trunc_with_scale(SCALE)
}

/// Setara `bcadd($value, '0', 8)`: dipotong dan diisi nol hingga 8 desimal.
fn fixed(value: Decimal) -> String {
    pad(value.trunc_with_scale(STORED_SCALE), STORED_SCALE)
}

/// Setara `bcadd($total, '0.005', 2)`: round-half-up untuk nilai non-negatif.
fn display(total: Decimal) -> String {
    pad((total + Decimal::new(5, 3)).trunc_with_scale(DISPLAY_SCALE), DISPLAY_SCALE)
}

fn pad(mut value: Decimal, scale: u32) -> String {
    value.rescale(scale);
    value.to_string()
}
