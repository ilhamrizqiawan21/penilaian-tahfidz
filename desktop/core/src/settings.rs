use crate::{
    audit,
    db::tx,
    error::{Result, invalid},
    language::Language,
    seed,
    time,
};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Theme {
    Light,
    Dark,
    System,
}
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Week {
    Monday,
    Saturday,
    Sunday,
}
#[derive(Serialize, Deserialize)]
pub struct Settings {
    pub language: Language,
    pub teacher_name: String,
    pub institution_name: String,
    pub timezone: String,
    pub week_starts_on: Week,
    pub default_activity_type_id: Option<String>,
    pub default_rubric_id: Option<String>,
    pub report_footer: String,
    pub onboarding_completed: bool,
    pub theme: Theme,
    pub quran_font_size: u8,
    pub backup_reminder_days: Option<u8>,
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            language: Language::default(),
            teacher_name: String::new(),
            institution_name: String::new(),
            timezone: "Asia/Jakarta".into(),
            week_starts_on: Week::Monday,
            default_activity_type_id: None,
            default_rubric_id: None,
            report_footer: String::new(),
            onboarding_completed: false,
            theme: Theme::System,
            quran_font_size: 28,
            backup_reminder_days: None,
        }
    }
}

pub fn get(c: &Connection) -> Result<Settings> {
    let mut data = serde_json::to_value(Settings::default())?;
    let mut stmt = c.prepare("SELECT key,value FROM settings")?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let key: String = row.get(0)?;
        if let Some(slot) = data.get_mut(&key) {
            *slot = serde_json::from_str(&row.get::<_, String>(1)?)?;
        }
    }
    Ok(serde_json::from_value(data)?)
}

fn key(field: &str) -> Result<&'static str> {
    match field {
        "language" => Ok("language"),
        "teacherName" => Ok("teacher_name"),
        "institutionName" => Ok("institution_name"),
        "timezone" => Ok("timezone"),
        "weekStartsOn" => Ok("week_starts_on"),
        "defaultActivityTypeId" => Ok("default_activity_type_id"),
        "defaultRubricId" => Ok("default_rubric_id"),
        "reportFooter" => Ok("report_footer"),
        "onboardingCompleted" => Ok("onboarding_completed"),
        "theme" => Ok("theme"),
        "quranFontSize" => Ok("quran_font_size"),
        "backupReminderDays" => Ok("backup_reminder_days"),
        _ => Err(invalid("input")),
    }
}

fn validate(c: &Connection, s: &Settings, patch: &Value) -> Result<()> {
    time::zone(&s.timezone)?;
    if !(22..=40).contains(&s.quran_font_size) {
        return Err(invalid("quranFontSize"));
    }
    if !matches!(s.backup_reminder_days, None | Some(3 | 7)) {
        return Err(invalid("backupReminderDays"));
    }
    for (field, id, sql) in [
        (
            "defaultActivityTypeId",
            &s.default_activity_type_id,
            "SELECT EXISTS(SELECT 1 FROM activity_types WHERE id=?1 AND archived_at IS NULL)",
        ),
        (
            "defaultRubricId",
            &s.default_rubric_id,
            "SELECT EXISTS(SELECT 1 FROM rubrics WHERE id=?1 AND archived_at IS NULL)",
        ),
    ] {
        if patch.get(field).is_some()
            && let Some(id) = id
            && !c.query_row(sql, [id], |r| r.get::<_, bool>(0))?
        {
            return Err(invalid(field));
        }
    }
    Ok(())
}

pub fn update(c: &mut Connection, patch: Value) -> Result<Settings> {
    tx::write(c, |tx| {
        let changes = patch.as_object().ok_or_else(|| invalid("input"))?;
        let mut settings = get(tx)?;
        let previous = settings.language;
        let mut data = serde_json::to_value(&settings)?;
        let now = time::now_utc();
        let mut changed = false;
        for (field, value) in changes {
            let k = key(field)?;
            if data[k] == *value {
                continue;
            }
            data[k] = value.clone();
            settings = serde_json::from_value(data.clone()).map_err(|_| invalid(field))?;
            tx.execute(
                "INSERT INTO settings(key,value,updated_at) VALUES (?1,?2,?3)
 ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
                params![k, value.to_string(), now],
            )?;
            changed = true;
        }
        validate(tx, &settings, &patch)?;
        // Setelah persiapan selesai, nama jenis dan tingkat adalah milik guru.
        if settings.language != previous && !settings.onboarding_completed {
            seed::rename(tx, previous, settings.language)?;
        }
        if changed {
            audit::record(tx, "settings", "general", "updated", None)?;
        }
        Ok(settings)
    })
}

pub struct Calendar {
    pub off_days: Vec<OffDay>,
    pub weekly_off_days: Vec<u8>,
}
pub struct OffDay {
    pub day: String,
    pub label: Option<String>,
}
pub fn calendar(c: &Connection, month: &str) -> Result<Calendar> {
    time::date(&format!("{month}-01"), "month")?;
    let off_days = c
        .prepare("SELECT day,label FROM off_days WHERE day BETWEEN ?1 AND ?2 ORDER BY day")?
        .query_map([format!("{month}-01"), format!("{month}-31")], |r| {
            Ok(OffDay {
                day: r.get(0)?,
                label: r.get(1)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?;
    let weekly_off_days = c
        .prepare("SELECT weekday FROM weekly_off_days ORDER BY weekday")?
        .query_map([], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(Calendar {
        off_days,
        weekly_off_days,
    })
}
pub fn set_day(c: &mut Connection, day: &str, label: Option<&str>) -> Result<()> {
    tx::write(c, |tx| {
        time::date(day, "day")?;
        tx.execute("INSERT INTO off_days(day,label,created_at) VALUES (?1,?2,?3) ON CONFLICT(day) DO UPDATE SET label=excluded.label",params![day,label,time::now_utc()])?;
        audit::record(tx, "calendar", day, "updated", None)
    })
}
pub fn remove_day(c: &mut Connection, day: &str) -> Result<()> {
    tx::write(c, |tx| {
        time::date(day, "day")?;
        if tx.execute("DELETE FROM off_days WHERE day=?1", [day])? > 0 {
            audit::record(tx, "calendar", day, "removed", None)?;
        }
        Ok(())
    })
}
pub fn set_weekly(c: &mut Connection, days: Vec<u8>) -> Result<()> {
    tx::write(c, |tx| {
        tx.execute("DELETE FROM weekly_off_days", [])?;
        for day in days {
            if !(1..=7).contains(&day) {
                return Err(invalid("weekdays"));
            }
            tx.execute(
                "INSERT INTO weekly_off_days(weekday) VALUES (?1) ON CONFLICT DO NOTHING",
                [day],
            )?;
        }
        audit::record(tx, "calendar", "weekly", "updated", None)
    })
}
pub fn quran_ready(c: &Connection) -> Result<bool> {
    Ok(c.query_row(
        "SELECT EXISTS(SELECT 1 FROM quran_datasets WHERE validation_status='active')",
        [],
        |r| r.get(0),
    )?)
}
