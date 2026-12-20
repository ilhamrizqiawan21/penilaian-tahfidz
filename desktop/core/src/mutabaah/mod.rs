use crate::{
    audit,
    db::tx,
    decimal,
    error::{CoreError, Result, invalid},
    ids,
    language::Language,
    quran::ranges::{self, AyahRange, Pages},
    settings, students, time,
};
use chrono::{Datelike, Days, NaiveDate};
use rusqlite::{Connection, OptionalExtension, params};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
mod board;
mod guardian;
mod logs;
mod progress;
mod targets;
pub use board::*;
pub use guardian::*;
pub use logs::*;
pub use progress::*;
pub use targets::*;

fn active(c: &Connection, s: &str) -> Result<()> {
    if students::student(c, s)?.archived {
        return Err(CoreError::InvalidState("Santri sudah diarsipkan.".into()));
    }
    Ok(())
}
fn period(from: &str, to: &str) -> Result<(NaiveDate, NaiveDate)> {
    let a = time::date(from, "from")?;
    let b = time::date(to, "to")?;
    if a > b {
        return Err(invalid("to"));
    }
    Ok((a, b))
}
struct Calendar {
    weekly: HashSet<u32>,
    days: HashMap<NaiveDate, Option<String>>,
    first: u32,
}
impl Calendar {
    fn load(c: &Connection, start: &settings::Week) -> Result<Self> {
        let weekly = c
            .prepare("SELECT weekday FROM weekly_off_days")?
            .query_map([], |r| r.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        let mut days = HashMap::new();
        let mut q = c.prepare("SELECT day,label FROM off_days")?;
        let mut rows = q.query([])?;
        while let Some(r) = rows.next()? {
            days.insert(time::date(&r.get::<_, String>(0)?, "day")?, r.get(1)?);
        }
        let first = match start {
            settings::Week::Monday => 1,
            settings::Week::Saturday => 6,
            settings::Week::Sunday => 7,
        };
        Ok(Self {
            weekly,
            days,
            first,
        })
    }
    fn off(&self, d: NaiveDate) -> bool {
        self.weekly.contains(&d.weekday().number_from_monday()) || self.days.contains_key(&d)
    }
    /// Active (non-off) days in the week starting at `start`; at least 1.
    fn active_days(&self, start: NaiveDate) -> u64 {
        let n = (0..7).filter(|i| !self.off(start + Days::new(*i))).count();
        n.max(1) as u64
    }
    fn week(&self, d: NaiveDate) -> NaiveDate {
        d - Days::new(((d.weekday().number_from_monday() + 7 - self.first) % 7).into())
    }
    fn streak(&self, logs: &[Log], mut d: NaiveDate) -> usize {
        let dates = logs.iter().map(|l| l.date).collect::<HashSet<_>>();
        let Some(&first) = dates.iter().min() else {
            return 0;
        };
        if self.weekly.len() == 7 {
            return 0;
        }
        let mut count = 0;
        while d >= first {
            if !self.off(d) {
                if !dates.contains(&d) {
                    break;
                }
                count += 1;
            }
            d = d - Days::new(1);
        }
        count
    }
}
