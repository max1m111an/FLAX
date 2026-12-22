//! Тесты машин Мура.

use std::collections::{HashMap, HashSet};

use crate::core::automaton::AutomatonStore;
use crate::core::types::{AutomatonData, AutomatonType, StateData};
use crate::fa::api::remove_transitions;
use crate::fa::types::EPSILON;
use crate::moore::api::{
    add_moore_transition, create_new_moore, update_moore_transition,
};
use crate::moore::types::{MMr, MooreTransition};

fn moore_entry() -> AutomatonData {
    AutomatonData {
        id: 2,
        name: "M".to_string(),
        automatonType: AutomatonType::MOORE,
        states: vec![
            StateData {
                id: 0,
                label: "q0".to_string(),
                x: 0.0,
                y: 0.0,
                isInitial: true,
                isFinal: None,
                output: Some("0".to_string()),
            },
            StateData {
                id: 1,
                label: "q1".to_string(),
                x: 200.0,
                y: 0.0,
                isInitial: false,
                isFinal: None,
                output: Some("1".to_string()),
            },
        ],
        transitions: vec![],
    }
}

#[test]
fn builder_creates_valid_mmr() {
    let mmr = MMr::builder()
        .set_initial(0, "0")
        .state(1, "1")
        .transition(0, "a", 1)
        .build()
        .expect("машина должна собраться");

    assert_eq!(mmr.initial_state(), 0);
    assert_eq!(mmr.output_of(0), Some("0"));
    assert_eq!(mmr.output_of(1), Some("1"));
    assert_eq!(mmr.step(0, "a"), Some(1));
    assert!(mmr.input_alphabet().contains("a"));
    assert!(mmr.output_alphabet().contains("0"));
    assert!(mmr.output_alphabet().contains("1"));
}

#[test]
fn builder_fails_without_initial() {
    let result = MMr::builder().state(0, "0").build();
    assert!(result.is_err());
}

#[test]
fn new_fails_when_state_has_no_output() {
    let result = MMr::new(
        HashSet::from([0, 1]),
        HashSet::from(["a".to_string()]),
        HashSet::from(["0".to_string()]),
        vec![MooreTransition::new(0, "a", 1)],
        HashMap::from([(0, "0".to_string())]),
        0,
    );
    assert!(result.is_err());
}

#[test]
fn new_fails_on_conflicting_state_input_pair() {
    let result = MMr::new(
        HashSet::from([0, 1]),
        HashSet::from(["a".to_string()]),
        HashSet::from(["0".to_string(), "1".to_string()]),
        vec![
            MooreTransition::new(0, "a", 1),
            MooreTransition::new(0, "a", 0),
        ],
        HashMap::from([(0, "0".to_string()), (1, "1".to_string())]),
        0,
    );
    assert!(result.is_err());
}

#[test]
fn create_new_returns_ok_with_single_initial_state() {
    let store = AutomatonStore::new();
    let automaton = create_new_moore(&store, None);

    assert_eq!(automaton.name, "Мура");
    assert!(matches!(automaton.automatonType, AutomatonType::MOORE));
    assert_eq!(automaton.states.len(), 1);
    assert_eq!(automaton.states[0].label, "q0");
    assert!(automaton.states[0].isInitial);
    assert!(automaton.states[0].isFinal.is_none());
    assert_eq!(automaton.states[0].output.as_deref(), Some(EPSILON));
    assert!(automaton.transitions.is_empty());
}

#[test]
fn create_new_uses_given_name() {
    let store = AutomatonStore::new();
    let automaton = create_new_moore(&store, Some("Машина Мура".to_string()));
    assert_eq!(automaton.name, "Машина Мура");
}

#[test]
fn create_new_assigns_fresh_ids() {
    let store = AutomatonStore::new();
    let first = create_new_moore(&store, None);
    let second = create_new_moore(&store, None);
    assert_ne!(first.id, second.id);
}

#[test]
fn add_transition_stores_input_without_output() {
    let mut entry = moore_entry();

    let created = add_moore_transition(&mut entry, 0, 1, "a").expect("переход должен создаться");

    assert_eq!(created.from, 0);
    assert_eq!(created.to, 1);
    assert_eq!(created.symbol, "a");
    assert_eq!(created.output, None);
    assert_eq!(entry.transitions.len(), 1);
}

#[test]
fn add_transition_assigns_fresh_ids() {
    let mut entry = moore_entry();

    let first = add_moore_transition(&mut entry, 0, 1, "a").expect("первый переход");
    let second = add_moore_transition(&mut entry, 1, 0, "b").expect("второй переход");

    assert_ne!(first.id, second.id);
    assert_eq!(entry.transitions.len(), 2);
}

#[test]
fn add_transition_fails_on_unknown_states() {
    let mut entry = moore_entry();

    assert!(add_moore_transition(&mut entry, 99, 1, "a").is_err());
    assert!(add_moore_transition(&mut entry, 0, 99, "a").is_err());
    assert!(entry.transitions.is_empty());
}

#[test]
fn add_transition_fails_on_conflicting_input_from_same_state() {
    let mut entry = moore_entry();
    add_moore_transition(&mut entry, 0, 1, "a").expect("первый переход");

    let err = add_moore_transition(&mut entry, 0, 0, "a").expect_err("конфликт должен падать");
    assert!(err.contains("уже существует"));
    assert_eq!(entry.transitions.len(), 1);
}

#[test]
fn add_transition_fails_on_epsilon_input() {
    let mut entry = moore_entry();

    assert!(add_moore_transition(&mut entry, 0, 1, "$").is_err());
    assert!(entry.transitions.is_empty());
}

#[test]
fn update_transition_changes_symbol() {
    let mut entry = moore_entry();
    let created = add_moore_transition(&mut entry, 0, 1, "a").expect("переход");

    let updated = update_moore_transition(&mut entry, created.id, Some("b".to_string())).expect("обновление");

    assert_eq!(updated.symbol, "b");
    assert_eq!(updated.output, None);
    assert_eq!(updated.from, 0);
    assert_eq!(updated.to, 1);
    assert_eq!(entry.transitions[0].symbol, "b");
}

#[test]
fn update_transition_rejects_conflict() {
    let mut entry = moore_entry();
    add_moore_transition(&mut entry, 0, 1, "a").expect("первый переход");
    let second = add_moore_transition(&mut entry, 0, 0, "b").expect("второй переход");

    let err = update_moore_transition(&mut entry, second.id, Some("a".to_string()))
        .expect_err("конфликт должен падать");
    assert!(err.contains("уже существует"));
}

#[test]
fn update_transition_rejects_epsilon() {
    let mut entry = moore_entry();
    let created = add_moore_transition(&mut entry, 0, 1, "a").expect("переход");

    assert!(update_moore_transition(&mut entry, created.id, Some("$".to_string())).is_err());
    assert_eq!(entry.transitions[0].symbol, "a");
}

#[test]
fn remove_transition_removes_only_requested_ids() {
    let mut entry = moore_entry();
    let first = add_moore_transition(&mut entry, 0, 1, "a").expect("первый переход");
    let second = add_moore_transition(&mut entry, 1, 0, "b").expect("второй переход");

    remove_transitions(&mut entry, &[first.id]).expect("удаление");

    assert_eq!(entry.transitions.len(), 1);
    assert_eq!(entry.transitions[0].id, second.id);
}

#[test]
fn remove_automaton_removes_created_moore() {
    let store = AutomatonStore::new();
    let automaton = create_new_moore(&store, None);

    let removed = store.remove(automaton.id);
    assert!(removed.is_some());
    assert!(store.get(automaton.id).is_none());
}

#[test]
fn add_transition_keeps_whole_label_and_unicode() {
    let mut entry = moore_entry();

    let created = add_moore_transition(&mut entry, 0, 1, "123").expect("метка целиком");
    assert_eq!(created.symbol, "123");

    let unicode = add_moore_transition(&mut entry, 1, 0, "λ→").expect("unicode-метка");
    assert_eq!(unicode.symbol, "λ→");

    let alphabet = entry.get_alphabet();
    assert!(alphabet.iter().any(|label| label == "123"));
    assert!(alphabet.iter().any(|label| label == "λ→"));
    assert!(!alphabet.iter().any(|label| label == "1"));
}

#[test]
fn add_transition_rejects_empty_and_duplicate_whole_label() {
    let mut entry = moore_entry();
    assert!(add_moore_transition(&mut entry, 0, 1, "").is_err());
    assert!(entry.transitions.is_empty());

    add_moore_transition(&mut entry, 0, 1, "12").expect("первая метка");
    add_moore_transition(&mut entry, 1, 0, "12").expect("та же метка из другого состояния");
    assert!(add_moore_transition(&mut entry, 0, 0, "12").is_err());
    add_moore_transition(&mut entry, 0, 0, "123").expect("перекрывающаяся, но другая метка");

    let created = entry.transitions[0].clone();
    assert!(update_moore_transition(&mut entry, created.id, Some(String::new())).is_err());
    assert_eq!(entry.transitions[0].symbol, "12");
}

#[test]
fn mmr_step_matches_the_whole_label() {
    let mmr = MMr::builder()
        .set_initial(0, "0")
        .state(1, "1")
        .transition(0, "123", 1)
        .build()
        .expect("машина должна собраться");

    assert_eq!(mmr.step(0, "123"), Some(1));
    assert_eq!(mmr.step(0, "12"), None);
    assert!(mmr.input_alphabet().contains("123"));
    assert!(!mmr.input_alphabet().contains("1"));
}
