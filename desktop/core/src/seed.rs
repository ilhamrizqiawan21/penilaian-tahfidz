use crate::{
    db::tx::write,
    error::{CoreError, Result},
    ids,
    language::Language,
    settings, time,
};
use rusqlite::{Connection, Transaction, params};
/// Nama awal (Indonesia, Melayu) jenis kegiatan beserta tanda dihitung sebagai hafalan.
const ACTIVITIES: [(&str, &str, bool); 2] = [("Setoran", "Bacaan", true), ("Murajaah", "Murajaah", false)];
/// Nama awal (Indonesia, Melayu) tingkat kelancaran beserta tanda perlu diulang.
const FLUENCIES: [(&str, &str, bool); 3] = [
    ("Lancar", "Lancar", false),
    ("Cukup", "Sederhana", false),
    ("Perlu diulang", "Perlu diulang", true),
];

pub fn ensure(c: &mut Connection) -> Result<()> {
    write(c, |tx| {
        if !settings::quran_ready(tx)? {
            return Err(CoreError::QuranNotReady);
        }
        master(tx)
    })
}
pub(crate) fn master(tx: &Transaction) -> Result<()> {
    let now = time::now_utc();
    if tx.execute(
        "INSERT INTO settings(key,value,updated_at)
             VALUES ('master_seed_v1','true',?)
             ON CONFLICT(key) DO NOTHING",
        [&now],
    )? == 0
    {
        return Ok(());
    }
    let language = settings::get(tx)?.language;
    for (id, ms, counts) in ACTIVITIES {
        let name = language.pick(id, ms);
        tx.execute(
            "INSERT INTO activity_types(id,name,counts_toward_progress,created_at,updated_at)
             VALUES (?1,?2,?3,?4,?4)",
            params![ids::new(), name, counts, now],
        )?;
    }
    for (order, (id, ms, repeat)) in (1..).zip(FLUENCIES) {
        let name = language.pick(id, ms);
        tx.execute(
            "INSERT INTO fluency_levels(id,name,needs_repeat,sort_order,created_at,updated_at)
             VALUES (?1,?2,?3,?4,?5,?5)",
            params![ids::new(), name, repeat, order, now],
        )?;
    }
    Ok(())
}
/// Menerjemahkan nama awal yang belum diganti guru.
pub(crate) fn rename(tx: &Transaction, from: Language, to: Language) -> Result<()> {
    let now = time::now_utc();
    for (sql, names) in [
        ("UPDATE activity_types SET name=?1,updated_at=?2 WHERE name=?3", &ACTIVITIES[..]),
        ("UPDATE fluency_levels SET name=?1,updated_at=?2 WHERE name=?3", &FLUENCIES[..]),
    ] {
        for (id, ms, _) in names {
            let (old, new) = (from.pick(id, ms), to.pick(id, ms));
            if old != new {
                tx.execute(sql, params![new, now, old])?;
            }
        }
    }
    Ok(())
}
