use super::types::*;
use crate::core::{automaton::AutomatonStore, types::*};
#[test]
fn erase_and_move_left_at_limit() {
    let mut e = AutomatonStore::new().create_with_type("Тест".into(), "q0", AutomatonType::TURING);
    let mut end = e.states[0].clone();
    end.id = 1;
    end.isInitial = false;
    end.isFinal = Some(true);
    e.states.push(end);
    e.transitions.push(TransitionData::new_turing(
        0,
        0,
        1,
        "я".into(),
        String::new(),
        Direction::L,
    ));
    let m = build(&e.states, &e.transitions).unwrap();
    let r = m.run("я!", 1, true);
    assert_eq!((r.outcome, r.head, r.stepCount), ("accepted", -1, 1));
    assert_eq!(r.tape.len(), 1);
    assert_eq!(m.run("я!", 0, false).outcome, "stepLimit");
    assert_eq!(m.run("", 0, false).outcome, "rejected");
}

#[test]
fn revisit_written_cell_and_accept_at_budget() {
    use super::api::add_transition;
    let mut e = AutomatonStore::new().create_with_type("Тест".into(), "q0", AutomatonType::TURING);
    for id in 1..=3 {
        let mut s = e.states[0].clone();
        s.id = id;
        s.isInitial = false;
        s.isFinal = Some(id == 3);
        e.states.push(s);
    }
    for (from, to, read, write, direction) in [
        (0, 1, "", "&", Direction::R),
        (1, 2, "", " ", Direction::L),
        (2, 3, "&", "", Direction::S),
    ] {
        add_transition(&mut e, from, to, read.into(), write.into(), direction).unwrap();
    }
    let xml = super::jff::to_jff(&e).unwrap();
    let doc = roxmltree::Document::parse(&xml).unwrap();
    let loaded = super::jff::parse_automaton(doc.root_element()).unwrap();
    let machine = build(&loaded.states, &loaded.transitions).unwrap();
    for detail in [false, true] {
        let r = machine.run("", 3, detail);
        assert_eq!((r.outcome, r.stepCount, r.head), ("accepted", 3, 0));
        if detail {
            assert_eq!(
                serde_json::to_value(r.tape).unwrap(),
                serde_json::json!([{"position":1,"symbol":" "}])
            );
        }
    }
}

#[test]
fn add_transition_skips_exact_duplicate_and_keeps_last_conflict() {
    use super::api::add_transition;
    let mut e = AutomatonStore::new().create_with_type("Тест".into(), "q0", AutomatonType::TURING);
    let mut q1 = e.states[0].clone();
    q1.id = 1;
    q1.isInitial = false;
    e.states.push(q1);
    let first =
        add_transition(&mut e, 0, 0, "a".into(), "1".into(), Direction::R).unwrap()[0].clone();

    let skipped = add_transition(&mut e, 0, 0, "a".into(), "1".into(), Direction::R).unwrap();
    assert!(skipped.is_empty());
    assert_eq!(e.transitions.len(), 1);
    assert_eq!(e.transitions[0].id, first.id);

    let second =
        add_transition(&mut e, 0, 1, "a".into(), "2".into(), Direction::L).unwrap()[0].clone();
    let third =
        add_transition(&mut e, 0, 0, "a".into(), "3".into(), Direction::S).unwrap()[0].clone();

    assert_ne!(second.id, first.id);
    assert_ne!(third.id, second.id);
    assert_eq!(e.transitions.len(), 1);
    assert_eq!(e.transitions[0].id, third.id);
    assert_eq!(e.transitions[0].to, 0);
    assert_eq!(e.transitions[0].output, Some("3".into()));
    assert_eq!(e.transitions[0].direction, Some(Direction::S));
}

#[test]
fn duplicate_update_preserves_rule_and_loop_stops() {
    use super::api::{add_transition, update_transition};
    let mut e = AutomatonStore::new().create_with_type("Тест".into(), "q0", AutomatonType::TURING);
    add_transition(&mut e, 0, 0, "".into(), "".into(), Direction::S).unwrap();
    let second =
        add_transition(&mut e, 0, 0, "a".into(), "a".into(), Direction::R).unwrap()[0].clone();
    let before = serde_json::to_value(&e).unwrap();
    let unchanged = update_transition(
        &mut e,
        second.id,
        Some("".into()),
        Some("b".into()),
        Some(Direction::L),
    )
    .unwrap();
    assert_eq!(
        serde_json::to_value(&unchanged).unwrap(),
        serde_json::json!([second])
    );
    assert_eq!(before, serde_json::to_value(&e).unwrap());
    assert_eq!(before["transitions"][0]["output"], "");
    assert!(before["transitions"][0].get("write").is_none());
    let r = build(&e.states, &e.transitions).unwrap().run("", 17, false);
    assert_eq!((r.outcome, r.stepCount), ("stepLimit", 17));
    e.states[0].isFinal = Some(true);
    assert_eq!(
        build(&e.states, &e.transitions)
            .unwrap()
            .run("", 0, false)
            .outcome,
        "accepted"
    );
}
