use super::system::decode;
use crate::{error::AppResult, state::AppState};
use serde::Deserialize;
use serde_json::{Value, json};
use tahfidz_core::quran::{
    self,
    ranges::{self, AyahRange, RangeSummary},
};
use tauri::State;

#[derive(Deserialize)]
struct PageInput {
    page: i32,
}
#[derive(Deserialize)]
struct RangeInput {
    range: AyahRange,
}
#[derive(Deserialize)]
struct SummaryInput {
    ranges: Vec<AyahRange>,
}

#[tauri::command]
pub fn quran_surahs(state: State<'_, AppState>) -> AppResult<Vec<quran::SurahInfo>> {
    Ok(quran::surahs(&*state.conn()?)?)
}
#[tauri::command]
pub fn quran_juz(state: State<'_, AppState>) -> AppResult<Vec<quran::JuzInfo>> {
    Ok(quran::juz(&*state.conn()?)?)
}
#[tauri::command]
pub fn quran_page(state: State<'_, AppState>, input: Value) -> AppResult<quran::Page> {
    let input: PageInput = decode(input, "page")?;
    Ok(quran::page(&*state.conn()?, input.page)?)
}
#[tauri::command]
pub fn quran_ayahs(state: State<'_, AppState>, input: Value) -> AppResult<Vec<quran::Ayah>> {
    let input: RangeInput = decode(input, "range")?;
    Ok(quran::ayahs(&*state.conn()?, &input.range)?)
}
#[tauri::command]
pub fn quran_range_summary(state: State<'_, AppState>, input: Value) -> AppResult<RangeSummary> {
    let input: SummaryInput = decode(input, "ranges")?;
    Ok(ranges::summary(&*state.conn()?, &input.ranges)?)
}
#[tauri::command]
pub fn quran_attribution() -> Value {
    json!({"text":quran::NOTICE,"url":"https://tanzil.net/"})
}
