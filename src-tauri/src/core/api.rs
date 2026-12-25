use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::path::Path;

use rand::Rng;
use tauri::State;

use crate::core::automaton::AutomatonStore;
use crate::core::jff::{JffParsed, parse_jff};
use crate::core::types::{
    AutomatonData, AutomatonType, EPSILON, LoadedFile, Response, StateData, TransitionData,
    alphabet_from_transitions,
};

pub const MAX_ID: i32 = 10_000_000;

pub fn generate_id(used: &HashSet<i32>) -> i32 {
    let mut rng = rand::thread_rng();
    loop {
        let id = rng.gen_range(1..=MAX_ID);
        if !used.contains(&id) {
            return id;
        }
    }
}

/// Загружает JFLAP-файл и регистрирует объект в хранилище.
#[tauri::command]
pub fn load_file(state: State<'_, AutomatonStore>, path: String) -> Result<LoadedFile, Response> {
    match load_via_file_with(&state, &path, "Автомат", |content| {
        let (is_automaton, automaton_type, states, transitions) = match parse_jff(content)? {
            JffParsed::Automaton(automaton_type, automaton) => (
                true,
                automaton_type,
                automaton.states,
                automaton.transitions,
            ),
            JffParsed::Grammar(_) => (false, AutomatonType::FA, Vec::new(), Vec::new()),
        };
        Ok((
            is_automaton,
            AutomatonData {
                id: 0,
                name: String::new(),
                automatonType: automaton_type,
                states,
                transitions,
            },
        ))
    }) {
        Ok(loaded) => Ok(loaded),
        Err(message) => Err(Response {
            status: 400,
            message,
        }),
    }
}

/// Загружает формальный объект из файла и регистрирует его в хранилище.
///
/// Разбор содержимого делегируется `parse`: он должен вернуть признак
/// автомата, прочитанный из JFLAP-элемента `<type>`, и общие данные. Так
/// `core` не зависит от конкретного формата (FA, Mealy, грамматика, ...), а
/// новые формальные языки подключаются через собственный парсер.
pub(crate) fn load_via_file_with<F>(
    store: &AutomatonStore,
    path: &str,
    default_name: &str,
    parse: F,
) -> Result<LoadedFile, String>
where
    F: FnOnce(&str) -> Result<(bool, AutomatonData), String>,
{
    let content =
        fs::read_to_string(path).map_err(|err| format!("Не удалось прочитать файл: {}", err))?;

    let (is_automaton, mut data) = parse(&content)?;

    data.id = 0;
    data.name = Path::new(path)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| default_name.to_string());

    let data = store.insert(data);

    Ok(LoadedFile {
        isAutomaton: is_automaton,
        data,
    })
}

/// Универсальный эндпоинт сохранения: берёт объект из хранилища и пишет его
/// в файл в формате, соответствующем типу автомата.
#[tauri::command]
pub fn save_file(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
    path: String,
) -> Result<(), Response> {
    let entry = check_automaton_response(state.inner(), automaton_id)?;

    save_automaton(&entry, &path)
}

/// Сериализует автомат в формате его типа и записывает результат в `path`.
/// Новый тип автомата подключается добавлением ветки в `match`.
pub(crate) fn save_automaton(entry: &AutomatonData, path: &str) -> Result<(), Response> {
    let content = match entry.automatonType {
        AutomatonType::PDA => crate::pda::jff::to_jff(entry).map_err(|message| Response {
            status: 400,
            message,
        })?,
        AutomatonType::FA => crate::fa::jff::to_jff(entry),
        AutomatonType::MEALY => crate::mealy::jff::to_jff(entry),
        AutomatonType::TURING => crate::turing::jff::to_jff(entry).map_err(|message| Response {
            status: 400,
            message,
        })?,
        AutomatonType::MOORE => crate::moore::jff::to_jff(entry),
    };

    save_file_with(path, &content)
}

/// Записывает готовое содержимое в файл, инкапсулируя работу с файловой
/// системой и формирование ответа об успехе/ошибке.
pub(crate) fn save_file_with(path: &str, content: &str) -> Result<(), Response> {
    fs::write(path, content).map_err(|err| Response {
        status: 400,
        message: format!("Не удалось сохранить файл: {}", err),
    })
}

/// Общий драйвер пакетного прогона: строит автомат один раз (`build`) и
/// прогоняет по нему все строки (`run_line`), сохраняя порядок `inputs`.
///
/// `core` ничего не знает о конкретном типе автомата и формате ответа:
/// построение (`data_to_fa` / `data_to_mm`) и обработка одной строки
/// передаются замыканиями, а ошибка построения пробрасывается как `Err`.
pub(crate) fn multi_run_automaton<A, T, B, R>(
    data: &AutomatonData,
    inputs: &[String],
    build: B,
    run_line: R,
) -> Result<Vec<T>, String>
where
    B: FnOnce(&[StateData], &[TransitionData]) -> Result<A, String>,
    R: Fn(&A, &str) -> T,
{
    let automaton = build(&data.states, &data.transitions)?;
    Ok(inputs
        .iter()
        .map(|line| run_line(&automaton, line))
        .collect())
}

/// Возвращает запись автомата или ошибку 404 с его идентификатором.
pub(crate) fn check_automaton_response(
    store: &AutomatonStore,
    automaton_id: i32,
) -> Result<AutomatonData, Response> {
    store.get(automaton_id).ok_or_else(|| Response {
        status: 404,
        message: format!("Автомат с id {} не найден", automaton_id),
    })
}

/// Символы вне входного алфавита для негативных тестов. Сначала цифры, затем
/// буквы; `eps` включается всегда, чтобы проверить отказ от `$` как входа.
fn outside_alphabet_symbols(alphabet: &HashSet<String>) -> Vec<String> {
    let mut out = Vec::new();
    let preferred: Vec<String> = (b'0'..=b'9')
        .chain(b'a'..=b'z')
        .chain(b'A'..=b'Z')
        .map(|b| (b as char).to_string())
        .collect();
    let mut candidates: Vec<String> = vec!["0".to_string(), "4".to_string(), EPSILON.to_string()];
    candidates.extend(preferred);
    for c in candidates {
        if !alphabet.contains(&c) && !out.contains(&c) {
            out.push(c);
            if out.len() == 2 {
                break;
            }
        }
    }
    out
}

/// Кратчайший непустой цикл из `start` обратно в `start` в детерминированном
/// графе переходов. Поиск в ширину гарантирует минимальную длину цикла.
fn shortest_cycle(
    start: i32,
    transitions: &HashMap<(i32, &str), i32>,
    alphabet: &[String],
    depth: usize,
) -> Option<String> {
    let mut queue: VecDeque<(i32, String, usize)> = VecDeque::new();
    let mut visited: HashSet<i32> = HashSet::new();

    for ch in alphabet {
        if let Some(&to) = transitions.get(&(start, ch.as_str())) {
            if to == start {
                return Some(ch.clone());
            }
            if visited.insert(to) {
                queue.push_back((to, ch.clone(), 1));
            }
        }
    }

    while let Some((state, path, len)) = queue.pop_front() {
        if len >= depth {
            continue;
        }
        for ch in alphabet {
            if let Some(&to) = transitions.get(&(state, ch.as_str())) {
                if to == start {
                    let mut cycle = path;
                    cycle.push_str(ch);
                    return Some(cycle);
                }
                if visited.insert(to) {
                    let mut next = path.clone();
                    next.push_str(ch);
                    queue.push_back((to, next, len + 1));
                }
            }
        }
    }
    None
}

/// Генерирует упорядоченные тестовые входы для детерминированного автомата
/// (машина Мили, машина Мура). В отличие от КА, здесь нет
/// eps-переходов и финальных состояний, зато важно покрыть выходные символы:
/// поэтому для каждого выхода берётся кратчайший переход, его порождающий.
///
/// Негативные сценарии (`$` и символы вне алфавита) добавляются как входные
/// строки — они не должны быть переходами самой машины.
pub(crate) fn generate_test_inputs_deterministic(
    entry: &AutomatonData,
    cap: usize,
    depth: usize,
) -> Result<Vec<String>, String> {
    generate_inputs_with_outputs(entry, cap, depth, None)
}

/// Добавляет в набор кратчайший доступный путь для каждого выхода машины Мура.
fn generate_inputs_with_outputs(
    entry: &AutomatonData,
    cap: usize,
    depth: usize,
    state_outputs: Option<&HashMap<i32, String>>,
) -> Result<Vec<String>, String> {
    let initial = entry
        .states
        .iter()
        .find(|s| s.isInitial)
        .ok_or_else(|| "Начальное состояние не задано".to_string())?
        .id;
    let alphabet = alphabet_from_transitions(&entry.transitions);
    let state_ids: HashSet<_> = entry.states.iter().map(|s| s.id).collect();
    let transitions: HashMap<_, _> = entry
        .transitions
        .iter()
        .filter(|t| t.symbol != EPSILON && state_ids.contains(&t.from) && state_ids.contains(&t.to))
        .map(|t| ((t.from, t.symbol.as_str()), t.to))
        .collect();
    let dist = reachable_paths(
        initial,
        &transitions,
        &alphabet,
        depth,
        state_outputs.is_some(),
    );
    let mut states: Vec<_> = dist.keys().copied().collect();
    states.sort_by_key(|s| (dist[s].chars().count(), state_outputs.map(|_| *s)));
    let mut result = transition_inputs(&dist, &transitions, &alphabet);
    add_negative_inputs(&mut result, &states, &dist, &transitions, &alphabet);
    let mut priority = cycle_inputs(&states, &dist, &transitions, &alphabet, depth);
    if let Some(outputs) = state_outputs {
        priority.extend(state_output_inputs(&dist, outputs));
    }
    Ok(limit_inputs(result, priority, cap))
}

/// Находит пути до достижимых состояний в пределах глубины обхода.
pub(crate) fn reachable_paths(
    initial: i32,
    transitions: &HashMap<(i32, &str), i32>,
    alphabet: &[String],
    depth: usize,
    prefer_shorter: bool,
) -> HashMap<i32, String> {
    let mut dist: HashMap<i32, String> = HashMap::new();
    dist.insert(initial, String::new());
    let mut queue: VecDeque<i32> = VecDeque::new();
    queue.push_back(initial);
    while let Some(state) = queue.pop_front() {
        let path = dist.get(&state).cloned().unwrap_or_default();
        if path.chars().count() >= depth {
            continue;
        }
        for ch in alphabet {
            if let Some(&to) = transitions.get(&(state, ch.as_str())) {
                let mut next = path.clone();
                next.push_str(ch);
                if dist
                    .get(&to)
                    .is_none_or(|old| prefer_shorter && next.chars().count() < old.chars().count())
                {
                    dist.insert(to, next);
                    queue.push_back(to);
                }
            }
        }
    }

    dist
}

/// Собирает алфавит и пути до каждого состояния и перехода, покрывая выходы Мили.
pub(crate) fn transition_inputs(
    dist: &HashMap<i32, String>,
    transitions: &HashMap<(i32, &str), i32>,
    alphabet: &[String],
) -> HashSet<String> {
    let mut result: HashSet<_> = dist.values().chain(alphabet).cloned().collect();
    for (from, label) in transitions.keys() {
        if let Some(path) = dist.get(from) {
            result.insert(format!("{path}{label}"));
        }
    }
    result
}

/// Выбирает кратчайший доступный вход для каждого выхода состояния Мура.
pub(crate) fn state_output_inputs(
    dist: &HashMap<i32, String>,
    outputs: &HashMap<i32, String>,
) -> HashSet<String> {
    let mut paths: Vec<_> = dist.iter().collect();
    paths.sort_by_key(|(_, p)| (p.chars().count(), p.as_str()));
    let mut covered = HashSet::new();
    paths
        .into_iter()
        .filter(|(id, _)| covered.insert(&outputs[id]))
        .map(|(_, path)| path.clone())
        .collect()
}

/// Добавляет входы с отсутствующим переходом и символами вне алфавита.
pub(crate) fn add_negative_inputs(
    result: &mut HashSet<String>,
    states: &[i32],
    dist: &HashMap<i32, String>,
    transitions: &HashMap<(i32, &str), i32>,
    alphabet: &[String],
) {
    result.insert(EPSILON.to_owned());
    let outside = outside_alphabet_symbols(&alphabet.iter().cloned().collect());
    for &state in states.iter().take(8) {
        let path = dist.get(&state).cloned().unwrap_or_default();
        for ch in alphabet {
            if !transitions.contains_key(&(state, ch.as_str())) {
                let mut stuck = path.clone();
                stuck.push_str(ch);
                result.insert(stuck);
            }
        }
    }

    let mut bases: Vec<String> = states.iter().filter_map(|s| dist.get(s)).cloned().collect();
    bases.sort();
    bases.dedup();
    bases.sort_by_key(|p| p.chars().count());
    let base = bases
        .iter()
        .find(|p| !p.is_empty())
        .or_else(|| bases.first());
    let invalid = outside
        .iter()
        .find(|c| c.as_str() != EPSILON)
        .cloned()
        .unwrap_or_else(|| EPSILON.to_string());
    if let Some(base) = base {
        result.insert(format!("{}{}", invalid, base));
        result.insert(format!("{}{}", base, invalid));
    }
}

/// Повторяет первый достижимый цикл два и три раза.
pub(crate) fn cycle_inputs(
    states: &[i32],
    dist: &HashMap<i32, String>,
    transitions: &HashMap<(i32, &str), i32>,
    alphabet: &[String],
    depth: usize,
) -> HashSet<String> {
    for state in states {
        if let Some(cycle) = shortest_cycle(*state, transitions, alphabet, depth) {
            let prefix = &dist[state];
            return [2, 3]
                .map(|count| format!("{}{}", prefix, cycle.repeat(count)))
                .into_iter()
                .collect();
        }
    }
    HashSet::new()
}

/// Ограничивает размер набора с учётом приоритета и сортирует строки по длине и тексту.
pub(crate) fn limit_inputs(
    result: HashSet<String>,
    priority: HashSet<String>,
    cap: usize,
) -> Vec<String> {
    let mut sorted: Vec<String> = result
        .into_iter()
        .filter(|s| !priority.contains(s))
        .collect();
    sorted.sort_by(|a, b| a.chars().count().cmp(&b.chars().count()).then(a.cmp(b)));
    let mut inputs: Vec<String> = sorted
        .into_iter()
        .take(cap.saturating_sub(priority.len()))
        .collect();
    inputs.extend(priority);
    inputs.sort_by(|a, b| a.chars().count().cmp(&b.chars().count()).then(a.cmp(b)));
    inputs.dedup();
    inputs.truncate(cap);
    inputs
}

/// Генерирует входы для режима Multiple Run, чтобы пользователь мог сразу
/// увидеть множество выходных последовательностей машины Мили. Для КА используется
/// существующий генератор, для Мили — общий детерминированный генератор ядра.
/// Для машины Мура используется тот же детерминированный генератор (источник
/// выходных символов у Мура — состояния).
pub(crate) fn gen_multi_run_for_output(
    store: &AutomatonStore,
    automaton_id: i32,
) -> Result<Vec<String>, Response> {
    let entry = check_automaton_response(store, automaton_id)?;

    let inputs = match entry.automatonType {
        AutomatonType::FA => match crate::fa::api::data_to_fa(&entry.states, &entry.transitions) {
            Ok(fa) => fa.generate_test_inputs(50, 15),
            Err(_) => {
                return Err(Response {
                    status: 400,
                    message: "Некорректный автомат".to_string(),
                });
            }
        },
        AutomatonType::MEALY => {
            if let Err(err) = crate::mealy::api::data_to_mm(&entry.states, &entry.transitions) {
                return Err(Response {
                    status: 400,
                    message: format!("Некорректный автомат: {}", err),
                });
            }
            match generate_test_inputs_deterministic(&entry, 50, 15) {
                Ok(inputs) => inputs,
                Err(err) => {
                    return Err(Response {
                        status: 400,
                        message: format!("Некорректный автомат: {}", err),
                    });
                }
            }
        }
        AutomatonType::PDA => crate::pda::api::inputs(&entry)?,
        AutomatonType::TURING => crate::turing::api::inputs(&entry)?,
        AutomatonType::MOORE => {
            let model = crate::moore::api::data_to_mmr(&entry.states, &entry.transitions).map_err(
                |err| Response {
                    status: 400,
                    message: format!("Некорректный автомат: {}", err),
                },
            )?;
            generate_inputs_with_outputs(&entry, 50, 15, Some(model.state_outputs())).map_err(
                |err| Response {
                    status: 400,
                    message: format!("Некорректный автомат: {}", err),
                },
            )?
        }
    };

    Ok(inputs)
}

/// Удаляет автомат по его id.
#[tauri::command]
pub fn remove_automaton(
    state: State<'_, AutomatonStore>,
    automaton_id: i32,
) -> Result<(), Response> {
    state
        .remove(automaton_id)
        .map(|_| ())
        .ok_or_else(|| Response {
            status: 404,
            message: format!("Автомат с id {} не найден", automaton_id),
        })
}

/// Регистрирует общие Tauri-команды ядра: загрузку и сохранение файла.
pub(crate) fn handler(invoke: tauri::ipc::Invoke) -> bool {
    let router: fn(tauri::ipc::Invoke) -> bool = tauri::generate_handler![load_file, save_file];
    router(invoke)
}
