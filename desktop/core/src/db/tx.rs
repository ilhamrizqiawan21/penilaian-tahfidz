use crate::error::Result;
use rusqlite::{Connection, Transaction, TransactionBehavior};
pub fn write<T>(
    conn: &mut Connection,
    action: impl FnOnce(&Transaction<'_>) -> Result<T>,
) -> Result<T> {
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let output = action(&tx)?;
    tx.commit()?;
    Ok(output)
}
