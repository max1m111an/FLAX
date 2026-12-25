//! Общие доменные типы: serde DTO (контракт Rust <-> фронтенд) и
//! вспомогательные функции над ними.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};

/// Символ эпсилон-перехода. Никогда не входит во входной алфавит.
pub const EPSILON: &str = "$";

/// Проверяет, что метка перехода непустая, и возвращает её строкой.
///
/// Метка может содержать любое число символов: переход читает её целиком как
/// один фрагмент входной цепочки (как в JFLAP). `what` описывает поле в
/// сообщении об ошибке.
pub fn check_label(text: &str, what: &str) -> Result<String, String> {
    if text.is_empty() {
        return Err(format!("{} '{}' не может быть пустым", what, text));
    }
    Ok(text.to_string())
}

/// Проверяет, что метка `label` целиком совпадает с фрагментом входа `input`,
/// начинающимся с позиции `pos`, и возвращает позицию сразу после прочитанной
/// метки. Пустая метка не совпадает никогда; eps-метка `$` не сдвигает позицию.
pub fn match_label(input: &[String], pos: usize, label: &str) -> Option<usize> {
    if label.is_empty() {
        return None;
    }
    if label == EPSILON {
        return Some(pos);
    }
    let mut next = pos;
    for ch in label.chars() {
        if input.get(next) != Some(&ch.to_string()) {
            return None;
        }
        next += 1;
    }
    Some(next)
}

// ---------------------------------------------------------------------------
// Serde DTO (контракт сериализации с фронтендом)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct StateData {
    pub id: i32,
    pub label: String,
    pub x: f32,
    pub y: f32,
    pub isInitial: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub isFinal: Option<bool>,
    /// Выходной символ для машины Мура
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Direction {
    L,
    R,
    S,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransitionData {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pop: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub push: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub direction: Option<Direction>,
    pub id: i32,
    pub from: i32,
    pub to: i32,
    pub symbol: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output: Option<String>,
}

impl TransitionData {
    /// Создаёт правило магазина с обязательными метками чтения, снятия и помещения.
    pub fn new_pda(id: i32, from: i32, to: i32, read: String, pop: String, push: String) -> Self {
        Self {
            pop: Some(pop),
            push: Some(push),
            ..Self::new(id, from, to, read, None)
        }
    }

    /// Создаёт переход FA, Мили или Мура с указанной меткой и необязательным выходом.
    pub fn new(id: i32, from: i32, to: i32, symbol: String, output: Option<String>) -> Self {
        Self {
            id,
            from,
            to,
            symbol,
            output,
            direction: None,
            pop: None,
            push: None,
        }
    }

    /// Создаёт правило Тьюринга с символами чтения и записи и направлением головки.
    pub fn new_turing(
        id: i32,
        from: i32,
        to: i32,
        read: String,
        write: String,
        direction: Direction,
    ) -> Self {
        Self {
            direction: Some(direction),
            ..Self::new(id, from, to, read, Some(write))
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub enum AutomatonType {
    FA,
    MEALY,
    MOORE,
    #[allow(clippy::upper_case_acronyms)]
    PDA,
    TURING,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct AutomatonData {
    pub id: i32,
    pub name: String,
    #[serde(default)]
    pub automatonType: AutomatonType,
    pub states: Vec<StateData>,
    pub transitions: Vec<TransitionData>,
}

impl Default for AutomatonType {
    fn default() -> Self {
        AutomatonType::FA
    }
}

/// Собирает входной алфавит из переходов: уникальные не-eps метки `symbol` в
/// порядке первого появления. Метка — это целиком читаемая переходом строка,
/// а не один символ.
pub fn alphabet_from_transitions(transitions: &[TransitionData]) -> Vec<String> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut alphabet: Vec<String> = Vec::new();
    for t in transitions {
        if t.symbol != EPSILON && seen.insert(t.symbol.clone()) {
            alphabet.push(t.symbol.clone());
        }
    }
    alphabet
}

impl AutomatonData {
    /// Входной алфавит, выведенный из переходов (единый источник правды —
    /// отдельное поле не хранится; алфавит всегда отражает текущие переходы).
    #[allow(dead_code)]
    pub fn get_alphabet(&self) -> Vec<String> {
        alphabet_from_transitions(&self.transitions)
    }
}

/// Ошибка команды: числовой код и сообщение. Все неуспешные команды
/// возвращают её как `Err`, поэтому `invoke` отклоняется с этим объектом.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Response {
    pub status: u32,
    pub message: String,
}

/// Результат загрузки файла: признак автомата и загруженные данные.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct LoadedFile {
    pub isAutomaton: bool,
    pub data: AutomatonData,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RunStep {
    pub from: i32,
    pub symbol: String,
    pub to: i32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct Trace {
    pub steps: Vec<RunStep>,
    pub isFinal: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MealyRunStep {
    pub from: i32,
    pub symbol: String,
    pub to: i32,
    pub output: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MealyRunResult {
    pub output: String,
    pub steps: Vec<MealyRunStep>,
}

/// Результат одной строки пакетного прогона машины Мили (без шагов).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct MealyLineTest {
    pub line: String,
    pub output: String,
    pub isComplete: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MooreRunStep {
    pub from: i32,
    pub symbol: String,
    pub to: i32,
    pub output: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MooreRunResult {
    pub output: String,
    pub steps: Vec<MooreRunStep>,
}

/// Результат одной строки пакетного прогона машины Мура (без шагов).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct MooreLineTest {
    pub line: String,
    pub output: String,
    pub isComplete: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[allow(non_snake_case)]
pub struct LineTest {
    pub line: String,
    pub isFinal: bool,
    pub correctSymbols: usize,
}

/// Выход нового состояния Мура, включая начальное q0.
pub(crate) const DEFAULT_MOORE_OUTPUT: &str = "$";

/// Отклоняет eps среди входной и выходной меток перехода преобразователя.
pub(crate) fn reject_eps(input: &str, output: Option<&str>, machine: &str) -> Result<(), String> {
    if input == EPSILON || output == Some(EPSILON) {
        return Err(format!("Машина {} не поддерживает eps-переходы", machine));
    }
    Ok(())
}

/// Проверяет уникальность входа в состоянии, пропуская редактируемый переход.
pub(crate) fn check_unique_input(
    transitions: &[TransitionData],
    from: i32,
    input: &str,
    editing: Option<i32>,
) -> Result<(), String> {
    if transitions
        .iter()
        .any(|t| Some(t.id) != editing && t.from == from && t.symbol == input)
    {
        return Err(format!(
            "Переход из q{} по входу '{}' уже существует",
            from, input
        ));
    }
    Ok(())
}
