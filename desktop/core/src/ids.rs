use ulid::Ulid;
pub fn new() -> String {
    Ulid::new().to_string()
}
pub fn valid(id: &str) -> bool {
    Ulid::from_string(id).is_ok_and(|v| v.to_string() == id)
}
