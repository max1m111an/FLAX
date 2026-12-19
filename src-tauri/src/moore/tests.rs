//! Тесты машин Мура (текущий скоуп: типы + create/remove).

use std::collections::{HashMap, HashSet};

use crate::core::automaton::AutomatonStore;
use crate::core::types::AutomatonType;
use crate::moore::api::create_new_moore;
use crate::moore::types::{MMr, MooreTransition};

#[test]
fn builder_creates_valid_mmr() {
    let mmr = MMr::builder()
        .set_initial(0, "0")
        .state(1, "1")
        .transition(0, 'a', 1)
        .build()
        .expect("машина должна собраться");

    assert_eq!(mmr.initial_state(), 0);
    assert_eq!(mmr.output_of(0), Some("0"));
    assert_eq!(mmr.output_of(1), Some("1"));
    assert_eq!(mmr.step(0, 'a'), Some(1));
    assert!(mmr.input_alphabet().contains(&'a'));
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
        HashSet::from(['a']),
        HashSet::from(["0".to_string()]),
        vec![MooreTransition::new(0, 'a', 1)],
        HashMap::from([(0, "0".to_string())]),
        0,
    );
    assert!(result.is_err());
}

#[test]
fn new_fails_on_conflicting_state_input_pair() {
    let result = MMr::new(
        HashSet::from([0, 1]),
        HashSet::from(['a']),
        HashSet::from(["0".to_string(), "1".to_string()]),
        vec![
            MooreTransition::new(0, 'a', 1),
            MooreTransition::new(0, 'a', 0),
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
    assert_eq!(automaton.states[0].output.as_deref(), Some("0"));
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
fn remove_automaton_removes_created_moore() {
    let store = AutomatonStore::new();
    let automaton = create_new_moore(&store, None);

    let removed = store.remove(automaton.id);
    assert!(removed.is_some());
    assert!(store.get(automaton.id).is_none());
}
