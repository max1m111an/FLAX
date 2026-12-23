//! Модульные тесты общего реестра автоматов в памяти.

use crate::core::api::{
    gen_multi_run_for_output, load_via_file_with, multi_run_automaton, save_automaton,
    save_file_with,
};
use crate::core::automaton::AutomatonStore;
use crate::core::types::{
    AutomatonData, AutomatonType, StateData, TransitionData, alphabet_from_transitions,
    check_label, match_label,
};

fn make_store() -> AutomatonStore {
    AutomatonStore::new()
}

#[test]
fn create_returns_automaton_with_id_1() {
    let store = make_store();
    let entry = store.create("Test FA".to_string(), "q0");
    assert_eq!(entry.id, 1);
    assert_eq!(entry.name, "Test FA");
}

#[test]
fn create_auto_increments_id() {
    let store = make_store();
    let e1 = store.create("FA 1".to_string(), "q0");
    let e2 = store.create("DFA 1".to_string(), "q0");
    let e3 = store.create("FA 2".to_string(), "q0");
    assert_eq!(e1.id, 1);
    assert_eq!(e2.id, 2);
    assert_eq!(e3.id, 3);
}

#[test]
fn create_initial_state_is_correct() {
    let store = make_store();
    let entry = store.create("Test".to_string(), "q0");
    assert_eq!(entry.states.len(), 1);
    assert_eq!(entry.states[0].id, 0);
    assert_eq!(entry.states[0].label, "q0");
    assert!(entry.states[0].isInitial);
    assert!(!entry.states[0].isFinal.unwrap());
    assert!(entry.transitions.is_empty());
    assert!(entry.get_alphabet().is_empty());
}

#[test]
fn get_existing_automaton() {
    let store = make_store();
    let created = store.create("Test".to_string(), "q0");
    let fetched = store.get(created.id);
    assert!(fetched.is_some());
    let fetched = fetched.unwrap();
    assert_eq!(fetched.id, created.id);
    assert_eq!(fetched.name, "Test");
}

#[test]
fn get_nonexistent_returns_none() {
    let store = make_store();
    assert!(store.get(999).is_none());
}

#[test]
fn modify_modifies_automaton() {
    let store = make_store();
    let entry = store.create("Test".to_string(), "q0");
    let _ = store.modify(entry.id, |data| {
        data.name = "Updated".to_string();
        data.states.push(StateData {
            id: 1,
            label: "q1".to_string(),
            x: 200.0,
            y: 300.0,
            isInitial: false,
            isFinal: Some(true),
            output: None,
        });
    });

    let fetched = store.get(1).unwrap();
    assert_eq!(fetched.name, "Updated");
    assert_eq!(fetched.states.len(), 2);
    assert_eq!(fetched.states[1].id, 1);
    assert!(fetched.states[1].isFinal.unwrap());
}

#[test]
fn remove_returns_automaton() {
    let store = make_store();
    let entry = store.create("Test".to_string(), "q0");
    let removed = store.remove(entry.id);
    assert!(removed.is_some());
    assert_eq!(removed.unwrap().id, 1);
    assert!(store.get(1).is_none());
}

#[test]
fn remove_nonexistent_returns_none() {
    let store = make_store();
    assert!(store.remove(999).is_none());
}

#[test]
fn list_ids_empty() {
    let store = make_store();
    assert!(store.list_ids().is_empty());
}

#[test]
fn list_ids_multiple() {
    let store = make_store();
    store.create("FA 1".to_string(), "q0");
    store.create("DFA 1".to_string(), "q0");
    store.create("FA 2".to_string(), "q0");

    let mut ids = store.list_ids();
    ids.sort();
    assert_eq!(ids, vec![1, 2, 3]);
}

#[test]
fn store_is_thread_safe() {
    use std::sync::Arc;
    use std::thread;

    let store = Arc::new(make_store());
    let mut handles = vec![];

    for i in 0..10 {
        let store = Arc::clone(&store);
        handles.push(thread::spawn(move || {
            store.create(format!("Auto {}", i), "q0");
        }));
    }

    for h in handles {
        h.join().unwrap();
    }

    let ids = store.list_ids();
    assert_eq!(ids.len(), 10);
}

#[test]
fn modify_mutates_in_place_and_returns_result() {
    let store = make_store();
    let entry = store.create("Test".to_string(), "q0");

    let states = store.modify(entry.id, |data| {
        data.name = "Renamed".to_string();
        data.states.len()
    });

    assert_eq!(states, Some(1));
    assert_eq!(store.get(entry.id).unwrap().name, "Renamed");
}

#[test]
fn modify_nonexistent_returns_none() {
    let store = make_store();
    assert!(store.modify(999, |_| ()).is_none());
}

#[test]
fn modify_does_not_lose_concurrent_updates() {
    use std::sync::Arc;
    use std::thread;

    let store = Arc::new(make_store());
    let entry = store.create("Test".to_string(), "q0");
    let automaton_id = entry.id;

    let handles: Vec<_> = (0..10)
        .map(|i| {
            let store = Arc::clone(&store);
            thread::spawn(move || {
                let _ = store.modify(automaton_id, |data| {
                    data.states.push(StateData {
                        id: i + 1,
                        label: format!("q{}", i + 1),
                        x: 0.0,
                        y: 0.0,
                        isInitial: false,
                        isFinal: Some(false),
                        output: None,
                    });
                });
            })
        })
        .collect();

    for h in handles {
        h.join().unwrap();
    }

    assert_eq!(store.get(automaton_id).unwrap().states.len(), 11);
}

#[test]
fn insert_assigns_fresh_id_and_stores() {
    let store = make_store();
    let data = AutomatonData {
        id: 99,
        name: "Loaded".to_string(),
        automatonType: crate::core::types::AutomatonType::FA,
        states: Vec::new(),
        transitions: Vec::new(),
    };

    let stored = store.insert(data);
    assert_eq!(stored.id, 1);
    assert_eq!(stored.name, "Loaded");
    assert!(stored.states.is_empty());

    let fetched = store.get(1).unwrap();
    assert_eq!(fetched.name, "Loaded");

    let again = store.insert(AutomatonData {
        id: 100,
        name: "X".to_string(),
        automatonType: crate::core::types::AutomatonType::FA,
        states: Vec::new(),
        transitions: Vec::new(),
    });
    assert_eq!(again.id, 2);
}

#[test]
fn create_and_modify_full_workflow() {
    let store = make_store();

    // Создание
    let entry = store.create("Workflow Test".to_string(), "q0");
    assert_eq!(entry.states.len(), 1);

    // Добавление состояния
    let _ = store.modify(entry.id, |data| {
        data.states.push(StateData {
            id: 1,
            label: "q1".to_string(),
            x: 300.0,
            y: 200.0,
            isInitial: false,
            isFinal: Some(true),
            output: None,
        });
    });
    let fetched = store.get(1).unwrap();
    assert_eq!(fetched.states.len(), 2);

    // Удаление
    let removed = store.remove(1).unwrap();
    assert_eq!(removed.name, "Workflow Test");
    assert!(store.get(1).is_none());
}

#[test]
fn transition_output_is_optional_in_json() {
    let fa = TransitionData {
        id: 1,
        from: 0,
        to: 1,
        symbol: "a".to_string(),
        output: None,
    };
    let json = serde_json::to_string(&fa).unwrap();
    assert!(!json.contains("output"));
    let back: TransitionData = serde_json::from_str(&json).unwrap();
    assert_eq!(back.output, None);

    let mm = TransitionData {
        id: 2,
        from: 0,
        to: 1,
        symbol: "a".to_string(),
        output: Some("1".to_string()),
    };
    let json = serde_json::to_string(&mm).unwrap();
    assert!(json.contains("\"output\":\"1\""));
    let back: TransitionData = serde_json::from_str(&json).unwrap();
    assert_eq!(back.output, Some("1".to_string()));
}

fn trans(id: i32, from: i32, to: i32, symbol: String) -> TransitionData {
    TransitionData {
        id,
        from,
        to,
        symbol,
        output: None,
    }
}

#[test]
fn get_alphabet_is_derived_from_transitions() {
    let mut entry = make_store().create("Test".to_string(), "q0");
    entry.transitions = vec![
        trans(1, 0, 1, "a".to_string()),
        trans(2, 1, 0, "b".to_string()),
        trans(3, 1, 1, "a".to_string()),
        trans(4, 0, 0, "$".to_string()),
    ];

    assert_eq!(entry.get_alphabet(), vec!["a".to_string(), "b".to_string()]);
}

#[test]
fn alphabet_from_transitions_skips_epsilon_and_duplicates() {
    let transitions = vec![
        trans(1, 0, 1, "$".to_string()),
        trans(2, 0, 1, "x".to_string()),
        trans(3, 1, 0, "$".to_string()),
        trans(4, 1, 0, "x".to_string()),
    ];

    assert_eq!(
        alphabet_from_transitions(&transitions),
        vec!["x".to_string()]
    );
    assert!(alphabet_from_transitions(&[]).is_empty());
}

#[test]
fn check_label_accepts_whole_string_and_rejects_empty() {
    assert_eq!(check_label("a", "Метка"), Ok("a".to_string()));
    assert_eq!(check_label("λ", "Метка"), Ok("λ".to_string()));
    assert_eq!(check_label("123", "Метка"), Ok("123".to_string()));
    assert!(check_label("", "Метка").is_err());
}

#[test]
fn alphabet_from_transitions_keeps_whole_labels() {
    let transitions = vec![
        trans(1, 0, 1, "123".to_string()),
        trans(2, 1, 0, "1".to_string()),
    ];
    assert_eq!(
        alphabet_from_transitions(&transitions),
        vec!["123".to_string(), "1".to_string()]
    );
}

#[test]
fn match_label_consumes_whole_prefix_and_epsilon() {
    let input: Vec<String> = "1234".chars().map(|c| c.to_string()).collect();
    assert_eq!(match_label(&input, 0, "123"), Some(3));
    assert_eq!(match_label(&input, 3, "4"), Some(4));
    assert_eq!(match_label(&input, 0, "12"), Some(2));
    assert_eq!(match_label(&input, 0, "124"), None);
    assert_eq!(match_label(&input, 2, "$"), Some(2));
    assert_eq!(match_label(&input, 0, ""), None);
}

#[test]
fn serialization_omits_derived_alphabet() {
    let mut entry = make_store().create("Test".to_string(), "q0");
    entry.transitions = vec![trans(1, 0, 1, "a".to_string())];

    let value = serde_json::to_value(&entry).unwrap();
    assert!(value.get("alphabet").is_none());
    assert_eq!(value["id"], 1);
}

fn temp_file(name: &str, contents: &str) -> std::path::PathBuf {
    let path = std::env::temp_dir().join(format!("flax_{}_{}", std::process::id(), name));
    std::fs::write(&path, contents).unwrap();
    path
}

#[test]
fn load_via_file_reads_parses_names_and_inserts() {
    let path = temp_file("load_ok.jff", "payload");
    let expected_name = path.file_stem().unwrap().to_string_lossy().to_string();
    let store = make_store();

    let loaded = load_via_file_with(&store, path.to_str().unwrap(), "Fallback", |content| {
        assert_eq!(content, "payload");
        Ok((
            true,
            AutomatonData {
                id: 999,
                name: "ignored".to_string(),
                automatonType: crate::core::types::AutomatonType::FA,
                states: Vec::new(),
                transitions: Vec::new(),
            },
        ))
    })
    .unwrap();

    assert!(loaded.isAutomaton);
    assert_eq!(loaded.data.id, 1);
    assert_eq!(loaded.data.name, expected_name);
    assert!(store.get(1).is_some());

    std::fs::remove_file(&path).unwrap();
}

#[test]
fn load_via_file_with_preserves_formal_language_flag() {
    let path = temp_file("load_formal.jff", "payload");
    let store = make_store();

    let loaded = load_via_file_with(&store, path.to_str().unwrap(), "Fallback", |_| {
        Ok((
            false,
            AutomatonData {
                id: 0,
                name: String::new(),
                automatonType: crate::core::types::AutomatonType::FA,
                states: Vec::new(),
                transitions: Vec::new(),
            },
        ))
    })
    .unwrap();

    assert!(!loaded.isAutomaton);
    assert!(loaded.data.states.is_empty());
    assert!(loaded.data.transitions.is_empty());
    assert!(store.get(loaded.data.id).is_some());

    std::fs::remove_file(&path).unwrap();
}

#[test]
fn load_via_file_reports_read_error() {
    let store = make_store();
    let path = std::env::temp_dir().join(format!("flax_{}_missing_file.jff", std::process::id()));

    let err = load_via_file_with(&store, path.to_str().unwrap(), "Fallback", |_| {
        panic!("parser must not run for an unreadable file")
    })
    .unwrap_err();

    assert!(err.contains("Не удалось прочитать файл"));
    assert!(store.list_ids().is_empty());
}

#[test]
fn load_via_file_propagates_parser_error() {
    let path = temp_file("load_bad.jff", "bad");
    let store = make_store();

    let err = load_via_file_with(&store, path.to_str().unwrap(), "Fallback", |_| {
        Err("Некорректный формат".to_string())
    })
    .unwrap_err();

    assert_eq!(err, "Некорректный формат");
    assert!(store.list_ids().is_empty());

    std::fs::remove_file(&path).unwrap();
}

#[test]
fn save_file_with_writes_content() {
    let path = std::env::temp_dir().join(format!("flax_{}_save_ok.jff", std::process::id()));
    let path_str = path.to_str().unwrap();

    save_file_with(path_str, "payload").unwrap();

    assert_eq!(std::fs::read_to_string(&path).unwrap(), "payload");

    std::fs::remove_file(&path).unwrap();
}

#[test]
fn save_file_with_reports_write_error() {
    let path = std::env::temp_dir()
        .join(format!("flax_{}_missing_dir", std::process::id()))
        .join("save.jff");

    let error = save_file_with(path.to_str().unwrap(), "payload").unwrap_err();

    assert_eq!(error.status, 400);
    assert!(error.message.contains("Не удалось сохранить файл"));
    assert!(!path.exists());
}

#[test]
fn save_automaton_dispatches_fa_serializer() {
    let path = std::env::temp_dir().join(format!("flax_{}_save_fa.jff", std::process::id()));
    let entry = make_store().create("FA".to_string(), "q0");

    save_automaton(&entry, path.to_str().unwrap()).unwrap();

    let written = std::fs::read_to_string(&path).unwrap();
    assert!(written.contains("<type>fa</type>"));

    std::fs::remove_file(&path).unwrap();
}

#[test]
fn save_automaton_dispatches_mealy_serializer() {
    let path = std::env::temp_dir().join(format!("flax_{}_save_mealy.jff", std::process::id()));
    let mut entry = make_store().create("Mealy".to_string(), "q0");
    entry.automatonType = crate::core::types::AutomatonType::MEALY;
    entry.transitions = vec![TransitionData {
        id: 1,
        from: 0,
        to: 0,
        symbol: "a".to_string(),
        output: Some("1".to_string()),
    }];

    save_automaton(&entry, path.to_str().unwrap()).unwrap();

    let written = std::fs::read_to_string(&path).unwrap();
    assert!(written.contains("<type>mealy</type>"));
    assert!(written.contains("<transout>1</transout>"));

    std::fs::remove_file(&path).unwrap();
}

#[test]
fn multi_run_automaton_builds_once_and_maps_every_line() {
    let entry = make_store().create("Test".to_string(), "q0");
    let inputs = ["a".to_string(), "bb".to_string(), String::new()];
    let builds = std::cell::Cell::new(0);

    let results = multi_run_automaton(
        &entry,
        &inputs,
        |_, _| {
            builds.set(builds.get() + 1);
            Ok(3usize)
        },
        |prefix, line| format!("{}{}", prefix, line),
    )
    .unwrap();

    assert_eq!(builds.get(), 1);
    assert_eq!(results, ["3a", "3bb", "3"]);
}

#[test]
fn multi_run_automaton_propagates_build_error() {
    let entry = make_store().create("Test".to_string(), "q0");

    let err = multi_run_automaton::<(), (), _, _>(
        &entry,
        &["a".to_string()],
        |_, _| Err("bad automaton".to_string()),
        |_, _| (),
    )
    .unwrap_err();

    assert_eq!(err, "bad automaton");
}

#[test]
fn loaded_file_serializes_is_automaton_and_data() {
    let result = crate::core::types::LoadedFile {
        isAutomaton: true,
        data: AutomatonData {
            id: 1,
            name: "Test".to_string(),
            automatonType: crate::core::types::AutomatonType::FA,
            states: Vec::new(),
            transitions: Vec::new(),
        },
    };

    let value = serde_json::to_value(&result).unwrap();
    assert_eq!(value["isAutomaton"], true);
    assert_eq!(value["data"]["id"], 1);
    assert!(value.get("status").is_none());
    assert!(value.get("message").is_none());
}

fn mealy_state(id: i32, is_initial: bool) -> StateData {
    StateData {
        id,
        label: format!("q{}", id),
        x: 0.0,
        y: 0.0,
        isInitial: is_initial,
        isFinal: None,
        output: None,
    }
}

fn mealy_trans(id: i32, from: i32, to: i32, symbol: String, output: String) -> TransitionData {
    TransitionData {
        id,
        from,
        to,
        symbol,
        output: Some(output),
    }
}

fn make_mealy_entry() -> AutomatonData {
    AutomatonData {
        id: 0,
        name: "Mealy".to_string(),
        automatonType: AutomatonType::MEALY,
        states: vec![mealy_state(0, true), mealy_state(1, false)],
        // q0 --a/x--> q0, q0 --b/y--> q1, q1 --a/z--> q0
        transitions: vec![
            mealy_trans(1, 0, 0, "a".to_string(), "x".to_string()),
            mealy_trans(2, 0, 1, "b".to_string(), "y".to_string()),
            mealy_trans(3, 1, 0, "a".to_string(), "z".to_string()),
        ],
    }
}

#[test]
fn gen_multi_run_for_output_mealy_returns_ordered_inputs_with_negatives() {
    let store = make_store();
    let entry = store.insert(make_mealy_entry());

    let result = gen_multi_run_for_output(&store, entry.id).unwrap();

    assert!(result.contains(&String::new()));
    assert!(result.contains(&"a".to_string()));
    assert!(result.contains(&"b".to_string()));
    // `$` обязателен как негативный вход, хотя это и не переход машины.
    assert!(result.contains(&"$".to_string()));
    let outside: Vec<&String> = result
        .iter()
        .filter(|s| s.chars().any(|c| !['a', 'b'].contains(&c)))
        .collect();
    assert_eq!(outside.len(), 3);
    assert!(outside.iter().any(|s| s.as_str() == "$"));
    assert!(result.len() <= 50);
    assert!(
        result
            .windows(2)
            .all(|w| w[0].chars().count() <= w[1].chars().count())
    );
    let mut unique = result.clone();
    unique.sort();
    unique.dedup();
    assert_eq!(unique.len(), result.len());
}

#[test]
fn gen_multi_run_for_output_mealy_covers_states_outputs_and_cycles() {
    let store = make_store();
    let entry = store.insert(make_mealy_entry());

    let result = gen_multi_run_for_output(&store, entry.id).unwrap();

    // Путь до q1 и активация каждого перехода.
    assert!(result.contains(&"b".to_string()));
    assert!(result.contains(&"ba".to_string()));
    // Выходы x, y, z покрываются кратчайшими строками.
    assert!(result.contains(&"a".to_string()));
    assert!(result.contains(&"b".to_string()));
    assert!(result.contains(&"ba".to_string()));
    // Цикл q0 --a--> q0 повторяется 2 и 3 раза, длинных цепочек больше нет.
    assert!(result.contains(&"aa".to_string()));
    assert!(result.contains(&"aaa".to_string()));
}

#[test]
fn gen_multi_run_for_output_missing_automaton_returns_404() {
    let store = make_store();

    let error = gen_multi_run_for_output(&store, 999).unwrap_err();

    assert_eq!(error.status, 404);
}

#[test]
fn gen_multi_run_for_output_invalid_mealy_returns_400() {
    let store = make_store();
    let mut entry = make_mealy_entry();
    entry.states[0].isInitial = false;
    let entry = store.insert(entry);

    let error = gen_multi_run_for_output(&store, entry.id).unwrap_err();

    assert_eq!(error.status, 400);
    assert!(error.message.contains("Некорректный автомат"));
}

#[test]
fn gen_multi_run_for_output_mealy_keeps_cycles_when_cap_is_exceeded() {
    let store = make_store();
    let mut entry = make_mealy_entry();
    entry.transitions[0].symbol = "λa".to_string();
    entry.transitions[0].output = Some("xy".to_string());
    for i in 0..12 {
        let id = i + 2;
        entry.states.push(mealy_state(id, false));
        entry.transitions.push(mealy_trans(
            id + 10,
            0,
            id,
            char::from(b'c' + i as u8).to_string(),
            char::from(b'0' + i as u8).to_string(),
        ));
    }
    let entry = store.insert(entry);

    let result = gen_multi_run_for_output(&store, entry.id).unwrap();

    assert_eq!(result.len(), 50);
    assert!(result.contains(&"λaλa".to_string()));
    assert!(result.contains(&"λaλaλa".to_string()));
}

#[test]
fn gen_multi_run_for_output_fa_uses_existing_generator() {
    let store = make_store();
    let mut entry = store.create("FA".to_string(), "q0");
    entry.transitions = vec![
        trans(1, 0, 1, "a".to_string()),
        trans(2, 1, 0, "b".to_string()),
    ];
    let entry = store.insert(entry);

    let result = gen_multi_run_for_output(&store, entry.id).unwrap();

    assert!(result.contains(&String::new()));
    assert!(result.contains(&"a".to_string()));
    assert!(result.contains(&"b".to_string()));
    assert!(
        result
            .iter()
            .any(|s| s.contains('$') || s.chars().any(|c| !['a', 'b'].contains(&c)))
    );
}

#[test]
fn save_automaton_dispatches_moore_serializer() {
    let entry = crate::moore::api::create_new_moore(&make_store(), None);
    let path = std::env::temp_dir().join(format!("flax_{}_save_moore.jff", std::process::id()));
    save_automaton(&entry, path.to_str().unwrap()).unwrap();
    let xml = std::fs::read_to_string(&path).unwrap();
    std::fs::remove_file(path).unwrap();
    assert!(xml.contains("<type>moore</type>") && xml.contains("<output>$</output>"));
}

#[test]
fn gen_multi_run_for_output_moore_validates_and_covers_state_outputs() {
    let store = make_store();
    let mut entry = make_mealy_entry();
    entry.automatonType = AutomatonType::MOORE;
    for state in &mut entry.states {
        state.output = Some(state.id.to_string());
        state.isFinal = None;
    }
    for t in &mut entry.transitions {
        t.output = None;
    }
    let id = store.insert(entry).id;
    let inputs = gen_multi_run_for_output(&store, id).unwrap();
    for required in ["", "b", "$", "aa", "aaa"] {
        assert!(inputs.contains(&required.to_owned()));
    }
    store.modify(id, |e| e.states[1].output = None);
    assert_eq!(
        gen_multi_run_for_output(&store, id).unwrap_err().status,
        400
    );
    store.remove(id);
    assert_eq!(
        gen_multi_run_for_output(&store, id).unwrap_err().status,
        404
    );
}

#[test]
fn gen_multi_run_for_output_mealy_preserves_complete_fixture() {
    let store = make_store();
    let id = store.insert(make_mealy_entry()).id;
    assert_eq!(
        gen_multi_run_for_output(&store, id).unwrap(),
        ["", "$", "a", "b", "0b", "aa", "b0", "ba", "bb", "aaa"]
    );
}
