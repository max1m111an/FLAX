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
fn duplicate_update_preserves_rule_and_loop_stops() {
    use super::api::{add_transition, update_transition};
    let mut e = AutomatonStore::new().create_with_type("Тест".into(), "q0", AutomatonType::TURING);
    add_transition(&mut e, 0, 0, "".into(), "".into(), Direction::S).unwrap();
    let id = add_transition(&mut e, 0, 0, "a".into(), "a".into(), Direction::R).unwrap()[0].id;
    let before = serde_json::to_value(&e).unwrap();
    assert!(
        update_transition(
            &mut e,
            id,
            Some("".into()),
            Some("b".into()),
            Some(Direction::L)
        )
        .is_err()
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
