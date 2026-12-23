//! Команды редактирования и прогона машины Мура.
use std::collections::HashSet;

use crate::core::api::check_automaton_response;
use crate::core::types::{MooreLineTest, MooreRunResult, MooreRunStep, StateData};
pub(crate) use crate::fa::api::remove_state as remove_moore_state;
use crate::fa::api::{add_state, update_state};
use crate::moore::types::MMr;
use tauri::State;

use crate::core::api::generate_id;
use crate::core::automaton::AutomatonStore;
use crate::core::types::{AutomatonData, AutomatonType, Response, TransitionData, check_label};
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

/// Проверяет входную метку перехода: она непустая, читается целиком и не является eps.
pub(super) fn parse_input_label(input: &str) -> Result<String, String> {
    let label = check_label(input, "Входная метка перехода")?;
    if label == EPSILON {
        return Err("Машина Мура не поддерживает eps-переходы".to_string());
    }
    Ok(label)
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

    let symbol = parse_input_label(input)?;

    if entry
        .transitions
        .iter()
        .any(|t| t.from == from && t.symbol == symbol)
    {
        return Err(format!(
            "Переход из q{} по входу '{}' уже существует",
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
        updated.symbol = parse_input_label(&symbol)?;
    }
    updated.output = None;

    if entry
        .transitions
        .iter()
        .any(|t| t.id != transition_id && t.from == updated.from && t.symbol == updated.symbol)
    {
        return Err(format!(
            "Переход из q{} по входу '{}' уже существует",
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

/// Строит модель из состояний и переходов. Проверяет выходы, начальное состояние и детерминизм.
pub(crate) fn data_to_mmr(
    states: &[StateData],
    transitions: &[TransitionData],
) -> Result<MMr, String> {
    let initial = states
        .iter()
        .find(|s| s.isInitial)
        .ok_or("Начальное состояние не задано")?;
    let ids: HashSet<_> = states.iter().map(|s| s.id).collect();
    let mut builder = MMr::builder();
    for state in states {
        let output = check_label(
            state.output.as_deref().unwrap_or_default(),
            "Выход состояния",
        )
        .map_err(|_| format!("Состояние '{}' не имеет выходного символа", state.label))?;
        builder = if state.id == initial.id {
            builder.set_initial(state.id, output)
        } else {
            builder.state(state.id, output)
        };
    }
    for t in transitions {
        if ids.contains(&t.from) && ids.contains(&t.to) {
            builder = builder.transition(t.from, parse_input_label(&t.symbol)?, t.to);
        }
    }
    builder.build()
}
/// Прогоняет цепочку на машине Мура. У машины Мура нет допускающих состояний:
/// она либо обрабатывает весь вход, либо останавливается там, где ни одна
/// входная метка не подходит. Прочитанный фрагмент определяется суммарной
/// длиной входных меток в `steps`.
pub(crate) fn run_moore(entry: &AutomatonData, input: &str) -> Result<MooreRunResult, Response> {
    let mm = match data_to_mmr(&entry.states, &entry.transitions) {
        Ok(mm) => mm,
        Err(err) => {
            return Err(Response {
                status: 400,
                message: format!("Некорректный автомат: {}", err),
            });
        }
    };

    let chars: Vec<String> = input.chars().map(|ch| ch.to_string()).collect();
    let (steps, output) = mm.run(&chars);

    Ok(MooreRunResult { output, steps })
}

/// Считает прочитанные символы Unicode.
fn consumed_steps_len(steps: &[MooreRunStep]) -> usize {
    steps.iter().map(|step| step.symbol.chars().count()).sum()
}

/// Прогоняет несколько цепочек на машине Мура и возвращает по одной записи на
/// строку без трасс шагов. Частичный прогон отражается через `isComplete`.
pub(crate) fn multi_run_moore(
    entry: &AutomatonData,
    inputs: &[String],
) -> Result<Vec<MooreLineTest>, Response> {
    match crate::core::api::multi_run_automaton(entry, inputs, data_to_mmr, |mm, line| {
        let chars: Vec<String> = line.chars().map(|ch| ch.to_string()).collect();
        let (steps, output) = mm.run(&chars);
        MooreLineTest {
            line: line.to_string(),
            output,
            isComplete: consumed_steps_len(&steps) == chars.len(),
        }
    }) {
        Ok(results) => Ok(results),
        Err(err) => Err(Response {
            status: 400,
            message: format!("Некорректный автомат: {}", err),
        }),
    }
}

/// Проверяет выход перед изменением записи и возвращает сохранённое состояние.
pub(crate) fn add_moore_state(
    entry: &mut AutomatonData,
    label: Option<String>,
    x: Option<f32>,
    y: Option<f32>,
    is_initial: Option<bool>,
    output: Option<String>,
) -> Result<StateData, String> {
    let output = output
        .map(|v| check_label(&v, "Выход состояния"))
        .transpose()?;
    let saved = add_state(entry, label, x, y, is_initial, None)?;
    if saved.isInitial {
        for s in &mut entry.states {
            s.isInitial = s.id == saved.id;
        }
    }
    let state = entry
        .states
        .iter_mut()
        .find(|s| s.id == saved.id)
        .expect("состояние сохранено");
    state.isFinal = None;
    state.output = Some(output.unwrap_or_else(|| EPSILON.to_owned()));
    Ok(state.clone())
}
/// Проверяет выход перед изменением записи и возвращает сохранённое состояние.
pub(crate) fn update_moore_state(
    entry: &mut AutomatonData,
    state_id: i32,
    label: Option<String>,
    x: Option<f32>,
    y: Option<f32>,
    is_initial: Option<bool>,
    output: Option<String>,
) -> Result<StateData, String> {
    let output = output
        .map(|v| check_label(&v, "Выход состояния"))
        .transpose()?;
    let saved = update_state(entry, state_id, label, x, y, is_initial, None)?;
    let state = entry
        .states
        .iter_mut()
        .find(|s| s.id == saved.id)
        .expect("состояние сохранено");
    state.isFinal = None;
    if output.is_some() {
        state.output = output;
    }
    Ok(state.clone())
}
/// Добавляет состояние с заданным выходом или `$`. Ошибка данных даёт 400, отсутствие автомата — 404.
#[tauri::command]
pub fn moore_add_state(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    label: Option<String>,
    x: Option<f32>,
    y: Option<f32>,
    is_initial: Option<bool>,
    output: Option<String>,
) -> Result<StateData, Response> {
    apply_to_entry(&state, automaton_id, |entry| {
        add_moore_state(entry, label, x, y, is_initial, output)
    })
}

/// Обновляет переданные поля состояния. Ошибка данных даёт 400, отсутствие автомата — 404.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn moore_update_state(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    state_id: i32,
    label: Option<String>,
    x: Option<f32>,
    y: Option<f32>,
    is_initial: Option<bool>,
    output: Option<String>,
) -> Result<StateData, Response> {
    apply_to_entry(&state, automaton_id, |entry| {
        update_moore_state(entry, state_id, label, x, y, is_initial, output)
    })
}

/// Удаляет состояние вместе со всеми связанными переходами через общий хелпер
/// `fa::api::remove_state`.
#[tauri::command]
pub fn moore_remove_state(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    state_id: i32,
) -> Result<(), Response> {
    apply_to_entry(&state, automaton_id, |entry| {
        remove_moore_state(entry, state_id)
    })
}

/// Возвращает выход и шаги для одного входа.
#[tauri::command]
pub fn moore_run_str(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    input: String,
) -> Result<MooreRunResult, Response> {
    let entry = check_automaton_response(state.inner(), automaton_id)?;

    run_moore(&entry, &input)
}

/// Прогоняет сразу несколько цепочек и возвращает по каждой строке только выход
/// и признак полноты (без трасс шагов). Использует тот же алгоритм, что и
/// `moore_run_str`.
#[tauri::command]
pub fn moore_multi_run(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    inputs: Vec<String>,
) -> Result<Vec<MooreLineTest>, Response> {
    let entry = check_automaton_response(state.inner(), automaton_id)?;

    multi_run_moore(&entry, &inputs)
}

/// Генерирует упорядоченный набор входов для Multiple Run машины Мура.
/// Делегирует общему генератору ядра, который добавляет `$` и символы вне
/// входного алфавита как негативные сценарии.
#[tauri::command]
pub fn moore_generate_inputs(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
) -> Result<Vec<String>, Response> {
    crate::core::api::gen_multi_run_for_output(state.inner(), automaton_id)
}

/// Регистрирует Tauri-команды машины Мура.
pub(crate) fn handler(invoke: tauri::ipc::Invoke) -> bool {
    let router: fn(tauri::ipc::Invoke) -> bool = tauri::generate_handler![
        moore_create_new,
        moore_add_state,
        moore_update_state,
        moore_remove_state,
        moore_run_str,
        moore_multi_run,
        moore_generate_inputs,
        moore_add_transition,
        moore_update_transition,
        moore_remove_transition,
        moore_remove_automaton,
    ];
    router(invoke)
}
