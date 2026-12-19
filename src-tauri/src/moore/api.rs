use std::collections::HashSet;

use tauri::State;

use crate::core::api::generate_id;
use crate::core::automaton::AutomatonStore;
use crate::core::types::{AutomatonData, AutomatonType, Response, TransitionData};
use crate::fa::api::{apply_to_entry, create_new_fa, remove_transitions};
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

fn parse_input_symbol(input: &str) -> Result<char, String> {
    let mut chars = input.chars();
    match (chars.next(), chars.next()) {
        (Some(c), None) => {
            if c == EPSILON {
                Err("Машина Мура не поддерживает eps-переходы".to_string())
            } else {
                Ok(c)
            }
        }
        _ => Err(format!("Входной символ '{}' должен быть одним символом", input)),
    }
}

/// Добавляет в запись один переход машины Мура `from --input--> to`.
///
/// У машины Мура выход принадлежит состоянию, поэтому у перехода нет output.
/// Машина Мура детерминирована: для пары `(from, input)` допускается не более
/// одного перехода. Валидация выполняется до любых изменений.
pub(crate) fn add_moore_transition(
    entry: &mut AutomatonData,
    from: i32,
    to: i32,
    input: &str,
) -> Result<TransitionData, String> {
    if !entry.states.iter().any(|s| s.id == from) {
        return Err(format!("Состояние {} не существует", from));
    }
    if !entry.states.iter().any(|s| s.id == to) {
        return Err(format!("Состояние {} не существует", to));
    }

    let symbol = parse_input_symbol(input)?;

    if entry
        .transitions
        .iter()
        .any(|t| t.from == from && t.symbol == symbol)
    {
        return Err(format!(
            "Переход из {} по входу '{}' уже существует",
            from, symbol
        ));
    }

    let used: HashSet<i32> = entry.transitions.iter().map(|t| t.id).collect();
    let id = generate_id(&used);
    let created = TransitionData {
        id,
        from,
        to,
        symbol,
        output: None,
    };
    entry.transitions.push(created.clone());
    Ok(created)
}

/// Обновляет символ `input` существующего перехода машины Мура.
///
/// `None` оставляет поле без изменений; `from`/`to`/`id` никогда не меняются.
/// Проверяет детерминизм (уникальность `(from, input)`) и запрет `$`.
pub(crate) fn update_moore_transition(
    entry: &mut AutomatonData,
    transition_id: i32,
    input: Option<String>,
) -> Result<TransitionData, String> {
    let idx = entry
        .transitions
        .iter()
        .position(|t| t.id == transition_id)
        .ok_or_else(|| format!("Переход {} не найден", transition_id))?;

    let mut updated = entry.transitions[idx].clone();

    if let Some(symbol) = input {
        updated.symbol = parse_input_symbol(&symbol)?;
    }
    updated.output = None;

    if entry
        .transitions
        .iter()
        .any(|t| t.id != transition_id && t.from == updated.from && t.symbol == updated.symbol)
    {
        return Err(format!(
            "Переход из {} по входу '{}' уже существует",
            updated.from, updated.symbol
        ));
    }

    entry.transitions[idx] = updated.clone();
    Ok(updated)
}

/// Создаёт новую машину Мура с единственным начальным состоянием `q0`.
#[tauri::command]
pub fn moore_create_new(state: State<'_, AutomatonStore>, name: Option<String>) -> AutomatonData {
    create_new_moore(&state, name)
}

/// Добавляет один переход машины Мура `from --input--> to`.
#[tauri::command]
pub fn moore_add_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    from: i32,
    to: i32,
    input: String,
) -> Result<Vec<TransitionData>, Response> {
    let created = apply_to_entry(&state, automaton_id, |entry| {
        add_moore_transition(entry, from, to, &input)
    })?;
    Ok(vec![created])
}

/// Частично обновляет переход машины Мура, сохраняя детерминизм и запрет `$`.
#[tauri::command]
pub fn moore_update_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    transition_id: i32,
    input: Option<String>,
) -> Result<Vec<TransitionData>, Response> {
    let updated = apply_to_entry(&state, automaton_id, |entry| {
        update_moore_transition(entry, transition_id, input)
    })?;
    Ok(vec![updated])
}

/// Удаляет переходы по списку id через общий хелпер `fa::api::remove_transitions`.
#[tauri::command]
pub fn moore_remove_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    transitions_id: Vec<i32>,
) -> Result<(), Response> {
    apply_to_entry(&state, automaton_id, |entry| {
        remove_transitions(entry, &transitions_id)
    })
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
    let router: fn(tauri::ipc::Invoke) -> bool = tauri::generate_handler![
        moore_create_new,
        moore_add_transition,
        moore_update_transition,
        moore_remove_transition,
        moore_remove_automaton,
    ];
    router(invoke)
}
