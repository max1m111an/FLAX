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
    if matches!(e.automatonType, AutomatonType::TURING) {
        Ok(())
    } else {
        Err("Ожидалась машина Тьюринга".into())
    }
}
/// Возвращает проверенный снимок.
fn snapshot(store: &AutomatonStore, id: i32) -> Result<AutomatonData, Response> {
    let e = check_automaton_response(store, id)?;
    kind(&e).map_err(bad)?;
    Ok(e)
}
/// Проверяет тип перед атомарным изменением.
fn edit<T>(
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
fn budget<'a>(
    mut lines: impl Iterator<Item = &'a str>,
    limit: Option<i64>,
) -> Result<u32, Response> {
    let limit = limit.unwrap_or(10000);
    if !(0..=10000).contains(&limit) {
        return Err(bad("Лимит должен быть от 0 до 10000".into()));
    }
    if lines.any(|s| s.contains('$')) {
        return Err(bad("Вход содержит запрещённый символ $".into()));
    }
    Ok(limit as u32)
}
/// Строит короткие входы из символов чтения.
pub(crate) fn inputs(e: &AutomatonData) -> Result<Vec<String>, Response> {
    build(&e.states, &e.transitions).map_err(bad)?;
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
        .take(50)
        .collect())
}
/// Создаёт машину с начальным состоянием.
#[tauri::command]
pub fn turing_create_new(state: State<'_, AutomatonStore>, name: Option<String>) -> AutomatonData {
    state.create_with_type(
        name.unwrap_or_else(|| "Машина Тьюринга".into()),
        "q0",
        AutomatonType::TURING,
    )
}
/// Добавляет состояние и переносит начальный флаг.
#[tauri::command]
pub fn turing_add_state(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    label: Option<String>,
    x: Option<f32>,
    y: Option<f32>,
    is_initial: Option<bool>,
    is_final: Option<bool>,
) -> Result<StateData, Response> {
    edit(&state, automaton_id, |e| {
        let s = add_state(e, label, x, y, is_initial, is_final)?;
        if s.isInitial {
            for other in &mut e.states {
                other.isInitial = other.id == s.id;
            }
        }
        Ok(s)
    })
}
/// Изменяет указанные поля состояния.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn turing_update_state(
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
pub fn turing_remove_state(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    state_id: i32,
) -> Result<(), Response> {
    edit(&state, automaton_id, |e| remove_state(e, state_id))
}
/// Добавляет проверенное правило; точный дубликат пропускается, а конфликт
/// по `(from, read)` заменяет существующее правило (остаётся последнее).
#[tauri::command]
pub fn turing_add_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    from: i32,
    to: i32,
    read: String,
    write: String,
    direction: String,
) -> Result<Vec<TransitionData>, Response> {
    let direction = parse_direction(&direction).map_err(bad)?;
    edit(&state, automaton_id, |e| {
        add_transition(e, from, to, read, write, direction)
    })
}
/// Проверяет и сохраняет правило перехода; точный дубликат пропускается,
/// конфликт по `(from, read)` заменяет старое правило.
pub(super) fn add_transition(
    e: &mut AutomatonData,
    from: i32,
    to: i32,
    read: String,
    write: String,
    direction: Direction,
) -> Result<Vec<TransitionData>, String> {
    cell(&read)?;
    cell(&write)?;
    if ![from, to]
        .iter()
        .all(|id| e.states.iter().any(|s| s.id == *id))
    {
        return Err("Неизвестное состояние".into());
    }
    let id = generate_id(&e.transitions.iter().map(|t| t.id).collect());
    let t = TransitionData::new_turing(id, from, to, read, write, direction);
    if let Some(existing) = e
        .transitions
        .iter()
        .find(|x| x.from == from && x.symbol == t.symbol)
        .cloned()
    {
        if existing.to == t.to && existing.output == t.output && existing.direction == t.direction {
            return Ok(Vec::new());
        }
        e.transitions.retain(|x| x.id != existing.id);
    }
    e.transitions.push(t.clone());
    Ok(vec![t])
}

/// Обновляет правило после проверки; конфликт по `(from, read)` пропускается.
#[tauri::command]
pub fn turing_update_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    transition_id: i32,
    read: Option<String>,
    write: Option<String>,
    direction: Option<String>,
) -> Result<Vec<TransitionData>, Response> {
    let direction = direction
        .as_deref()
        .map(parse_direction)
        .transpose()
        .map_err(bad)?;
    edit(&state, automaton_id, |e| {
        update_transition(e, transition_id, read, write, direction)
    })
}
/// Проверяет и сохраняет правило перехода; конфликт по `(from, read)`
/// с другим правилом пропускается без мутации.
pub(super) fn update_transition(
    e: &mut AutomatonData,
    transition_id: i32,
    read: Option<String>,
    write: Option<String>,
    direction: Option<Direction>,
) -> Result<Vec<TransitionData>, String> {
    let i = e
        .transitions
        .iter()
        .position(|t| t.id == transition_id)
        .ok_or("Неизвестный переход")?;
    let mut t = e.transitions[i].clone();
    if let Some(r) = read {
        cell(&r)?;
        t.symbol = r
    }
    if let Some(w) = write {
        cell(&w)?;
        t.output = Some(w)
    }
    t.direction = direction.or(t.direction);
    let conflict = e
        .transitions
        .iter()
        .any(|x| x.id != transition_id && x.from == t.from && x.symbol == t.symbol);
    if conflict {
        return Ok(vec![e.transitions[i].clone()]);
    }
    e.transitions[i] = t.clone();
    Ok(vec![t])
}

/// Удаляет набор переходов.
#[tauri::command]
pub fn turing_remove_transition(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    transitions_id: Vec<i32>,
) -> Result<(), Response> {
    edit(&state, automaton_id, |e| {
        if !transitions_id
            .iter()
            .all(|id| e.transitions.iter().any(|t| t.id == *id))
        {
            return Err("Неизвестный переход".into());
        }
        remove_transitions(e, &transitions_id)
    })
}
/// Удаляет машину из хранилища.
#[tauri::command]
pub fn turing_remove_automaton(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
) -> Result<(), Response> {
    snapshot(&state, automaton_id)?;
    remove_automaton(state, automaton_id)
}
/// Выполняет вход с трассировкой.
#[tauri::command]
pub fn turing_run_str(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    input: String,
    max_steps: Option<i64>,
) -> Result<ResultData, Response> {
    let e = snapshot(&state, automaton_id)?;
    let limit = budget(std::iter::once(input.as_str()), max_steps)?;
    Ok(build(&e.states, &e.transitions)
        .map_err(bad)?
        .run(&input, limit, true))
}
/// Выполняет пакет входов с общим набором правил.
#[tauri::command]
pub fn turing_multi_run(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    inputs: Vec<String>,
    max_steps: Option<i64>,
) -> Result<Vec<Line>, Response> {
    let e = snapshot(&state, automaton_id)?;
    let limit = budget(inputs.iter().map(String::as_str), max_steps)?;
    multi_run_automaton(&e, &inputs, build, |m, s| {
        let r = m.run(s, limit, false);
        Line {
            line: s.into(),
            outcome: r.outcome,
            stepCount: r.stepCount,
        }
    })
    .map_err(bad)
}
/// Возвращает набор тестовых входов.
#[tauri::command]
pub fn turing_generate_inputs(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
) -> Result<Vec<String>, Response> {
    inputs(&snapshot(&state, automaton_id)?)
}
/// Регистрирует команды машины Тьюринга.
pub(crate) fn handler(invoke: tauri::ipc::Invoke) -> bool {
    let router: fn(tauri::ipc::Invoke) -> bool = tauri::generate_handler![
        turing_create_new,
        turing_add_state,
        turing_update_state,
        turing_remove_state,
        turing_add_transition,
        turing_update_transition,
        turing_remove_transition,
        turing_remove_automaton,
        turing_run_str,
        turing_multi_run,
        turing_generate_inputs
    ];
    router(invoke)
}
