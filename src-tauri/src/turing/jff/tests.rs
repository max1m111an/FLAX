use super::*;
#[test]
fn blank_and_space_survive_import() {
    let xml = r#"<structure><type>turing</type><automaton><state id="0" name="q"><initial/></state><transition><from>0</from><to>0</to><read> </read><write/><move>S</move></transition></automaton></structure>"#;
    let doc = roxmltree::Document::parse(xml).unwrap();
    let e = parse_automaton(doc.root_element()).unwrap();
    assert_eq!(e.transitions[0].symbol, " ");
    assert_eq!(e.transitions[0].output.as_deref(), Some(""));
}

#[test]
fn malformed_rules_are_rejected() {
    for rule in [
        "<read/><move>S</move>",
        "<read/><write/><move>X</move>",
        "<read tape='2'/><write/><move>L</move>",
    ] {
        let xml = format!(
            "<structure><type>turing</type><automaton><state id='0'/><transition><from>0</from><to>0</to>{rule}</transition></automaton></structure>"
        );
        assert!(parse_jff(&xml).is_err());
    }
}
