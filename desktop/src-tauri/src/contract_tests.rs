use crate::error::AppError;
use serde_json::{json, to_value};
use tahfidz_core::error::{CoreError, invalid};
#[test]
fn serializes_safe_errors() {
    let e = to_value(AppError::from(invalid("theme"))).unwrap();
    assert_eq!(e["code"], "validation");
    assert!(e["fields"]["theme"].is_string());
    let e = to_value(AppError::from(CoreError::Conflict {
        current: json!({"revision":2}),
    }))
    .unwrap();
    assert_eq!(e["current"]["revision"], 2);
    let e = to_value(AppError::from(CoreError::Io(std::io::Error::other(
        "private",
    ))))
    .unwrap();
    assert_eq!(e["code"], "io");
    assert!(!e.to_string().contains("private"));
}
#[test]
fn settings_are_camel_case() {
    let v = to_value(crate::dto::Settings::from(
        tahfidz_core::settings::Settings::default(),
    ))
    .unwrap();
    assert_eq!(v["quranFontSize"], 28);
    assert_eq!(v["weekStartsOn"], "monday");
    assert_eq!(v.as_object().unwrap().len(), 11);
}
