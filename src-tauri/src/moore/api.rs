use tauri::State;

use crate::core::automaton::AutomatonStore;
use crate::core::types::{AutomatonData, AutomatonType, Response};
use crate::fa::api::create_new_fa;
use crate::fa::types::EPSILON;

/// Создаёт в хранилище новую машину Мура с единственным начальным состоянием
/// `q0` и `automatonType = MOORE`.
///
/// Отдельная функция (без `tauri::State`) для unit-тестов — тот же паттерн,
/// что и `create_new_mealy`.
pub(crate) fn create_new_moore(state: &AutomatonStore, name: Option<String>) -> AutomatonData {
    let created = create_new_fa(state, Some(name.unwrap_or_else(|| "Мура".to_string())));
    state
        .modify(created.id, |entry| {
            entry.automatonType = AutomatonType::MOORE;
            entry.states[0].isFinal = None;
            entry.states[0].output = Some(EPSILON.to_string());
            entry.clone()
        })
        .unwrap_or(created)
}

/// Создаёт новую машину Мура с единственным начальным состоянием `q0`.
#[tauri::command]
pub fn moore_create_new(state: State<'_, AutomatonStore>, name: Option<String>) -> AutomatonData {
    create_new_moore(&state, name)
}

/// Удаляет машину Мура из хранилища. Делегирует в общее ядро (хранилище единое).
#[tauri::command]
pub fn moore_remove_automaton(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
) -> Result<(), Response> {
    crate::core::api::remove_automaton(state, automaton_id)
}

/// Регистрирует Tauri-команды машины Мура.
pub(crate) fn handler(invoke: tauri::ipc::Invoke) -> bool {
    let router: fn(tauri::ipc::Invoke) -> bool =
        tauri::generate_handler![moore_create_new, moore_remove_automaton];
    router(invoke)
}
