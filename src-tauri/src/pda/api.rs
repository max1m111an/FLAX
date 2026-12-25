//! Команды редактирования и моделирования.
use super::types::*;
use crate::{
    core::{api::*, automaton::AutomatonStore, types::*},
    fa::api::{add_state, apply_to_entry, remove_state, remove_transitions, update_state},
};
use tauri::State;
/// Формирует ошибку валидации.
fn bad(message: String) -> Response {
    Response {
        status: 400,
        message,
    }
}
/// Проверяет принадлежность записи домену.
fn kind(e: &AutomatonData) -> Result<(), String> {
    if matches!(e.automatonType, AutomatonType::PDA) {
        Ok(())
    } else {
        Err("Ожидался магазинный автомат".into())
    }
}
/// Возвращает проверенный снимок.
fn snapshot(store: &AutomatonStore, id: i32) -> Result<AutomatonData, Response> {
    let e = check_automaton_response(store, id)?;
    kind(&e).map_err(bad)?;
    Ok(e)
}
/// Проверяет тип перед атомарным изменением.
pub(super) fn edit<T>(
    store: &AutomatonStore,
    id: i32,
    f: impl FnOnce(&mut AutomatonData) -> Result<T, String>,
) -> Result<T, Response> {
    apply_to_entry(store, id, |e| {
        kind(e)?;
        f(e)
    })
}
/// Проверяет входы и возвращает бюджет на одну строку.
pub(super) fn budget<'a>(
    mut lines: impl Iterator<Item = &'a str>,
    limit: Option<i64>,
) -> Result<usize, Response> {
    let limit = limit.unwrap_or(MAX_CONFIGS as i64);
    if !(1..=10000).contains(&limit) {
        return Err(bad("Лимит должен быть от 1 до 10000".into()));
    }
    if lines.any(|s| s.contains('$')) {
        return Err(bad("Вход содержит запрещённый символ $".into()));
    }
    Ok(limit as usize)
}
/// Строит до 50 уникальных коротких входов из меток чтения в воспроизводимом порядке.
pub(crate) fn inputs(e: &AutomatonData) -> Result<Vec<String>, Response> {
    kind(e).map_err(bad)?;
    build(&e.states, &e.transitions).map_err(bad)?;
    let mut seen = std::collections::HashSet::new();
    let mut labels = e.get_alphabet();
    labels.retain(|s| !s.is_empty());
    labels.sort();
    Ok(std::iter::once(String::new())
        .chain(labels.iter().cloned())
        .chain(
            labels
                .iter()
                .flat_map(|a| labels.iter().map(move |b| format!("{a}{b}"))),
        )
        .filter(|s| seen.insert(s.clone()))
        .take(50)
        .collect())
}
/// Создаёт магазинный автомат с начальным состоянием.
#[tauri::command]
pub fn pda_create_new(state: State<'_, AutomatonStore>, name: Option<String>) -> AutomatonData {
    state.create_with_type(
        name.unwrap_or_else(|| "Магазинный автомат".into()),
        "q0",
        AutomatonType::PDA,
    )
}
/// Добавляет состояние и переносит начальный флаг.
#[tauri::command]
pub fn pda_add_state(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    label: Option<String>,
    x: Option<f32>,
    y: Option<f32>,
    is_initial: Option<bool>,
    is_final: Option<bool>,
) -> Result<StateData, Response> {
    edit(&state, automaton_id, |e| {
        add_pda_state(e, label, x, y, is_initial, is_final)
    })
}
/// Изменяет указанные поля состояния.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn pda_update_state(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    state_id: i32,
    label: Option<String>,
    x: Option<f32>,
    y: Option<f32>,
    is_initial: Option<bool>,
    is_final: Option<bool>,
) -> Result<StateData, Response> {
    edit(&state, automaton_id, |e| {
        update_state(e, state_id, label, x, y, is_initial, is_final)
    })
}
/// Удаляет состояние и его переходы.
#[tauri::command]
pub fn pda_remove_state(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    state_id: i32,
) -> Result<(), Response> {
    edit(&state, automaton_id, |e| remove_state(e, state_id))
}
/// Добавляет проверенное правило.
#[tauri::command]
pub fn pda_add_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    from: i32,
    to: i32,
    read: String,
    pop: String,
    push: String,
) -> Result<Vec<TransitionData>, Response> {
    edit(&state, automaton_id, |e| {
        add_transition(e, from, to, read, pop, push)
    })
}
/// Проверяет и сохраняет правило перехода.
pub(super) fn add_transition(
    e: &mut AutomatonData,
    from: i32,
    to: i32,
    read: String,
    pop: String,
    push: String,
) -> Result<Vec<TransitionData>, String> {
    kind(e)?;
    let id = generate_id(&e.transitions.iter().map(|t| t.id).collect());
    let t = TransitionData::new_pda(id, from, to, read, pop, push);
    check_transition(e, &t, None)?;
    e.transitions.push(t.clone());
    Ok(vec![t])
}

/// Обновляет правило после проверки.
#[tauri::command]
pub fn pda_update_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    transition_id: i32,
    read: Option<String>,
    pop: Option<String>,
    push: Option<String>,
) -> Result<Vec<TransitionData>, Response> {
    edit(&state, automaton_id, |e| {
        update_transition(e, transition_id, read, pop, push)
    })
}
/// Проверяет и сохраняет правило перехода.
pub(super) fn update_transition(
    e: &mut AutomatonData,
    transition_id: i32,
    read: Option<String>,
    pop: Option<String>,
    push: Option<String>,
) -> Result<Vec<TransitionData>, String> {
    kind(e)?;
    let i = e
        .transitions
        .iter()
        .position(|t| t.id == transition_id)
        .ok_or("Неизвестный переход")?;
    let mut t = e.transitions[i].clone();
    if let Some(read) = read {
        t.symbol = read;
    }
    if let Some(pop) = pop {
        t.pop = Some(pop);
    }
    if let Some(push) = push {
        t.push = Some(push);
    }
    check_transition(e, &t, Some(t.id))?;
    e.transitions[i] = t.clone();
    Ok(vec![t])
}

/// Удаляет набор переходов.
#[tauri::command]
pub fn pda_remove_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    transitions_id: Vec<i32>,
) -> Result<(), Response> {
    edit(&state, automaton_id, |e| {
        remove_pda_transitions(e, &transitions_id)
    })
}
/// Удаляет магазинный автомат из хранилища.
#[tauri::command]
pub fn pda_remove_automaton(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
) -> Result<(), Response> {
    snapshot(&state, automaton_id)?;
    remove_automaton(state, automaton_id)
}
/// Выполняет вход с трассировкой.
#[tauri::command]
pub fn pda_run_str(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    input: String,
    max_configs: Option<i64>,
) -> Result<PdaRunResult, Response> {
    run_pda(&snapshot(&state, automaton_id)?, &input, max_configs)
}
/// Выполняет пакет входов с общим набором правил.
#[tauri::command]
pub fn pda_multi_run(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    inputs: Vec<String>,
    max_configs: Option<i64>,
) -> Result<Vec<PdaLineTest>, Response> {
    multi_run_pda(&snapshot(&state, automaton_id)?, &inputs, max_configs)
}
/// Проверяет вход и модель и возвращает принимающий путь.
pub(super) fn run_pda(
    e: &AutomatonData,
    input: &str,
    max_configs: Option<i64>,
) -> Result<PdaRunResult, Response> {
    kind(e).map_err(bad)?;
    let limit = budget(std::iter::once(input), max_configs)?;
    Ok(build(&e.states, &e.transitions)
        .map_err(bad)?
        .run(input, limit, true))
}
/// Проверяет весь пакет до поиска и строит модель один раз.
pub(super) fn multi_run_pda(
    e: &AutomatonData,
    inputs: &[String],
    max_configs: Option<i64>,
) -> Result<Vec<PdaLineTest>, Response> {
    kind(e).map_err(bad)?;
    let limit = budget(inputs.iter().map(String::as_str), max_configs)?;
    multi_run_automaton(e, inputs, build, |m, s| {
        let r = m.run(s, limit, false);
        PdaLineTest {
            line: s.into(),
            outcome: r.outcome,
            configCount: r.configCount,
        }
    })
    .map_err(bad)
}
/// Возвращает набор тестовых входов.
#[tauri::command]
pub fn pda_generate_inputs(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
) -> Result<Vec<String>, Response> {
    snapshot(&state, automaton_id)?;
    gen_multi_run_for_output(&state, automaton_id)
}
/// Регистрирует команды магазинного автомата.
pub(crate) fn handler(invoke: tauri::ipc::Invoke) -> bool {
    let router: fn(tauri::ipc::Invoke) -> bool = tauri::generate_handler![
        pda_create_new,
        pda_add_state,
        pda_update_state,
        pda_remove_state,
        pda_add_transition,
        pda_update_transition,
        pda_remove_transition,
        pda_remove_automaton,
        pda_run_str,
        pda_multi_run,
        pda_generate_inputs
    ];
    router(invoke)
}

/// Проверяет правило целиком до записи, исключая собственный ID при обновлении.
fn check_transition(
    e: &AutomatonData,
    t: &TransitionData,
    editing: Option<i32>,
) -> Result<(), String> {
    validate_rule(t)?;
    if ![t.from, t.to]
        .iter()
        .all(|id| e.states.iter().any(|s| s.id == *id))
    {
        return Err("Неизвестное состояние".into());
    }
    if e.transitions.iter().any(|other| {
        Some(other.id) != editing
            && other.from == t.from
            && other.to == t.to
            && other.symbol == t.symbol
            && other.pop == t.pop
            && other.push == t.push
    }) {
        return Err("Такое правило уже существует".into());
    }
    Ok(())
}

/// Добавляет состояние через общий CRUD и переносит начальный флаг.
pub(super) fn add_pda_state(
    e: &mut AutomatonData,
    label: Option<String>,
    x: Option<f32>,
    y: Option<f32>,
    is_initial: Option<bool>,
    is_final: Option<bool>,
) -> Result<StateData, String> {
    let s = add_state(e, label, x, y, is_initial, is_final)?;
    if s.isInitial {
        for other in &mut e.states {
            other.isInitial = other.id == s.id;
        }
    }
    Ok(s)
}

/// Проверяет весь список до удаления, чтобы неизвестный ID не менял граф.
pub(super) fn remove_pda_transitions(
    e: &mut AutomatonData,
    transitions_id: &[i32],
) -> Result<(), String> {
    if !transitions_id
        .iter()
        .all(|id| e.transitions.iter().any(|t| t.id == *id))
    {
        return Err("Неизвестный переход".into());
    }
    remove_transitions(e, transitions_id)
}
