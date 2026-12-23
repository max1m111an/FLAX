//! Машина Мура: детерминированный преобразователь, выдающий выходной символ
//! в каждом состоянии.
//!
//! В отличие от машины Мили, выход принадлежит состоянию (а не переходу), поэтому
//! переход задаётся как `(from, input) -> to`, а выход определяется состоянием.

use crate::core::types::{MooreRunStep, match_label};
use std::collections::{HashMap, HashSet};

/// Один переход машины Мура: в состоянии `from`, прочитав `input`, перейти в `to`.
/// Входная метка — целая строка любой ненулевой длины, читаемая за один шаг.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct MooreTransition {
    pub from: i32,
    pub input: String,
    pub to: i32,
}

#[allow(dead_code)]
impl MooreTransition {
    pub fn new(from: i32, input: impl Into<String>, to: i32) -> Self {
        MooreTransition {
            from,
            input: input.into(),
            to,
        }
    }
}

/// Машина Мура. Поля приватные; используйте методы доступа или `MooreBuilder`.
#[allow(dead_code)]
#[derive(Debug, Clone)]
pub struct MMr {
    states: HashSet<i32>,
    input_alphabet: HashSet<String>,
    output_alphabet: HashSet<String>,
    /// `(from, input) -> to`. Ключ обеспечивает детерминизм.
    transitions: HashMap<(i32, String), i32>,
    /// `state -> output`.
    state_outputs: HashMap<i32, String>,
    initial_state: i32,
}

#[allow(dead_code)]
impl MMr {
    /// Проверяет данные и строит машину. `transitions` принимается списком, чтобы
    /// конфликтующие пары `(from, input)` выдавались как ошибка, а не молча
    /// перезаписывались.
    pub fn new(
        states: HashSet<i32>,
        input_alphabet: HashSet<String>,
        output_alphabet: HashSet<String>,
        transitions: Vec<MooreTransition>,
        state_outputs: HashMap<i32, String>,
        initial_state: i32,
    ) -> Result<Self, String> {
        if !states.contains(&initial_state) {
            return Err(format!(
                "Начальное состояние '{}' не найдено в множестве состояний",
                initial_state
            ));
        }

        for state in &states {
            let Some(output) = state_outputs.get(state) else {
                return Err(format!("Состояние '{}' не имеет выходного символа", state));
            };
            if output.is_empty() {
                return Err(format!("Состояние '{}' не имеет выходного символа", state));
            }
            if !output_alphabet.contains(output) {
                return Err(format!(
                    "Выходной символ '{}' состояния '{}' не принадлежит выходному алфавиту",
                    output, state
                ));
            }
        }
        for state in state_outputs.keys() {
            if !states.contains(state) {
                return Err(format!(
                    "Выход задан для неизвестного состояния '{}'",
                    state
                ));
            }
        }

        let mut map: HashMap<(i32, String), i32> = HashMap::new();
        for t in &transitions {
            if !states.contains(&t.from) {
                return Err(format!(
                    "Исходное состояние '{}' перехода не найдено в множестве состояний",
                    t.from
                ));
            }
            if !states.contains(&t.to) {
                return Err(format!(
                    "Целевое состояние '{}' перехода не найдено в множестве состояний",
                    t.to
                ));
            }
            if !input_alphabet.contains(&t.input) {
                return Err(format!(
                    "Входной символ '{}' не принадлежит входному алфавиту",
                    t.input
                ));
            }
            if map.insert((t.from, t.input.clone()), t.to).is_some() {
                return Err(format!(
                    "Повторяющийся переход из состояния '{}' по символу '{}' — машина Мура должна быть детерминированной",
                    t.from, t.input
                ));
            }
        }

        Ok(MMr {
            states,
            input_alphabet,
            output_alphabet,
            transitions: map,
            state_outputs,
            initial_state,
        })
    }

    pub fn builder() -> MooreBuilder {
        MooreBuilder::new()
    }

    pub fn states(&self) -> &HashSet<i32> {
        &self.states
    }

    pub fn input_alphabet(&self) -> &HashSet<String> {
        &self.input_alphabet
    }

    pub fn output_alphabet(&self) -> &HashSet<String> {
        &self.output_alphabet
    }

    pub fn transitions(&self) -> &HashMap<(i32, String), i32> {
        &self.transitions
    }

    pub fn state_outputs(&self) -> &HashMap<i32, String> {
        &self.state_outputs
    }

    pub fn initial_state(&self) -> i32 {
        self.initial_state
    }

    pub fn output_of(&self, state: i32) -> Option<&str> {
        self.state_outputs.get(&state).map(String::as_str)
    }

    /// Шаг по целой входной метке: одна строка метки читается за один переход.
    pub fn step(&self, from: i32, input: &str) -> Option<i32> {
        self.transitions
            .iter()
            .find_map(|((state, label), value)| (*state == from && label == input).then_some(value))
            .copied()
    }
    /// Находит длиннейшую входную метку в позиции pos и возвращает следующую позицию.
    pub fn step_at(&self, from: i32, input: &[String], pos: usize) -> Option<(String, i32, usize)> {
        self.transitions
            .iter()
            .filter(|((state, label), _)| *state == from && label != crate::fa::types::EPSILON)
            .filter_map(|((_, label), to)| Some((label, to, match_label(input, pos, label)?)))
            .max_by_key(|(_, _, end)| *end)
            .map(|(label, to, end)| (label.clone(), *to, end))
    }
    /// Читает вход до первого несовпадения и возвращает шаги и выход посещённых состояний.
    pub fn run(&self, input: &[String]) -> (Vec<MooreRunStep>, String) {
        let mut state = self.initial_state;
        let mut output = self.state_outputs[&state].clone();
        let mut steps = Vec::new();
        let mut pos = 0;
        while pos < input.len() {
            let Some((symbol, to, end)) = self.step_at(state, input, pos) else {
                break;
            };
            let emitted = &self.state_outputs[&to];
            output.push_str(emitted);
            steps.push(MooreRunStep {
                from: state,
                symbol,
                to,
                output: emitted.clone(),
            });
            pos = end;
            state = to;
        }
        (steps, output)
    }
}

/// Fluent-билдер для [`MMr`], аналог `MealyBuilder`.
#[allow(dead_code)]
#[derive(Debug, Default, Clone)]
pub struct MooreBuilder {
    states: HashSet<i32>,
    input_alphabet: HashSet<String>,
    output_alphabet: HashSet<String>,
    transitions: Vec<MooreTransition>,
    state_outputs: HashMap<i32, String>,
    initial_state: Option<i32>,
}

#[allow(dead_code)]
impl MooreBuilder {
    pub fn new() -> Self {
        MooreBuilder::default()
    }

    pub fn state(mut self, state: i32, output: impl Into<String>) -> Self {
        let output = output.into();
        self.states.insert(state);
        self.output_alphabet.insert(output.clone());
        self.state_outputs.insert(state, output);
        self
    }

    pub fn input(mut self, symbol: impl Into<String>) -> Self {
        self.input_alphabet.insert(symbol.into());
        self
    }

    pub fn inputs(mut self, symbols: &[String]) -> Self {
        for symbol in symbols {
            self.input_alphabet.insert(symbol.clone());
        }
        self
    }

    pub fn set_initial(mut self, state: i32, output: impl Into<String>) -> Self {
        let output = output.into();
        self = self.state(state, output.clone());
        self.initial_state = Some(state);
        self
    }

    pub fn transition(mut self, from: i32, input: impl Into<String>, to: i32) -> Self {
        // `to` должен быть объявлен через state/set_initial, чтобы иметь output.
        // Добавляем в states, но выход валидируется в build/new.
        self.states.insert(from);
        self.states.insert(to);
        let input = input.into();
        self.input_alphabet.insert(input.clone());
        self.transitions.push(MooreTransition::new(from, input, to));
        self
    }

    pub fn build(self) -> Result<MMr, String> {
        let initial_state = self.initial_state.ok_or("Не указано начальное состояние")?;
        MMr::new(
            self.states,
            self.input_alphabet,
            self.output_alphabet,
            self.transitions,
            self.state_outputs,
            initial_state,
        )
    }
}
