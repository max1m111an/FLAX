//! Проверки семантики PDA, лимитов, редактирования и совместимости DTO.
use super::{api::*, types::*};
use crate::core::{automaton::AutomatonStore, types::*};
use crate::fa::api::{remove_state, update_state};

/// Создаёт состояние контрольного графа.
fn state(id: i32, initial: bool, final_state: bool) -> StateData {
    StateData {
        id,
        label: format!("q{id}"),
        x: 10.0,
        y: 20.0,
        isInitial: initial,
        isFinal: Some(final_state),
        output: None,
    }
}
/// Создаёт правило с заданным ID для воспроизводимого порядка поиска.
fn rule(id: i32, from: i32, to: i32, read: &str, pop: &str, push: &str) -> TransitionData {
    TransitionData::new_pda(id, from, to, read.into(), pop.into(), push.into())
}
/// Собирает контрольный автомат для языка a^n b^n.
pub(super) fn example() -> AutomatonData {
    AutomatonData {
        id: 0,
        name: "Магазинный автомат".into(),
        automatonType: AutomatonType::PDA,
        states: vec![
            state(0, true, false),
            state(1, false, false),
            state(2, false, true),
        ],
        transitions: vec![
            rule(0, 0, 0, "a", "$", "A"),
            rule(1, 0, 1, "$", "$", "$"),
            rule(2, 1, 1, "b", "A", "$"),
            rule(3, 1, 2, "$", "Z", "$"),
        ],
    }
}
/// Проверяет контрольные строки, путь и совпадение пакетных счётчиков.
#[test]
fn reference_paths_and_batch() {
    let e = example();
    let r = run_pda(&e, "aabb", None).unwrap();
    assert_eq!(r.outcome, PdaOutcome::Accepted);
    assert_eq!(
        r.path.iter().map(|s| s.stack.as_str()).collect::<Vec<_>>(),
        ["Z", "AZ", "AAZ", "AAZ", "AZ", "Z", ""]
    );
    assert_eq!(
        r.path.iter().map(|s| s.inputPosition).collect::<Vec<_>>(),
        [0, 1, 2, 2, 3, 4, 4]
    );
    assert_eq!(
        r.path.iter().map(|s| s.transitionId).collect::<Vec<_>>(),
        [None, Some(0), Some(0), Some(1), Some(2), Some(2), Some(3)]
    );
    let inputs: Vec<String> = ["", "ab", "aabb", "aab", "abb", "ba", "ab"]
        .map(str::to_owned)
        .into();
    let batch = multi_run_pda(&e, &inputs, None).unwrap();
    for (i, line) in batch.iter().enumerate() {
        let single = run_pda(&e, &inputs[i], None).unwrap();
        assert_eq!(line.line, inputs[i]);
        assert_eq!(line.outcome, single.outcome);
        assert_eq!(line.configCount, single.configCount);
        assert_eq!(
            line.outcome,
            if [0, 1, 2, 6].contains(&i) {
                PdaOutcome::Accepted
            } else {
                PdaOutcome::Rejected
            }
        );
        if line.outcome != PdaOutcome::Accepted {
            assert!(single.path.is_empty());
        }
    }
}
/// Различает магазины при одинаковых состоянии и позиции и обходит тупиковую альтернативу.
#[test]
fn branches_and_rule_order() {
    let mut e = example();
    e.transitions = vec![
        rule(20, 0, 1, "$", "Z", "AB"),
        rule(10, 0, 1, "$", "Z", "BA"),
        rule(30, 1, 2, "$", "AB", "$"),
    ];
    let r = run_pda(&e, "", None).unwrap();
    assert_eq!(r.outcome, PdaOutcome::Accepted);
    assert_eq!(r.configCount, 4);
    assert_eq!(r.path[1].stack, "AB");
    assert_eq!(r.path[1].transitionId, Some(20));
    e.transitions.push(rule(5, 0, 2, "$", "$", "$"));
    assert_eq!(run_pda(&e, "", None).unwrap().path[1].transitionId, Some(5));
}
/// Проверяет слова Unicode, вершину слева, значимый пробел и позицию в char.
#[test]
fn unicode_words_and_stack_prefixes() {
    let mut e = example();
    e.transitions = vec![
        rule(0, 0, 1, "я🙂", "Z", "АБВ"),
        rule(1, 1, 2, " ", "АБ", "XY"),
    ];
    let r = run_pda(&e, "я🙂 ", None).unwrap();
    assert_eq!(r.outcome, PdaOutcome::Accepted);
    assert_eq!(r.path[1].inputPosition, 2);
    assert_eq!(r.path[2].inputPosition, 3);
    assert_eq!(r.path[2].stack, "XYВ");
    assert_eq!(
        run_pda(&e, "я🙂", None).unwrap().outcome,
        PdaOutcome::Rejected
    );
}
/// Проверяет eps-циклы, бюджет начальной конфигурации и принятие после отсечения.
#[test]
fn cycles_limits_and_queued_acceptance() {
    let mut e = example();
    e.transitions = vec![rule(0, 0, 0, "$", "$", "$")];
    let r = run_pda(&e, "", Some(1)).unwrap();
    assert_eq!(r.outcome, PdaOutcome::Rejected);
    assert_eq!(r.configCount, 1);
    e.transitions = vec![rule(0, 0, 0, "$", "$", "A")];
    let r = run_pda(&e, "", Some(4)).unwrap();
    assert_eq!(r.outcome, PdaOutcome::LimitReached);
    assert_eq!(r.configCount, 4);
    assert!(r.path.is_empty());
    let b = multi_run_pda(&e, &["".into(), "".into()], Some(4)).unwrap();
    assert!(
        b.iter()
            .all(|l| l.outcome == r.outcome && l.configCount == 4)
    );
    e.transitions = vec![rule(0, 0, 2, "$", "$", "$"), rule(1, 0, 0, "$", "$", "A")];
    let r = run_pda(&e, "", Some(2)).unwrap();
    assert_eq!(r.outcome, PdaOutcome::Accepted);
    assert_eq!(r.configCount, 2);
    e.states[0].isFinal = Some(true);
    assert_eq!(run_pda(&e, "", Some(1)).unwrap().path.len(), 1);
}
/// Проверяет продолжение из финального состояния с непрочитанным остатком и eps после конца.
#[test]
fn final_states_do_not_stop_unread_input() {
    let mut e = example();
    e.states[0].isFinal = Some(true);
    e.transitions = vec![rule(0, 0, 1, "ab", "$", "$"), rule(1, 1, 2, "$", "$", "$")];
    let r = run_pda(&e, "ab", None).unwrap();
    assert_eq!(r.outcome, PdaOutcome::Accepted);
    assert_eq!(r.path.len(), 3);
}
/// Проверяет ошибки моделей, входов, бюджетов и типов, включая пустой пакет.
#[test]
fn validation_errors() {
    let mut e = example();
    for limit in [-1, 0, 10001] {
        assert_eq!(run_pda(&e, "", Some(limit)).unwrap_err().status, 400);
    }
    assert!(run_pda(&e, "", Some(10000)).is_ok());
    assert!(multi_run_pda(&e, &["ab".into(), "a$b".into()], None).is_err());
    assert!(multi_run_pda(&e, &[], Some(0)).is_err());
    assert!(run_pda(&e, "$", None).is_err());
    e.states[0].isInitial = false;
    assert!(run_pda(&e, "", None).is_err());
    assert!(multi_run_pda(&e, &[], None).is_err());
    e.states[0].isInitial = true;
    e.states[1].isInitial = true;
    assert!(run_pda(&e, "", None).is_err());
    e = example();
    e.transitions[0].pop = None;
    assert!(run_pda(&e, "", None).is_err());
    e = example();
    e.transitions[0].push = Some("A$".into());
    assert!(run_pda(&e, "", None).is_err());
    e = example();
    e.transitions[0].to = 999;
    assert!(run_pda(&e, "", None).is_err());
    e = example();
    e.states.push(e.states[0].clone());
    assert!(run_pda(&e, "", None).is_err());
    e = example();
    e.transitions[1].id = 0;
    assert!(run_pda(&e, "", None).is_err());
    e = example();
    e.automatonType = AutomatonType::FA;
    assert_eq!(run_pda(&e, "", None).unwrap_err().status, 400);
    assert!(inputs(&e).is_err());
}
/// Проверяет CRUD, перенос начального флага и атомарность ошибок под блокировкой.
#[test]
fn crud_is_atomic() {
    let store = AutomatonStore::new();
    let e = store.create_with_type("Магазинный автомат".into(), "q0", AutomatonType::PDA);
    assert_eq!(e.states[0].isFinal, Some(false));
    assert!(e.states[0].output.is_none());
    let s = edit(&store, e.id, |e| {
        add_pda_state(e, None, None, None, Some(true), Some(true))
    })
    .unwrap();
    let snapshot = store.get(e.id).unwrap();
    assert!(!snapshot.states[0].isInitial);
    assert!(snapshot.states[1].isInitial);
    edit(&store, e.id, |e| {
        update_state(e, 0, None, None, None, Some(true), None)
    })
    .unwrap();
    let t = edit(&store, e.id, |e| {
        add_transition(e, 0, s.id, "a".into(), "$".into(), "A".into())
    })
    .unwrap()[0]
        .clone();
    assert!(
        edit(&store, e.id, |e| add_transition(
            e,
            0,
            s.id,
            "a".into(),
            "$".into(),
            "A".into()
        ))
        .is_err()
    );
    let alt = edit(&store, e.id, |e| {
        add_transition(e, 0, s.id, "a".into(), "$".into(), "B".into())
    })
    .unwrap()[0]
        .clone();
    let before = serde_json::to_value(store.get(e.id)).unwrap();
    assert!(
        edit(&store, e.id, |e| update_transition(
            e,
            alt.id,
            None,
            None,
            Some("A".into())
        ))
        .is_err()
    );
    assert!(
        edit(&store, e.id, |e| update_transition(
            e,
            t.id,
            Some("b".into()),
            Some("".into()),
            None
        ))
        .is_err()
    );
    assert!(
        edit(&store, e.id, |e| add_transition(
            e,
            0,
            999,
            "a".into(),
            "$".into(),
            "$".into()
        ))
        .is_err()
    );
    assert!(edit(&store, e.id, |e| remove_pda_transitions(e, &[t.id, -1])).is_err());
    assert_eq!(serde_json::to_value(store.get(e.id)).unwrap(), before);
    let updated = edit(&store, e.id, |e| {
        update_transition(e, t.id, Some("ab".into()), None, None)
    })
    .unwrap();
    assert_eq!(updated[0].pop, t.pop);
    assert_eq!(updated[0].push, t.push);
    assert_eq!((updated[0].from, updated[0].to), (0, s.id));
    edit(&store, e.id, |e| remove_pda_transitions(e, &[alt.id])).unwrap();
    edit(&store, e.id, |e| remove_state(e, s.id)).unwrap();
    assert!(store.get(e.id).unwrap().transitions.is_empty());
    assert_eq!(edit(&store, -1, |_| Ok(())).unwrap_err().status, 404);
    let fa = store.create("FA".into(), "q0");
    assert_eq!(edit(&store, fa.id, |_| Ok(())).unwrap_err().status, 400);
}
/// Проверяет воспроизводимость и уникальность кандидатов при совпадающих конкатенациях.
#[test]
fn generated_inputs_are_unique() {
    let store = AutomatonStore::new();
    let mut e = example();
    e.transitions.push(rule(4, 0, 0, "aa", "$", "A"));
    let e = store.insert(e);
    let a = inputs(&e).unwrap();
    assert_eq!(
        a,
        crate::core::api::gen_multi_run_for_output(&store, e.id).unwrap()
    );
    assert_eq!(
        a.len(),
        a.iter().collect::<std::collections::HashSet<_>>().len()
    );
    assert_eq!(a[0], "");
    assert!(a.contains(&"ab".into()));
    assert!(!a.iter().any(|s| s.contains('$')));
    assert!(a.len() <= 50);
}
/// Проверяет неизменность JSON старых переходов и новые поля PDA.
#[test]
fn transition_json_compatibility() {
    for t in [
        TransitionData::new(1, 0, 1, "a".into(), None),
        TransitionData::new(1, 0, 1, "a".into(), Some("b".into())),
        TransitionData::new_turing(1, 0, 1, "a".into(), "b".into(), Direction::R),
    ] {
        let json = serde_json::to_value(&t).unwrap();
        assert!(json.get("pop").is_none());
        assert!(json.get("push").is_none());
        let restored: TransitionData = serde_json::from_value(json.clone()).unwrap();
        assert_eq!(serde_json::to_value(restored).unwrap(), json);
    }
    let json = serde_json::to_value(rule(1, 0, 1, "a", "$", "A")).unwrap();
    assert_eq!(json["pop"], "$");
    assert_eq!(json["push"], "A");
    assert!(json.get("output").is_none());
    assert!(json.get("direction").is_none());
    let r = run_pda(&example(), "", None).unwrap();
    let json = serde_json::to_value(r).unwrap();
    assert_eq!(json["outcome"], "accepted");
    assert!(json["path"][0]["transitionId"].is_null());
    assert!(json.get("configCount").is_some());
}
