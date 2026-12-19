//! Port dari tests/Unit/ScoreCalculatorTest.php dan contoh wajib CAP-04 (docs/PRD.md).
//! Angka yang diharapkan sama persis dengan versi PHP (bcmath).

use std::collections::BTreeMap;

use rust_decimal_macros::dec;
use tahfidz_core::scoring::{
    calculate, Criterion, EventKind, GradeBand, Method, MistakeRule, Mode, Override, Rubric,
    ScoreInput, ScoringEvent,
};
use tahfidz_core::validation::ValidationError;

fn rule(id: &str, name: &str, points: rust_decimal::Decimal) -> MistakeRule {
    MistakeRule { id: id.into(), name: name.into(), deduction_points: points }
}

fn rubric() -> Rubric {
    Rubric {
        pass_threshold: dec!(80),
        criteria: vec![
            Criterion {
                id: "fluency".into(), name: "Kelancaran".into(), method: Method::Deduction,
                min_score: dec!(0), max_score: dec!(100), min_pass_normalized: None,
                rules: vec![rule("pause", "Terhenti", dec!(5))],
            },
            Criterion {
                id: "tajwid".into(), name: "Tajwid".into(), method: Method::Deduction,
                min_score: dec!(0), max_score: dec!(100), min_pass_normalized: Some(dec!(85)),
                rules: vec![rule("makhraj", "Makhraj", dec!(20))],
            },
            Criterion {
                id: "fashahah".into(), name: "Fashahah".into(), method: Method::Direct,
                min_score: dec!(0), max_score: dec!(100), min_pass_normalized: None,
                rules: vec![],
            },
        ],
        bands: vec![
            GradeBand { label: "Perlu latihan".into(), lower_bound: dec!(0), upper_bound: dec!(80) },
            GradeBand { label: "Baik".into(), lower_bound: dec!(80), upper_bound: dec!(100) },
        ],
    }
}

fn single_criterion(method: Method, min: rust_decimal::Decimal, max: rust_decimal::Decimal, rules: Vec<MistakeRule>) -> Rubric {
    Rubric {
        pass_threshold: dec!(80),
        criteria: vec![Criterion {
            id: "direct".into(), name: "Langsung".into(), method,
            min_score: min, max_score: max, min_pass_normalized: None, rules,
        }],
        bands: vec![],
    }
}

fn penalty(id: &str, criterion: &str, rule: &str, active: bool) -> ScoringEvent {
    ScoringEvent {
        id: id.into(),
        kind: EventKind::Penalty { criterion_id: criterion.into(), rule_id: rule.into() },
        active,
    }
}

fn note(id: &str) -> ScoringEvent {
    ScoringEvent { id: id.into(), kind: EventKind::Note, active: true }
}

fn direct(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
    pairs.iter().map(|(k, v)| ((*k).into(), (*v).into())).collect()
}

fn input(direct_values: &[(&str, &str)], events: Vec<ScoringEvent>) -> ScoreInput {
    ScoreInput { direct: direct(direct_values), overrides: BTreeMap::new(), events }
}

fn field_of(err: ValidationError) -> String {
    err.field
}

#[test]
fn cap04_example_and_criterion_threshold() {
    let result = calculate(&rubric(), &input(&[("fashahah", "85")], vec![
        penalty("p1", "fluency", "pause", true),
        penalty("p2", "fluency", "pause", true),
        penalty("m1", "tajwid", "makhraj", true),
        note("note"),
        penalty("undone", "tajwid", "makhraj", false),
    ]), Mode::Final).unwrap();

    assert_eq!(result.display_score.as_deref(), Some("55.00"));
    assert_eq!(result.unrounded_score.as_deref(), Some("55.00000000"));
    assert_eq!(result.criteria[0].computed_raw.as_deref(), Some("90.00000000"));
    assert_eq!(result.criteria[1].computed_raw.as_deref(), Some("80.00000000"));
    assert_eq!(result.criteria[2].normalized.as_deref(), Some("85.00000000"));
    assert_eq!(result.passed, Some(false), "tajwid 80 < ambang kriteria 85");
    assert_eq!(result.grade.as_deref(), Some("Perlu latihan"));
    assert_eq!(result.criteria[0].deductions.len(), 2);
    assert_eq!(result.criteria[1].deductions.len(), 1);
    assert_eq!(result.criteria[1].deductions[0].event_id, "m1");
    assert_eq!(result.criteria[1].deductions[0].points, dec!(20));
}

#[test]
fn direct_scale_one_to_five_normalizes_to_75() {
    let rubric = single_criterion(Method::Direct, dec!(1), dec!(5), vec![]);

    let result = calculate(&rubric, &input(&[("direct", "4")], vec![]), Mode::Final).unwrap();

    assert_eq!(result.display_score.as_deref(), Some("75.00"));
}

#[test]
fn deduction_never_goes_below_minimum() {
    let rubric = single_criterion(Method::Deduction, dec!(0), dec!(100), vec![rule("large", "Potongan besar", dec!(120))]);

    let result = calculate(&rubric, &input(&[], vec![penalty("one", "direct", "large", true)]), Mode::Final).unwrap();

    assert_eq!(result.criteria[0].computed_raw.as_deref(), Some("0.00000000"));
}

#[test]
fn pass_decision_uses_unrounded_score() {
    let rubric = single_criterion(Method::Direct, dec!(0), dec!(100), vec![]);

    let result = calculate(&rubric, &input(&[("direct", "79.999")], vec![]), Mode::Final).unwrap();

    assert_eq!(result.display_score.as_deref(), Some("80.00"));
    assert_eq!(result.passed, Some(false));
    assert_eq!(result.grade, None);
}

#[test]
fn override_keeps_computed_raw_and_changes_effective_raw() {
    let rubric = single_criterion(Method::Direct, dec!(0), dec!(100), vec![]);
    let mut overrides = BTreeMap::new();
    overrides.insert("direct".to_string(), Override { raw: "90".into(), reason: "Penyesuaian setelah review".into() });
    let score_input = ScoreInput { direct: direct(&[("direct", "50")]), overrides, events: vec![] };

    let result = calculate(&rubric, &score_input, Mode::Final).unwrap();

    assert_eq!(result.criteria[0].computed_raw.as_deref(), Some("50.00000000"));
    assert_eq!(result.criteria[0].effective_raw.as_deref(), Some("90.00000000"));
    assert_eq!(result.passed, Some(true));
}

#[test]
fn draft_may_be_incomplete() {
    let result = calculate(&rubric(), &input(&[], vec![]), Mode::Draft).unwrap();

    assert!(!result.complete);
    assert_eq!(result.display_score, None);
    assert_eq!(result.passed, None);
    assert_eq!(result.criteria[2].computed_raw, None);
}

#[test]
fn final_requires_every_direct_value() {
    let err = calculate(&rubric(), &input(&[], vec![]), Mode::Final).unwrap_err();

    assert_eq!(field_of(err), "direct.fashahah");
}

#[test]
fn override_requires_reason() {
    let mut overrides = BTreeMap::new();
    overrides.insert("fashahah".to_string(), Override { raw: "90".into(), reason: "  ".into() });
    let score_input = ScoreInput { direct: direct(&[("fashahah", "85")]), overrides, events: vec![] };

    let err = calculate(&rubric(), &score_input, Mode::Final).unwrap_err();

    assert_eq!(field_of(err), "overrides.fashahah.reason");
}

#[test]
fn direct_value_outside_scale_or_badly_formatted_is_rejected() {
    for bad in ["101", "-1", "abc", "85.12345", "1e2", ""] {
        let result = calculate(&rubric(), &input(&[("fashahah", bad)], vec![]), Mode::Final);
        let field = result.err().map(field_of);
        assert_eq!(field.as_deref(), Some("direct.fashahah"), "input {bad:?} harus ditolak");
    }
}

#[test]
fn retried_event_with_same_id_counts_once() {
    let event = penalty("same", "fluency", "pause", true);

    let result = calculate(&rubric(), &input(&[("fashahah", "85")], vec![event.clone(), event]), Mode::Final).unwrap();

    assert_eq!(result.criteria[0].computed_raw.as_deref(), Some("95.00000000"));
}

#[test]
fn event_pointing_to_rule_of_other_criterion_is_rejected() {
    let err = calculate(&rubric(), &input(&[("fashahah", "85")], vec![penalty("bad", "tajwid", "pause", true)]), Mode::Final).unwrap_err();

    assert_eq!(field_of(err), "events");
}

#[test]
fn same_event_id_with_different_content_is_rejected() {
    let events = vec![penalty("same", "fluency", "pause", true), penalty("same", "fluency", "pause", false)];

    let err = calculate(&rubric(), &input(&[("fashahah", "85")], events), Mode::Final).unwrap_err();

    assert_eq!(field_of(err), "events");
}

#[test]
fn empty_event_id_is_rejected() {
    let err = calculate(&rubric(), &input(&[("fashahah", "85")], vec![penalty("", "fluency", "pause", true)]), Mode::Final).unwrap_err();

    assert_eq!(field_of(err), "events");
}

#[test]
fn last_band_includes_upper_bound() {
    let rubric = Rubric {
        bands: vec![
            GradeBand { label: "Cukup".into(), lower_bound: dec!(0), upper_bound: dec!(90) },
            GradeBand { label: "Mumtaz".into(), lower_bound: dec!(90), upper_bound: dec!(100) },
        ],
        ..single_criterion(Method::Direct, dec!(0), dec!(100), vec![])
    };

    let result = calculate(&rubric, &input(&[("direct", "100")], vec![]), Mode::Final).unwrap();

    assert_eq!(result.grade.as_deref(), Some("Mumtaz"));
}

#[test]
fn repeating_fraction_is_truncated_like_bcmath() {
    // 1/3 dari skala 0–3: bcmath skala 12 memotong 33.333333333333, ditampilkan 8 desimal.
    let rubric = single_criterion(Method::Direct, dec!(0), dec!(3), vec![]);

    let result = calculate(&rubric, &input(&[("direct", "1")], vec![]), Mode::Final).unwrap();

    assert_eq!(result.criteria[0].normalized.as_deref(), Some("33.33333333"));
    assert_eq!(result.display_score.as_deref(), Some("33.33"));
}

#[test]
fn deduction_points_reduce_the_final_score_one_to_one() {
    let base = rubric();
    let rubric = Rubric { criteria: base.criteria[..2].to_vec(), bands: vec![], ..base };
    let score = |events| calculate(&rubric, &input(&[], events), Mode::Final).unwrap().display_score;

    assert_eq!(score(vec![]).as_deref(), Some("100.00"));
    assert_eq!(score(vec![penalty("a", "fluency", "pause", true)]).as_deref(), Some("95.00"));
    assert_eq!(
        score(vec![penalty("a", "fluency", "pause", true), penalty("b", "tajwid", "makhraj", true)]).as_deref(),
        Some("75.00"),
    );
}

#[test]
fn direct_scores_are_averaged_and_final_never_goes_below_zero() {
    let mut rubric = single_criterion(Method::Direct, dec!(0), dec!(100), vec![]);
    let second = Criterion { id: "second".into(), ..rubric.criteria[0].clone() };
    let cut = Criterion {
        id: "cut".into(), method: Method::Deduction, rules: vec![rule("large", "Besar", dec!(90))], ..second.clone()
    };
    rubric.criteria.extend([second, cut]);
    let values = [("direct", "80"), ("second", "90")];

    let clean = calculate(&rubric, &input(&values, vec![]), Mode::Final).unwrap();
    let floored = calculate(&rubric, &input(&values, vec![penalty("a", "cut", "large", true)]), Mode::Final).unwrap();

    assert_eq!(clean.display_score.as_deref(), Some("85.00"));
    assert_eq!(floored.display_score.as_deref(), Some("0.00"));
}
