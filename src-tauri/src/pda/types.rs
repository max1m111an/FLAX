//! Проверенная модель PDA и поиск принимающей конфигурации в ширину.
use crate::core::types::{EPSILON, StateData, TransitionData};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet, VecDeque};

pub const MAX_CONFIGS: usize = 10_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PdaOutcome {
    Accepted,
    Rejected,
    LimitReached,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct PdaPathStep {
    pub stateId: i32,
    pub inputPosition: usize,
    pub stack: String,
    pub transitionId: Option<i32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct PdaRunResult {
    pub outcome: PdaOutcome,
    pub configCount: usize,
    pub path: Vec<PdaPathStep>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct PdaLineTest {
    pub line: String,
    pub outcome: PdaOutcome,
    pub configCount: usize,
}

struct Rule {
    id: i32,
    to: i32,
    read: Vec<char>,
    pop: Vec<char>,
    push: Vec<char>,
}

pub struct Pda {
    initial: i32,
    finals: HashSet<i32>,
    rules: HashMap<i32, Vec<Rule>>,
}

#[derive(Clone, PartialEq, Eq, Hash)]
struct Config {
    state: i32,
    position: usize,
    stack: Vec<char>,
}

/// Проверяет непустое слово либо отдельную метку eps, сохраняя пробелы.
pub(crate) fn label(text: &str) -> Result<(), String> {
    if text.is_empty() || (text != EPSILON && text.contains('$')) {
        return Err("Метка должна быть непустым словом без $ либо ровно $ (eps)".into());
    }
    Ok(())
}

/// Проверяет метки и отсутствие чужих полей у правила PDA.
pub(crate) fn validate_rule(t: &TransitionData) -> Result<(), String> {
    label(&t.symbol)?;
    label(t.pop.as_deref().ok_or("Отсутствует метка pop")?)?;
    label(t.push.as_deref().ok_or("Отсутствует метка push")?)?;
    if t.output.is_some() || t.direction.is_some() {
        return Err("Правило PDA не содержит output и direction".into());
    }
    Ok(())
}

/// Проверяет граф без требования начального состояния, чтобы сохранять незавершённые модели.
pub(crate) fn validate_graph(
    states: &[StateData],
    transitions: &[TransitionData],
) -> Result<(), String> {
    let ids: HashSet<_> = states.iter().map(|s| s.id).collect();
    if ids.len() != states.len() {
        return Err("Повтор ID состояния".into());
    }
    let mut transition_ids = HashSet::new();
    let mut rules = HashSet::new();
    for t in transitions {
        validate_rule(t)?;
        if !ids.contains(&t.from) || !ids.contains(&t.to) {
            return Err("Неизвестное состояние".into());
        }
        if !transition_ids.insert(t.id) {
            return Err("Повтор ID перехода".into());
        }
        if !rules.insert((t.from, t.to, &t.symbol, &t.pop, &t.push)) {
            return Err("Такое правило уже существует".into());
        }
    }
    Ok(())
}

/// Преобразует проверенную метку в символы, представляя eps пустым словом.
fn word(text: &str) -> Vec<char> {
    if text == EPSILON {
        Vec::new()
    } else {
        text.chars().collect()
    }
}

/// Строит индекс правил по состоянию и ID; для запуска требует ровно одно начальное состояние.
pub(crate) fn build(states: &[StateData], transitions: &[TransitionData]) -> Result<Pda, String> {
    validate_graph(states, transitions)?;
    let initial: Vec<_> = states.iter().filter(|s| s.isInitial).collect();
    if initial.len() != 1 {
        return Err("Для запуска требуется ровно одно начальное состояние".into());
    }
    let mut rules: HashMap<i32, Vec<Rule>> = HashMap::new();
    for t in transitions {
        rules.entry(t.from).or_default().push(Rule {
            id: t.id,
            to: t.to,
            read: word(&t.symbol),
            pop: word(t.pop.as_deref().ok_or("Отсутствует pop")?),
            push: word(t.push.as_deref().ok_or("Отсутствует push")?),
        });
    }
    for outgoing in rules.values_mut() {
        outgoing.sort_by_key(|r| r.id);
    }
    Ok(Pda {
        initial: initial[0].id,
        finals: states
            .iter()
            .filter(|s| s.isFinal.unwrap_or(false))
            .map(|s| s.id)
            .collect(),
        rules,
    })
}

impl Pda {
    /// Ищет принятие с проверенным бюджетом и входом; в пакетном режиме не сохраняет предков.
    pub(crate) fn run(&self, input: &str, max_configs: usize, trace: bool) -> PdaRunResult {
        let input: Vec<char> = input.chars().collect();
        let initial = Config {
            state: self.initial,
            position: 0,
            stack: vec!['Z'],
        };
        let mut visited = HashSet::from([initial.clone()]);
        let mut configs = vec![initial];
        let mut parents: Vec<Option<(usize, i32)>> = if trace { vec![None] } else { Vec::new() };
        let mut queue = VecDeque::from([0]);
        let mut limited = false;
        while let Some(index) = queue.pop_front() {
            let current = &configs[index];
            if current.position == input.len() && self.finals.contains(&current.state) {
                let mut path = Vec::new();
                if trace {
                    let mut cursor = Some(index);
                    while let Some(i) = cursor {
                        let c = &configs[i];
                        path.push(PdaPathStep {
                            stateId: c.state,
                            inputPosition: c.position,
                            stack: c.stack.iter().collect(),
                            transitionId: parents[i].map(|(_, t)| t),
                        });
                        cursor = parents[i].map(|(p, _)| p);
                    }
                    path.reverse();
                }
                return PdaRunResult {
                    outcome: PdaOutcome::Accepted,
                    configCount: configs.len(),
                    path,
                };
            }
            let state = current.state;
            if let Some(rules) = self.rules.get(&state) {
                for rule in rules {
                    let current = &configs[index];
                    if !input[current.position..].starts_with(&rule.read)
                        || !current.stack.starts_with(&rule.pop)
                    {
                        continue;
                    }
                    let mut stack = rule.push.clone();
                    stack.extend_from_slice(&current.stack[rule.pop.len()..]);
                    let next = Config {
                        state: rule.to,
                        position: current.position + rule.read.len(),
                        stack,
                    };
                    if visited.contains(&next) {
                        continue;
                    }
                    if configs.len() >= max_configs {
                        limited = true;
                        continue;
                    }
                    visited.insert(next.clone());
                    queue.push_back(configs.len());
                    configs.push(next);
                    if trace {
                        parents.push(Some((index, rule.id)));
                    }
                }
            }
        }
        PdaRunResult {
            outcome: if limited {
                PdaOutcome::LimitReached
            } else {
                PdaOutcome::Rejected
            },
            configCount: configs.len(),
            path: Vec::new(),
        }
    }
}
