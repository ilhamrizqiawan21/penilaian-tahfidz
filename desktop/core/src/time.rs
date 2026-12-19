use crate::error::{Result, invalid};
use chrono::{DateTime, NaiveDate, SecondsFormat, Utc};
use chrono_tz::Tz;
pub fn now_utc() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}
pub fn zone(name: &str) -> Result<Tz> {
    name.parse().map_err(|_| invalid("timezone"))
}
pub fn today_local(tz: &str) -> Result<NaiveDate> {
    Ok(Utc::now().with_timezone(&zone(tz)?).date_naive())
}
pub fn local_date(timestamp: &str, tz: &str) -> Result<NaiveDate> {
    let instant = DateTime::parse_from_rfc3339(timestamp).map_err(|_| invalid("timestamp"))?;
    Ok(instant.with_timezone(&zone(tz)?).date_naive())
}
pub fn date(day: &str, field: &str) -> Result<NaiveDate> {
    let d = NaiveDate::parse_from_str(day, "%Y-%m-%d").map_err(|_| invalid(field))?;
    if day.len() != 10 || d.to_string() != day {
        return Err(invalid(field));
    }
    Ok(d)
}
