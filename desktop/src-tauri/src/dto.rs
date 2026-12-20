use serde::{Deserialize, Serialize};
use tahfidz_core::language::Language;
use tahfidz_core::settings::{self, Theme, Week};
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    language: Language,
    teacher_name: String,
    institution_name: String,
    timezone: String,
    week_starts_on: Week,
    default_activity_type_id: Option<String>,
    default_rubric_id: Option<String>,
    report_footer: String,
    onboarding_completed: bool,
    theme: Theme,
    quran_font_size: u8,
    backup_reminder_days: Option<u8>,
}
impl From<settings::Settings> for Settings {
    fn from(s: settings::Settings) -> Self {
        Self {
            language: s.language,
            teacher_name: s.teacher_name,
            institution_name: s.institution_name,
            timezone: s.timezone,
            week_starts_on: s.week_starts_on,
            default_activity_type_id: s.default_activity_type_id,
            default_rubric_id: s.default_rubric_id,
            report_footer: s.report_footer,
            onboarding_completed: s.onboarding_completed,
            theme: s.theme,
            quran_font_size: s.quran_font_size,
            backup_reminder_days: s.backup_reminder_days,
        }
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupStatus {
    pub quran: &'static str,
    pub quran_error: Option<&'static str>,
    pub onboarding_completed: bool,
}
#[derive(Deserialize)]
pub struct Month {
    pub month: String,
}
#[derive(Deserialize)]
pub struct Day {
    pub day: String,
    pub label: Option<String>,
}
#[derive(Deserialize)]
pub struct Weekdays {
    pub weekdays: Vec<u8>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Calendar {
    off_days: Vec<OffDay>,
    weekly_off_days: Vec<u8>,
}
#[derive(Serialize)]
struct OffDay {
    day: String,
    label: Option<String>,
}
impl From<settings::Calendar> for Calendar {
    fn from(c: settings::Calendar) -> Self {
        Self {
            off_days: c
                .off_days
                .into_iter()
                .map(|d| OffDay {
                    day: d.day,
                    label: d.label,
                })
                .collect(),
            weekly_off_days: c.weekly_off_days,
        }
    }
}
