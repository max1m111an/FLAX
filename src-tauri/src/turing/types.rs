//! Модель, проверка правил и выполнение машины.
use crate::core::types::*;
use serde::Serialize;
use std::collections::{BTreeMap, HashMap, HashSet};

#[derive(Clone, Copy)]
struct Rule {
    to: i32,
    write: Option<char>,
    direction: Direction,
}
pub(crate) struct Machine {
    initial: i32,
    finals: HashSet<i32>,
    rules: HashMap<(i32, Option<char>), Rule>,
}

/// Разбирает одну ячейку, включая пустую.
pub(super) fn cell(value: &str) -> Result<Option<char>, String> {
    let mut chars = value.chars();
    let first = chars.next();
    if first == Some('$') || chars.next().is_some() {
        return Err("Ожидался один символ ленты или пустая строка".into());
    }
    Ok(first)
}
/// Проверяет граф и строит таблицу переходов.
pub(super) fn build(
    states: &[StateData],
    transitions: &[TransitionData],
) -> Result<Machine, String> {
    let mut starts = states.iter().filter(|s| s.isInitial);
    let initial = starts.next().ok_or("Нет начального состояния")?.id;
    if starts.next().is_some() {
        return Err("Несколько начальных состояний".into());
    }
    let ids: HashSet<_> = states.iter().map(|s| s.id).collect();
    if ids.len() != states.len() {
        return Err("Повтор ID состояния".into());
    }
    let mut rules = HashMap::new();
    for t in transitions {
        if !ids.contains(&t.from) || !ids.contains(&t.to) {
            return Err("Неизвестное состояние перехода".into());
        }
        let rule = Rule {
            to: t.to,
            write: cell(t.output.as_deref().ok_or("Нет символа записи")?)?,
            direction: t.direction.ok_or("Нет направления")?,
        };
        if rules.insert((t.from, cell(&t.symbol)?), rule).is_some() {
            return Err("Повтор правила перехода".into());
        }
    }
    Ok(Machine {
        initial,
        finals: states
            .iter()
            .filter(|s| s.isFinal == Some(true))
            .map(|s| s.id)
            .collect(),
        rules,
    })
}
#[derive(Serialize)]
#[allow(non_snake_case)]
pub struct Step {
    from: i32,
    to: i32,
    read: String,
    write: String,
    direction: Direction,
    headBefore: i64,
    headAfter: i64,
}
#[derive(Serialize)]
pub struct Cell {
    position: i64,
    symbol: char,
}
#[derive(Serialize)]
#[allow(non_snake_case)]
pub struct ResultData {
    pub outcome: &'static str,
    pub stepCount: u32,
    pub stateId: i32,
    pub head: i64,
    pub tape: Vec<Cell>,
    pub steps: Vec<Step>,
}
#[derive(Serialize)]
#[allow(non_snake_case)]
pub struct Line {
    pub line: String,
    pub outcome: &'static str,
    pub stepCount: u32,
}

impl Machine {
    /// Выполняет вход с ограничением шагов и при необходимости собирает трассу.
    pub(super) fn run(&self, input: &str, limit: u32, detail: bool) -> ResultData {
        let mut tape: BTreeMap<i64, char> = (0..).zip(input.chars()).collect();
        let mut head = 0;
        let mut state = self.initial;
        let mut count = 0;
        let mut steps = Vec::new();
        let outcome = loop {
            if self.finals.contains(&state) {
                break "accepted";
            }
            let read = tape.get(&head).copied();
            let Some(rule) = self.rules.get(&(state, read)) else {
                break "rejected";
            };
            if count == limit {
                break "stepLimit";
            }
            let before = head;
            if let Some(ch) = rule.write {
                tape.insert(head, ch);
            } else {
                tape.remove(&head);
            }
            head += match rule.direction {
                Direction::L => -1,
                Direction::R => 1,
                Direction::S => 0,
            };
            if detail {
                steps.push(Step {
                    from: state,
                    to: rule.to,
                    read: read.into_iter().collect(),
                    write: rule.write.into_iter().collect(),
                    direction: rule.direction,
                    headBefore: before,
                    headAfter: head,
                });
            }
            state = rule.to;
            count += 1;
        };
        ResultData {
            outcome,
            stepCount: count,
            stateId: state,
            head,
            steps,
            tape: if detail {
                tape.into_iter()
                    .map(|(position, symbol)| Cell { position, symbol })
                    .collect()
            } else {
                Vec::new()
            },
        }
    }
}

/// Разбирает направление движения головки.
pub(super) fn parse_direction(value: &str) -> Result<Direction, String> {
    match value {
        "L" => Ok(Direction::L),
        "R" => Ok(Direction::R),
        "S" => Ok(Direction::S),
        _ => Err("Некорректное направление".into()),
    }
}
