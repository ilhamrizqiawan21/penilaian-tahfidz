use crate::error::{Result, invalid};
use rust_decimal::Decimal;
pub fn parse(input: &str, field: &str) -> Result<Decimal> {
    Decimal::from_str_exact(input).map_err(|_| invalid(field))
}
pub fn canonical(value: Decimal) -> String {
    value.normalize().to_string()
}
