//! Проверки обмена машинами Мура через JFF.
use super::*;
use crate::core::automaton::AutomatonStore;
use crate::core::jff::{JffParsed, parse_jff};
use crate::moore::api::{add_moore_transition, create_new_moore};

#[test]
fn roundtrip_preserves_labels_and_outputs() {
    let mut entry = create_new_moore(&AutomatonStore::new(), None);
    entry.states[0].label = "q<&".into();
    entry.states[0].output = Some("雪<&".into());
    add_moore_transition(&mut entry, 0, 0, " аб<& ").unwrap();
    let xml = to_jff(&entry);
    assert!(xml.starts_with("<?xml"));
    assert!(xml.contains("<type>moore</type>"));
    assert!(!xml.contains("<final") && !xml.contains("<transout"));
    let JffParsed::Automaton(_, parsed) = parse_jff(&xml).unwrap() else {
        panic!()
    };
    assert_eq!(parsed.states[0].label, "q<&");
    assert_eq!(parsed.states[0].output, entry.states[0].output);
    assert_eq!(parsed.states[0].isFinal, None);
    assert_eq!(parsed.transitions[0].symbol, " аб<& ");
    assert!(parsed.transitions[0].output.is_none());
}

#[test]
fn import_validates_labels() {
    for content in [
        r#"<state id="0"/>"#,
        r#"<state id="0"><output/></state>"#,
        "<transition><from>0</from><to>0</to><read/></transition>",
        "<transition><from>0</from><to>0</to><read>$</read></transition>",
    ] {
        assert!(
            parse_jff(&format!(
                "{}{}{}",
                document_header("moore"),
                content,
                document_footer()
            ))
            .is_err()
        );
    }
}
