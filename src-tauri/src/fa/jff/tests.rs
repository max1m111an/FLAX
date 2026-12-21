//! Модульные тесты разбора и сериализации JFLAP XML (.jff).

use std::fs;
use std::path::Path;

use crate::core::jff::{JffAutomaton, JffParsed, parse_jff};
use crate::core::types::{
    AutomatonData, AutomatonType, StateData, TransitionData, alphabet_from_transitions,
};
use crate::fa::jff::{is_deterministic, to_jff};

/// Извлекает вариант FA; тесты КА никогда не должны получать другой тип или
/// заглушку грамматики.
fn parse_fa(xml: &str) -> JffAutomaton {
    match parse_jff(xml).unwrap() {
        JffParsed::Automaton(AutomatonType::FA, automaton) => automaton,
        other => panic!("ожидался автомат FA, получено {:?}", other),
    }
}

const EVEN_A_JFF: &str = r#"<?xml version="1.0" encoding="UTF-8" standalone="no"?><!--Created with JFLAP 7.1.--><structure>&#13;
	<type>fa</type>&#13;
	<automaton>&#13;
		<!--The list of states.-->&#13;
		<state id="0" name="q0">&#13;
			<x>154.0</x>&#13;
			<y>136.0</y>&#13;
			<initial/>&#13;
			<final/>&#13;
		</state>&#13;
		<state id="1" name="q1">&#13;
			<x>308.0</x>&#13;
			<y>147.0</y>&#13;
		</state>&#13;
		<!--The list of transitions.-->&#13;
		<transition>&#13;
			<from>0</from>&#13;
			<to>1</to>&#13;
			<read>a</read>&#13;
		</transition>&#13;
		<transition>&#13;
			<from>1</from>&#13;
			<to>0</to>&#13;
			<read>a</read>&#13;
		</transition>&#13;
		<transition>&#13;
			<from>0</from>&#13;
			<to>0</to>&#13;
			<read>b</read>&#13;
		</transition>&#13;
		<transition>&#13;
			<from>1</from>&#13;
			<to>1</to>&#13;
			<read>b</read>&#13;
		</transition>&#13;
	</automaton>&#13;
</structure>"#;

fn even_a_data() -> AutomatonData {
    AutomatonData {
        id: 1,
        name: "Even A".to_string(),
        automatonType: crate::core::types::AutomatonType::FA,
        states: vec![
            StateData {
                id: 0,
                label: "q0".to_string(),
                x: 154.0,
                y: 136.0,
                isInitial: true,
                isFinal: Some(true),
                output: None,
            },
            StateData {
                id: 1,
                label: "q1".to_string(),
                x: 308.0,
                y: 147.0,
                isInitial: false,
                isFinal: Some(false),
                output: None,
            },
        ],
        transitions: vec![
            TransitionData {
                id: 1,
                from: 0,
                to: 1,
                symbol: "a".to_string(),
                output: None,
            },
            TransitionData {
                id: 2,
                from: 1,
                to: 0,
                symbol: "a".to_string(),
                output: None,
            },
            TransitionData {
                id: 3,
                from: 0,
                to: 0,
                symbol: "b".to_string(),
                output: None,
            },
            TransitionData {
                id: 4,
                from: 1,
                to: 1,
                symbol: "b".to_string(),
                output: None,
            },
        ],
    }
}

#[test]
fn starts_with_xml_declaration() {
    let xml = to_jff(&even_a_data());
    assert!(xml.starts_with(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\"?><!--Created with JFLAP 7.1.--><structure>"
    ));
}

#[test]
fn uses_fa_type_in_serialization() {
    let xml = to_jff(&even_a_data());
    assert!(xml.contains("\t<type>fa</type>\n"));
}

#[test]
fn serializes_states_with_attributes() {
    let xml = to_jff(&even_a_data());

    assert!(xml.contains("<state id=\"0\" name=\"q0\">"));
    assert!(xml.contains("<state id=\"1\" name=\"q1\">"));
    assert!(xml.contains("\t\t\t<x>154.0</x>"));
    assert!(xml.contains("\t\t\t<y>136.0</y>"));
    assert!(xml.contains("\t\t\t<x>308.0</x>"));
    assert!(xml.contains("\t\t\t<y>147.0</y>"));
}

#[test]
fn serializes_initial_and_final_flags() {
    let xml = to_jff(&even_a_data());

    let q0_block: Vec<&str> = xml.split("</state>").collect();
    assert!(q0_block[0].contains("<initial/>"));
    assert!(q0_block[0].contains("<final/>"));

    let q1_block: Vec<&str> = xml.split("</state>").collect();
    assert!(!q1_block[1].contains("<initial/>"));
    assert!(!q1_block[1].contains("<final/>"));
}

#[test]
fn serializes_transitions() {
    let xml = to_jff(&even_a_data());

    assert_eq!(xml.matches("<transition>").count(), 4);
    assert!(xml.contains("\t\t\t<from>0</from>\n\t\t\t<to>1</to>\n\t\t\t<read>a</read>"));
    assert!(xml.contains("\t\t\t<from>1</from>\n\t\t\t<to>1</to>\n\t\t\t<read>b</read>"));
}

#[test]
fn epsilon_transition_written_as_empty_read() {
    let mut data = even_a_data();
    data.transitions.push(TransitionData {
        id: 5,
        from: 0,
        to: 1,
        symbol: "$".to_string(),
        output: None,
    });

    let xml = to_jff(&data);
    assert!(xml.contains("\t\t\t<read></read>"));
    assert!(!xml.contains("<read>$</read>"));
}

#[test]
fn whole_transition_label_is_written_as_single_read() {
    let mut data = even_a_data();
    data.transitions.clear();
    data.transitions.push(TransitionData {
        id: 20,
        from: 0,
        to: 1,
        symbol: "123".to_string(),
        output: None,
    });

    let xml = to_jff(&data);
    assert!(xml.contains("\t\t\t<read>123</read>"));
    assert_eq!(xml.matches("<transition>").count(), 1);
}

#[test]
fn escapes_special_characters() {
    let mut data = even_a_data();
    data.states[0].label = "q&<0>\"'".to_string();
    data.transitions[0].symbol = "&".to_string();

    let xml = to_jff(&data);
    assert!(xml.contains("name=\"q&amp;&lt;0&gt;&quot;&apos;\""));
    assert!(xml.contains("<read>&amp;</read>"));
}

#[test]
fn coordinates_with_fraction_keep_decimals() {
    let mut data = even_a_data();
    data.states[0].x = 136.5;
    data.states[1].y = -20.25;

    let xml = to_jff(&data);
    assert!(xml.contains("\t\t\t<x>136.5</x>"));
    assert!(xml.contains("\t\t\t<y>-20.25</y>"));
}

#[test]
fn no_states_and_transitions_yields_empty_automaton() {
    let data = AutomatonData {
        id: 2,
        name: "Empty".to_string(),
        automatonType: crate::core::types::AutomatonType::FA,
        states: Vec::new(),
        transitions: Vec::new(),
    };

    let xml = to_jff(&data);
    assert!(xml.contains("<automaton>"));
    assert!(xml.contains("</automaton>"));
    assert!(!xml.contains("<state"));
    assert!(!xml.contains("<transition>"));
    assert!(xml.contains("</structure>"));
}

#[test]
fn writes_example_files_to_target() {
    let dfa = to_jff(&even_a_data());

    let mut fa_data = even_a_data();
    fa_data.transitions.push(TransitionData {
        id: 5,
        from: 0,
        to: 1,
        symbol: "$".to_string(),
        output: None,
    });
    let fa = to_jff(&fa_data);

    let out_dir = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join("jff_examples");
    fs::create_dir_all(&out_dir).unwrap();
    fs::write(out_dir.join("even_a_dfa.jff"), dfa).unwrap();
    fs::write(out_dir.join("fa_with_epsilon.jff"), fa).unwrap();

    let content = fs::read_to_string(out_dir.join("even_a_dfa.jff")).unwrap();
    let parsed = parse_fa(&content);
    assert_eq!(parsed.states.len(), 2);
    assert!(parsed.states[0].isInitial);
    assert_eq!(parsed.transitions.len(), 4);
    assert!(is_deterministic(&parsed.states, &parsed.transitions));
}

#[test]
fn parses_even_a_jff() {
    let parsed = parse_fa(EVEN_A_JFF);

    assert_eq!(parsed.states.len(), 2);
    assert_eq!(parsed.states[0].id, 0);
    assert_eq!(parsed.states[0].label, "q0");
    assert_eq!(parsed.states[0].x, 154.0);
    assert_eq!(parsed.states[0].y, 136.0);
    assert!(parsed.states[0].isInitial);
    assert!(parsed.states[0].isFinal.unwrap());
    assert_eq!(parsed.states[1].label, "q1");
    assert!(!parsed.states[1].isInitial);
    assert!(!parsed.states[1].isFinal.unwrap());

    assert_eq!(parsed.transitions.len(), 4);
    assert_eq!(
        parsed
            .transitions
            .iter()
            .map(|t| (t.from, t.to, t.symbol.clone()))
            .collect::<Vec<_>>(),
        vec![
            (0, 1, "a".to_string()),
            (1, 0, "a".to_string()),
            (0, 0, "b".to_string()),
            (1, 1, "b".to_string()),
        ]
    );

    assert_eq!(
        alphabet_from_transitions(&parsed.transitions),
        vec!["a".to_string(), "b".to_string()]
    );
}

#[test]
fn parses_epsilon_transition_as_dollar() {
    let xml = r#"<?xml version="1.0" encoding="UTF-8" standalone="no"?><structure>
        <type>fa</type>
        <automaton>
            <state id="0" name="q0"><x>0.0</x><y>0.0</y><initial/></state>
            <state id="1" name="q1"><x>10.0</x><y>0.0</y></state>
            <transition><from>0</from><to>1</to><read></read></transition>
            <transition><from>0</from><to>1</to><read>a</read></transition>
        </automaton>
    </structure>"#;

    let parsed = parse_fa(xml);
    assert_eq!(parsed.transitions.len(), 2);
    assert_eq!(parsed.transitions[0].symbol, "$".to_string());
    assert_eq!(parsed.transitions[1].symbol, "a".to_string());
    assert_eq!(
        alphabet_from_transitions(&parsed.transitions),
        vec!["a".to_string()]
    );
}

#[test]
fn missing_read_is_epsilon() {
    let xml = r#"<?xml version="1.0"?><structure>
        <type>fa</type>
        <automaton>
            <state id="0" name="q0"><x>0.0</x><y>0.0</y><initial/></state>
            <transition><from>0</from><to>0</to></transition>
        </automaton>
    </structure>"#;

    let parsed = parse_fa(xml);
    assert_eq!(parsed.transitions[0].symbol, "$".to_string());
}

#[test]
fn state_name_defaults_to_q_prefix() {
    let xml = r#"<?xml version="1.0"?><structure>
        <type>fa</type>
        <automaton>
            <state id="5"><x>1.0</x><y>2.0</y><final/></state>
        </automaton>
    </structure>"#;

    let parsed = parse_fa(xml);
    assert_eq!(parsed.states[0].label, "q5");
    assert!(parsed.states[0].isFinal.unwrap());
    assert_eq!(parsed.states[0].x, 1.0);
    assert_eq!(parsed.states[0].y, 2.0);
}

#[test]
fn decodes_xml_entities_in_name_and_read() {
    let xml = r#"<?xml version="1.0"?><structure>
        <type>fa</type>
        <automaton>
            <state id="0" name="q&amp;&lt;1&gt;"><x>0.0</x><y>0.0</y><initial/></state>
            <transition><from>0</from><to>0</to><read>&amp;</read></transition>
        </automaton>
    </structure>"#;

    let parsed = parse_fa(xml);
    assert_eq!(parsed.states[0].label, "q&<1>");
    assert_eq!(parsed.transitions[0].symbol, "&".to_string());
    assert_eq!(
        alphabet_from_transitions(&parsed.transitions),
        vec!["&".to_string()]
    );
}

#[test]
fn parses_multi_char_transition_label_as_whole_string() {
    let xml = r#"<?xml version="1.0"?><structure>
        <type>fa</type>
        <automaton>
            <state id="0" name="q0"><x>0.0</x><y>0.0</y><initial/></state>
            <transition><from>0</from><to>0</to><read>123</read></transition>
        </automaton>
    </structure>"#;

    let parsed = parse_fa(xml);
    assert_eq!(parsed.transitions[0].symbol, "123".to_string());
    assert_eq!(
        alphabet_from_transitions(&parsed.transitions),
        vec!["123".to_string()]
    );
}

#[test]
fn roundtrip_to_jff_then_parse() {
    let original = even_a_data();
    let xml = to_jff(&original);
    let parsed = parse_fa(&xml);

    assert_eq!(parsed.states.len(), original.states.len());
    for (ps, os) in parsed.states.iter().zip(original.states.iter()) {
        assert_eq!(ps.id, os.id);
        assert_eq!(ps.label, os.label);
        assert_eq!(ps.x, os.x);
        assert_eq!(ps.y, os.y);
        assert_eq!(ps.isInitial, os.isInitial);
        assert_eq!(ps.isFinal, os.isFinal);
    }
    assert_eq!(
        alphabet_from_transitions(&parsed.transitions),
        original.get_alphabet()
    );
    assert_eq!(parsed.transitions.len(), original.transitions.len());
    for (pt, ot) in parsed.transitions.iter().zip(original.transitions.iter()) {
        assert_eq!(pt.from, ot.from);
        assert_eq!(pt.to, ot.to);
        assert_eq!(pt.symbol, ot.symbol);
    }
}

#[test]
fn even_a_is_deterministic() {
    let parsed = parse_fa(EVEN_A_JFF);
    assert!(is_deterministic(&parsed.states, &parsed.transitions));
}

#[test]
fn epsilon_is_not_deterministic() {
    let xml = r#"<?xml version="1.0"?><structure>
        <type>fa</type>
        <automaton>
            <state id="0" name="q0"><x>0.0</x><y>0.0</y><initial/></state>
            <state id="1" name="q1"><x>10.0</x><y>0.0</y><final/></state>
            <transition><from>0</from><to>1</to><read></read></transition>
        </automaton>
    </structure>"#;

    let parsed = parse_fa(xml);
    assert!(!is_deterministic(&parsed.states, &parsed.transitions));
}

#[test]
fn nondeterministic_is_not_deterministic() {
    let xml = r#"<?xml version="1.0"?><structure>
        <type>fa</type>
        <automaton>
            <state id="0" name="q0"><x>0.0</x><y>0.0</y><initial/></state>
            <state id="1" name="q1"><x>10.0</x><y>0.0</y><final/></state>
            <transition><from>0</from><to>0</to><read>a</read></transition>
            <transition><from>0</from><to>1</to><read>a</read></transition>
        </automaton>
    </structure>"#;

    let parsed = parse_fa(xml);
    assert!(!is_deterministic(&parsed.states, &parsed.transitions));
}
