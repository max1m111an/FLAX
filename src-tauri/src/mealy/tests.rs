//! Модульные тесты реализации машины Мили и вспомогательных функций её команд.

use std::collections::HashSet;

use crate::core::automaton::AutomatonStore;
use crate::core::types::{AutomatonData, MealyRunStep, StateData, TransitionData};
use crate::fa::api::remove_transitions;
use crate::mealy::api::{
    add_mealy_transition, create_new_mealy, data_to_mm, multi_run_mealy, run_mealy,
    update_mealy_transition,
};
use crate::mealy::types::{MMl, MealyTransition};

fn mealy_entry() -> AutomatonData {
    AutomatonData {
        id: 2,
        name: "R".to_string(),
        automatonType: crate::core::types::AutomatonType::MEALY,
        states: vec![
            StateData {
                id: 0,
                label: "q0".to_string(),
                x: 0.0,
                y: 0.0,
                isInitial: true,
                isFinal: None,
                output: None,
            },
            StateData {
                id: 1,
                label: "q1".to_string(),
                x: 200.0,
                y: 0.0,
                isInitial: false,
                isFinal: None,
                output: None,
            },
        ],
        transitions: vec![],
    }
}

/// Машина из двух состояний: `0 --a/1--> 1 --b/0--> 0`.
fn run_entry() -> AutomatonData {
    let mut entry = mealy_entry();
    add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "1".to_string()).expect("переход a");
    add_mealy_transition(&mut entry, 1, 0, "b".to_string(), "0".to_string()).expect("переход b");
    entry
}

#[test]
fn builder_creates_valid_mm() {
    let mml = MMl::builder()
        .state(0)
        .state(1)
        .set_initial(0)
        .transition(0, "a".to_string(), 1, "0".to_string())
        .build();
    assert!(mml.is_ok());
    let mml = mml.unwrap();
    assert_eq!(mml.states().len(), 2);
    assert_eq!(mml.initial_state(), 0);
}

#[test]
fn builder_fails_without_initial() {
    let result = MMl::builder()
        .state(0)
        .transition(0, "a".to_string(), 1, "0".to_string())
        .build();
    assert!(result.is_err());
}

#[test]
fn builder_registers_input_output_and_states() {
    let mml = MMl::builder()
        .set_initial(0)
        .transition(0, "a".to_string(), 1, "1".to_string())
        .build()
        .unwrap();

    assert!(mml.input_alphabet().contains("a"));
    assert!(mml.output_alphabet().contains("1"));
    assert!(mml.states().contains(&0));
    assert!(mml.states().contains(&1));
}

#[test]
fn builder_accepts_explicit_alphabets() {
    let mml = MMl::builder()
        .inputs(&["a".to_string(), "b".to_string()])
        .outputs(&["0".to_string(), "1".to_string()])
        .set_initial(0)
        .build()
        .unwrap();

    assert_eq!(mml.input_alphabet().len(), 2);
    assert_eq!(mml.output_alphabet().len(), 2);
    assert_eq!(mml.transitions().len(), 0);
}

#[test]
fn new_fails_when_initial_missing() {
    let result = MMl::new(
        HashSet::from([0]),
        HashSet::from(["a".to_string()]),
        HashSet::from(["0".to_string()]),
        Vec::new(),
        99,
    );
    assert!(result.is_err());
}

#[test]
fn new_fails_on_unknown_transition_state() {
    let states = HashSet::from([0]);
    let inputs = HashSet::from(["a".to_string()]);
    let outputs = HashSet::from(["0".to_string()]);

    let bad_from = MMl::new(
        states.clone(),
        inputs.clone(),
        outputs.clone(),
        vec![MealyTransition::new(
            99,
            "a".to_string(),
            0,
            "0".to_string(),
        )],
        0,
    );
    assert!(bad_from.is_err());

    let bad_to = MMl::new(
        states,
        inputs,
        outputs,
        vec![MealyTransition::new(
            0,
            "a".to_string(),
            99,
            "0".to_string(),
        )],
        0,
    );
    assert!(bad_to.is_err());
}

#[test]
fn new_fails_on_input_outside_alphabet() {
    let result = MMl::new(
        HashSet::from([0, 1]),
        HashSet::from(["a".to_string()]),
        HashSet::from(["0".to_string()]),
        vec![MealyTransition::new(0, "b".to_string(), 1, "0".to_string())],
        0,
    );
    assert!(result.is_err());
}

#[test]
fn new_fails_on_output_outside_alphabet() {
    let result = MMl::new(
        HashSet::from([0, 1]),
        HashSet::from(["a".to_string()]),
        HashSet::from(["0".to_string()]),
        vec![MealyTransition::new(0, "a".to_string(), 1, "9".to_string())],
        0,
    );
    assert!(result.is_err());
}

#[test]
fn new_fails_on_conflicting_state_input_pair() {
    let result = MMl::new(
        HashSet::from([0, 1]),
        HashSet::from(["a".to_string()]),
        HashSet::from(["0".to_string(), "1".to_string()]),
        vec![
            MealyTransition::new(0, "a".to_string(), 1, "0".to_string()),
            MealyTransition::new(0, "a".to_string(), 0, "1".to_string()),
        ],
        0,
    );
    assert!(result.is_err());
}

#[test]
fn step_returns_target_and_output() {
    let mml = MMl::builder()
        .set_initial(0)
        .transition(0, "a".to_string(), 1, "1".to_string())
        .transition(1, "b".to_string(), 0, "0".to_string())
        .build()
        .unwrap();

    assert_eq!(mml.step(0, "a"), Some((1, "1".to_string())));
    assert_eq!(mml.step(1, "b"), Some((0, "0".to_string())));
    assert_eq!(mml.step(0, "b"), None);
    assert_eq!(mml.step(1, "a"), None);
}

#[test]
fn create_new_returns_ok_with_single_initial_state() {
    let store = AutomatonStore::new();
    let automaton = create_new_mealy(&store, None);

    assert_eq!(automaton.name, "Мили");
    assert!(matches!(
        automaton.automatonType,
        crate::core::types::AutomatonType::MEALY
    ));
    assert_eq!(automaton.states.len(), 1);
    assert_eq!(automaton.states[0].label, "q0");
    assert!(automaton.states[0].isInitial);
    assert!(automaton.states[0].isFinal.is_none());
    assert!(automaton.transitions.is_empty());
    assert!(automaton.get_alphabet().is_empty());
}

#[test]
fn create_new_uses_given_name() {
    let store = AutomatonStore::new();
    let automaton = create_new_mealy(&store, Some("Машина 1".to_string()));

    assert_eq!(automaton.name, "Машина 1");
}

#[test]
fn create_new_assigns_fresh_ids() {
    let store = AutomatonStore::new();

    let first = create_new_mealy(&store, None);
    let second = create_new_mealy(&store, None);

    assert_ne!(first.id, second.id);
}

#[test]
fn add_transition_stores_output_and_extends_alphabet() {
    let mut entry = mealy_entry();

    let created = add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "1".to_string())
        .expect("переход должен создаться");

    assert_eq!(created.from, 0);
    assert_eq!(created.to, 1);
    assert_eq!(created.symbol, "a".to_string());
    assert_eq!(created.output, Some("1".to_string()));
    assert_eq!(entry.transitions.len(), 1);
    assert_eq!(entry.get_alphabet(), vec!["a".to_string()]);
}

#[test]
fn add_transition_assigns_fresh_ids() {
    let mut entry = mealy_entry();

    let first = add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string())
        .expect("первый переход");
    let second = add_mealy_transition(&mut entry, 1, 0, "b".to_string(), "1".to_string())
        .expect("второй переход");

    assert_ne!(first.id, second.id);
    assert_eq!(entry.transitions.len(), 2);
}

#[test]
fn add_transition_fails_on_unknown_states() {
    let mut entry = mealy_entry();

    assert!(add_mealy_transition(&mut entry, 99, 1, "a".to_string(), "0".to_string()).is_err());
    assert!(add_mealy_transition(&mut entry, 0, 99, "a".to_string(), "0".to_string()).is_err());
    assert!(entry.transitions.is_empty());
    assert!(entry.get_alphabet().is_empty());
}

#[test]
fn add_transition_fails_on_conflicting_input() {
    let mut entry = mealy_entry();
    add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string())
        .expect("первый переход");

    let err = add_mealy_transition(&mut entry, 0, 0, "a".to_string(), "1".to_string())
        .expect_err("конфликт должен падать");

    assert!(err.contains('a'));
    assert_eq!(entry.transitions.len(), 1);
    assert_eq!(entry.transitions[0].output, Some("0".to_string()));
}

#[test]
fn add_transition_rejects_epsilon() {
    let mut entry = mealy_entry();

    assert!(add_mealy_transition(&mut entry, 0, 1, "$".to_string(), "0".to_string()).is_err());
    assert!(add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "$".to_string()).is_err());
    assert!(entry.transitions.is_empty());
}

#[test]
fn add_transition_accepts_multi_char_labels() {
    let mut entry = mealy_entry();

    let first = add_mealy_transition(&mut entry, 0, 1, "123".to_string(), "01".to_string())
        .expect("вход и выход могут быть строками любой длины");
    assert_eq!(first.symbol, "123");
    assert_eq!(first.output, Some("01".to_string()));
    let second =
        add_mealy_transition(&mut entry, 1, 0, "b".to_string(), "0".to_string()).expect("b");
    assert_eq!(second.symbol, "b");
    assert_eq!(
        entry.get_alphabet(),
        vec!["123".to_string(), "b".to_string()]
    );

    let updated = update_mealy_transition(
        &mut entry,
        first.id,
        Some("λ🙂".to_string()),
        Some("выход".to_string()),
    )
    .unwrap();
    assert_eq!(updated.symbol, "λ🙂");
    assert_eq!(updated.output.as_deref(), Some("выход"));
    assert!(update_mealy_transition(&mut entry, first.id, None, Some(String::new())).is_err());
    assert_eq!(entry.transitions[0].output.as_deref(), Some("выход"));
}

#[test]
fn added_transitions_build_mm_with_outputs() {
    let mut entry = mealy_entry();
    add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "1".to_string()).expect("a");
    add_mealy_transition(&mut entry, 1, 0, "b".to_string(), "0".to_string()).expect("b");

    let mut builder = MMl::builder().set_initial(0);
    for &s in entry.states.iter().map(|s| &s.id) {
        builder = builder.state(s);
    }
    for t in &entry.transitions {
        builder = builder.transition(
            t.from,
            t.symbol.clone(),
            t.to,
            t.output.clone().expect("выход задан"),
        );
    }
    let mml = builder
        .build()
        .expect("переходы Мили должны собираться в MMl");

    assert_eq!(mml.step(0, "a"), Some((1, "1".to_string())));
    assert_eq!(mml.step(1, "b"), Some((0, "0".to_string())));
}

#[test]
fn update_transition_changes_symbol_and_output() {
    let mut entry = mealy_entry();
    let created =
        add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string()).expect("переход");

    let updated = update_mealy_transition(
        &mut entry,
        created.id,
        Some("b".to_string()),
        Some("1".to_string()),
    )
    .expect("обновление");

    assert_eq!(updated.id, created.id);
    assert_eq!(updated.from, 0);
    assert_eq!(updated.to, 1);
    assert_eq!(updated.symbol, "b".to_string());
    assert_eq!(updated.output, Some("1".to_string()));
    assert_eq!(entry.transitions[0].symbol, "b".to_string());
    assert_eq!(entry.transitions[0].output, Some("1".to_string()));
}

#[test]
fn update_transition_keeps_fields_when_none() {
    let mut entry = mealy_entry();
    let created =
        add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string()).expect("переход");

    let updated = update_mealy_transition(&mut entry, created.id, None, None).expect("обновление");

    assert_eq!(updated.symbol, "a".to_string());
    assert_eq!(updated.output, Some("0".to_string()));
    assert_eq!(entry.get_alphabet(), vec!["a".to_string()]);
}

#[test]
fn update_transition_reflects_new_symbol_in_derived_alphabet() {
    let mut entry = mealy_entry();
    let created =
        add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string()).expect("переход");

    update_mealy_transition(&mut entry, created.id, Some("b".to_string()), None)
        .expect("обновление");

    assert_eq!(entry.get_alphabet(), vec!["b".to_string()]);
}

#[test]
fn update_transition_fails_on_unknown_transition() {
    let mut entry = mealy_entry();
    add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string()).expect("переход");

    let err = update_mealy_transition(&mut entry, 999, Some("b".to_string()), None)
        .expect_err("неизвестный переход должен падать");

    assert!(err.contains("999"));
    assert_eq!(entry.transitions.len(), 1);
    assert_eq!(entry.transitions[0].symbol, "a".to_string());
}

#[test]
fn update_transition_fails_on_conflicting_input() {
    let mut entry = mealy_entry();
    add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string())
        .expect("первый переход");
    let second = add_mealy_transition(&mut entry, 0, 0, "b".to_string(), "1".to_string())
        .expect("второй переход");

    let err = update_mealy_transition(&mut entry, second.id, Some("a".to_string()), None)
        .expect_err("конфликт по (from, input) должен падать");

    assert!(err.contains('a'));
    assert_eq!(entry.transitions[1].symbol, "b".to_string());
    assert_eq!(entry.transitions[1].output, Some("1".to_string()));
}

#[test]
fn update_transition_allows_same_symbol_from_other_state() {
    let mut entry = mealy_entry();
    add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string())
        .expect("первый переход");
    let second = add_mealy_transition(&mut entry, 1, 0, "b".to_string(), "1".to_string())
        .expect("второй переход");

    update_mealy_transition(&mut entry, second.id, Some("a".to_string()), None)
        .expect("другой источник не конфликтует");

    assert_eq!(entry.transitions[1].symbol, "a".to_string());
}

#[test]
fn update_transition_rejects_epsilon() {
    let mut entry = mealy_entry();
    let created =
        add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string()).expect("переход");

    assert!(update_mealy_transition(&mut entry, created.id, Some("$".to_string()), None).is_err());
    assert!(update_mealy_transition(&mut entry, created.id, None, Some("$".to_string())).is_err());
    assert_eq!(entry.transitions[0].symbol, "a".to_string());
    assert_eq!(entry.transitions[0].output, Some("0".to_string()));
}

#[test]
fn remove_transition_removes_by_id() {
    let mut entry = mealy_entry();
    let first = add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string())
        .expect("первый переход");
    let second = add_mealy_transition(&mut entry, 1, 0, "b".to_string(), "1".to_string())
        .expect("второй переход");

    remove_transitions(&mut entry, &[first.id]).expect("удаление");

    assert_eq!(entry.transitions.len(), 1);
    assert_eq!(entry.transitions[0].id, second.id);
    assert_eq!(entry.transitions[0].symbol, "b".to_string());
}

#[test]
fn remove_transition_fails_on_unknown_id() {
    let mut entry = mealy_entry();
    let created =
        add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string()).expect("переход");

    let err = remove_transitions(&mut entry, &[created.id + 1])
        .expect_err("неизвестный переход должен падать");

    assert!(err.contains(&(created.id + 1).to_string()));
    assert_eq!(entry.transitions.len(), 1);
}

#[test]
fn remove_transition_updates_derived_alphabet() {
    let mut entry = mealy_entry();
    let created =
        add_mealy_transition(&mut entry, 0, 1, "a".to_string(), "0".to_string()).expect("переход");

    remove_transitions(&mut entry, &[created.id]).expect("удаление");

    assert!(entry.transitions.is_empty());
    assert!(entry.get_alphabet().is_empty());
}

#[test]
fn mm_run_produces_output_and_steps() {
    let mml = MMl::builder()
        .set_initial(0)
        .transition(0, "a".to_string(), 1, "1".to_string())
        .transition(1, "b".to_string(), 0, "0".to_string())
        .build()
        .unwrap();

    let (steps, output) = mml.run(&["a".to_string(), "b".to_string()]);

    assert_eq!(output, "10");
    assert_eq!(
        steps,
        vec![
            MealyRunStep {
                from: 0,
                symbol: "a".to_string(),
                to: 1,
                output: "1".to_string(),
            },
            MealyRunStep {
                from: 1,
                symbol: "b".to_string(),
                to: 0,
                output: "0".to_string(),
            },
        ]
    );
}

#[test]
fn mm_run_stops_when_transition_missing() {
    let mml = MMl::builder()
        .set_initial(0)
        .transition(0, "a".to_string(), 1, "1".to_string())
        .build()
        .unwrap();

    let (steps, output) = mml.run(&["a".to_string(), "c".to_string()]);

    assert_eq!(output, "1");
    assert_eq!(steps.len(), 1);
    assert_eq!(steps[0].symbol, "a".to_string());
}

#[test]
fn mm_run_empty_input_emits_nothing() {
    let mml = MMl::builder().set_initial(0).build().unwrap();

    let (steps, output) = mml.run(&[]);

    assert!(steps.is_empty());
    assert!(output.is_empty());
}

#[test]
fn data_to_mm_builds_from_entry() {
    let entry = run_entry();

    let mml = data_to_mm(&entry.states, &entry.transitions).expect("автомат должен собраться");

    assert_eq!(mml.step(0, "a"), Some((1, "1".to_string())));
    assert_eq!(mml.step(1, "b"), Some((0, "0".to_string())));
}

#[test]
fn data_to_mm_requires_initial_state() {
    let mut entry = mealy_entry();
    for state in &mut entry.states {
        state.isInitial = false;
    }

    assert!(data_to_mm(&entry.states, &entry.transitions).is_err());
}

#[test]
fn data_to_mm_ignores_orphan_transitions() {
    let mut entry = mealy_entry();
    entry.transitions.push(TransitionData {
        id: 1,
        from: 0,
        to: 99,
        symbol: "a".to_string(),
        output: Some("1".to_string()),
    });

    let mml = data_to_mm(&entry.states, &entry.transitions).expect("осиротевший переход не мешает");

    assert!(mml.transitions().is_empty());
}

#[test]
fn data_to_mm_rejects_transition_without_output() {
    let mut entry = mealy_entry();
    entry.transitions.push(TransitionData {
        id: 1,
        from: 0,
        to: 1,
        symbol: "a".to_string(),
        output: None,
    });

    assert!(data_to_mm(&entry.states, &entry.transitions).is_err());
}

#[test]
fn run_mealy_full_run_returns_output() {
    let entry = run_entry();

    let result = run_mealy(&entry, "ab").unwrap();

    assert_eq!(result.output, "10");
    assert_eq!(result.steps.len(), 2);
}

#[test]
fn run_mealy_partial_run_stops_on_unreadable_symbol() {
    let entry = run_entry();

    let result = run_mealy(&entry, "ac").unwrap();

    assert_eq!(result.output, "1");
    assert_eq!(result.steps.len(), 1);
}

#[test]
fn run_mealy_stuck_on_first_symbol_has_no_output() {
    let entry = run_entry();

    let result = run_mealy(&entry, "z").unwrap();

    assert!(result.output.is_empty());
    assert!(result.steps.is_empty());
}

#[test]
fn run_mealy_empty_input_has_no_output() {
    let entry = run_entry();

    let result = run_mealy(&entry, "").unwrap();

    assert!(result.output.is_empty());
    assert!(result.steps.is_empty());
}

#[test]
fn run_mealy_invalid_automaton_returns_400() {
    let mut entry = mealy_entry();
    for state in &mut entry.states {
        state.isInitial = false;
    }

    let error = run_mealy(&entry, "a").unwrap_err();

    assert_eq!(error.status, 400);
    assert!(!error.message.is_empty());
}

#[test]
fn multi_run_mealy_reports_full_and_partial_lines_in_order() {
    let entry = run_entry();
    let inputs = ["", "a", "ab", "ac"].map(String::from);

    let result = multi_run_mealy(&entry, &inputs).unwrap();

    assert_eq!(result.len(), 4);

    let lines: Vec<&str> = result.iter().map(|r| r.line.as_str()).collect();
    assert_eq!(lines, ["", "a", "ab", "ac"]);

    assert_eq!(result[0].output, "");
    assert!(result[0].isComplete);

    assert_eq!(result[1].output, "1");
    assert!(result[1].isComplete);

    assert_eq!(result[2].output, "10");
    assert!(result[2].isComplete);

    assert_eq!(result[3].output, "1");
    assert!(!result[3].isComplete);
}

#[test]
fn multi_run_mealy_partial_run_is_marked_incomplete() {
    let entry = run_entry();

    let result = multi_run_mealy(&entry, &["z".to_string()]).unwrap();

    assert_eq!(result.len(), 1);
    assert_eq!(result[0].output, "");
    assert!(!result[0].isComplete);
}

#[test]
fn multi_run_mealy_invalid_automaton_returns_400() {
    let mut entry = mealy_entry();
    for state in &mut entry.states {
        state.isInitial = false;
    }

    let error = multi_run_mealy(&entry, &["a".to_string()]).unwrap_err();

    assert_eq!(error.status, 400);
    assert!(!error.message.is_empty());
}

#[test]
fn multi_run_mealy_empty_inputs_returns_no_results() {
    let entry = run_entry();

    let result = multi_run_mealy(&entry, &[]).unwrap();

    assert!(result.is_empty());
}

fn to_chars(text: &str) -> Vec<String> {
    text.chars().map(|c| c.to_string()).collect()
}

#[test]
fn step_at_prefers_the_longest_matching_label() {
    let mml = MMl::builder()
        .set_initial(0)
        .transition(0, "1".to_string(), 1, "x".to_string())
        .transition(0, "123".to_string(), 2, "y".to_string())
        .build()
        .unwrap();

    let input = to_chars("1234");
    assert_eq!(
        mml.step_at(0, &input, 0),
        Some(("123".to_string(), 2, "y".to_string(), 3))
    );
    assert_eq!(mml.step_at(2, &input, 3), None);
    assert_eq!(
        mml.step_at(0, &to_chars("12"), 0),
        Some(("1".to_string(), 1, "x".to_string(), 1))
    );
}

#[test]
fn whole_labels_are_read_and_emitted_in_one_step() {
    let mml = MMl::builder()
        .set_initial(0)
        .transition(0, "123".to_string(), 1, "ab".to_string())
        .transition(1, "4".to_string(), 0, "z".to_string())
        .build()
        .unwrap();

    let (steps, output) = mml.run(&to_chars("1234"));
    assert_eq!(output, "abz");
    assert_eq!(
        steps,
        vec![
            MealyRunStep {
                from: 0,
                symbol: "123".to_string(),
                to: 1,
                output: "ab".to_string(),
            },
            MealyRunStep {
                from: 1,
                symbol: "4".to_string(),
                to: 0,
                output: "z".to_string(),
            },
        ]
    );

    let (steps, output) = mml.run(&to_chars("1235"));
    assert_eq!(steps.len(), 1);
    assert_eq!(output, "ab");
}

#[test]
fn run_mealy_with_whole_labels_counts_characters() {
    let mut entry = mealy_entry();
    add_mealy_transition(&mut entry, 0, 1, "123".to_string(), "01".to_string()).unwrap();
    add_mealy_transition(&mut entry, 1, 0, "4".to_string(), "z".to_string()).unwrap();

    let full = run_mealy(&entry, "1234").unwrap();
    assert_eq!(full.output, "01z");
    assert_eq!(full.steps.len(), 2);

    let partial = run_mealy(&entry, "1235").unwrap();
    assert_eq!(partial.output, "01");
    assert_eq!(partial.steps.len(), 1);
    assert_eq!(partial.steps[0].symbol, "123");

    let stuck = run_mealy(&entry, "12").unwrap();
    assert!(stuck.steps.is_empty());
    assert!(stuck.output.is_empty());

    let multi = multi_run_mealy(
        &entry,
        &[
            "1234".to_string(),
            "1235".to_string(),
            "12".to_string(),
            String::new(),
        ],
    )
    .unwrap();
    assert_eq!(
        multi.iter().map(|r| r.isComplete).collect::<Vec<_>>(),
        vec![true, false, false, true]
    );
    assert_eq!(multi[0].output, "01z");
    assert_eq!(multi[1].output, "01");
    assert!(multi[3].output.is_empty());
}
