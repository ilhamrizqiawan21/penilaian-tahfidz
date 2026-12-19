use crate::{
    db::tx::write,
    error::{CoreError, Result},
    ids, settings, time,
};
use rusqlite::{Connection, Transaction, params};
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
    for (name, counts) in [("Setoran", true), ("Murajaah", false)] {
        tx.execute(
            "INSERT INTO activity_types(id,name,counts_toward_progress,created_at,updated_at)
             VALUES (?1,?2,?3,?4,?4)",
            params![ids::new(), name, counts, now],
        )?;
    }
    for (order, name, repeat) in [
        (1, "Lancar", false),
        (2, "Cukup", false),
        (3, "Perlu diulang", true),
    ] {
        tx.execute(
            "INSERT INTO fluency_levels(id,name,needs_repeat,sort_order,created_at,updated_at)
             VALUES (?1,?2,?3,?4,?5,?5)",
            params![ids::new(), name, repeat, order, now],
        )?;
    }
    Ok(())
}
