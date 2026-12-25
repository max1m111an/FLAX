//! Проверки JFF: круговой обмен, обязательные поля, eps и значимый текст.
use super::*;
use crate::pda::{tests::example, types::build};

/// Читает PDA через общий диспетчер форматов.
fn parse(xml: &str) -> Result<JffAutomaton, String> {
    match parse_jff(xml)? {
        JffParsed::Automaton(AutomatonType::PDA, a) => Ok(a),
        _ => Err("Ожидался PDA".into()),
    }
}
/// Сверяет состояния, правила и результаты до и после сохранения.
#[test]
fn round_trip() {
    let mut e = example();
    e.states[0].label = "Начало & <магазин>".into();
    let xml = to_jff(&e).unwrap();
    assert!(xml.contains("<final/>"));
    assert!(xml.contains("<pop/>"));
    let a = parse(&xml).unwrap();
    assert_eq!(
        serde_json::to_value(&a.states).unwrap(),
        serde_json::to_value(&e.states).unwrap()
    );
    assert_eq!(
        serde_json::to_value(&a.transitions).unwrap(),
        serde_json::to_value(&e.transitions).unwrap()
    );
    let before = build(&e.states, &e.transitions).unwrap();
    let after = build(&a.states, &a.transitions).unwrap();
    for input in ["", "ab", "aabb", "aab", "abb", "ba"] {
        assert_eq!(
            before.run(input, 10000, true),
            after.run(input, 10000, true)
        );
    }
}
/// Сохраняет пробелы, XML-спецсимволы, Unicode и порядок символов магазина.
#[test]
fn significant_text_and_empty_elements() {
    let mut e = example();
    e.transitions = vec![TransitionData::new_pda(
        0,
        0,
        2,
        " &<🙂".into(),
        "Z".into(),
        "ЯБ ".into(),
    )];
    let xml = to_jff(&e).unwrap();
    assert!(xml.contains("&amp;&lt;"));
    let a = parse(&xml).unwrap();
    assert_eq!(a.transitions[0].symbol, " &<🙂");
    assert_eq!(a.transitions[0].push.as_deref(), Some("ЯБ "));
    assert_eq!(
        build(&a.states, &a.transitions)
            .unwrap()
            .run(" &<🙂", 10, true)
            .path[1]
            .stack,
        "ЯБ "
    );
    let xml = to_jff(&example()).unwrap().replace("<pop/>", "<pop></pop>");
    assert_eq!(
        parse(&xml).unwrap().transitions[0].pop.as_deref(),
        Some("$")
    );
}
/// Отклоняет отсутствующие поля, неверные ссылки, дубли и некорректные слова.
#[test]
fn invalid_documents() {
    let xml = to_jff(&example()).unwrap();
    for tag in ["read", "pop", "push"] {
        let invalid = xml.replacen(&format!("<{tag}/>"), "", 1);
        assert!(parse(&invalid).is_err(), "{tag}");
    }
    assert!(parse(&xml.replacen("<from>0</from>", "", 1)).is_err());
    assert!(parse(&xml.replacen("<to>0</to>", "<to>999</to>", 1)).is_err());
    assert!(parse(&xml.replacen("id=\"1\"", "id=\"0\"", 1)).is_err());
    assert!(parse(&xml.replacen("<read>a</read>", "<read>a$</read>", 1)).is_err());
    assert!(parse(&xml.replacen("<pop/>", "<pop/><pop/>", 1)).is_err());
    let start = xml.find("<transition>").unwrap();
    let end = xml[start..].find("</transition>").unwrap() + start + "</transition>".len();
    assert!(
        parse(&xml.replace("</automaton>", &format!("{}</automaton>", &xml[start..end]))).is_err()
    );
}
/// Разрешает сохранить граф редактора без начального состояния, но запрещает его запуск.
#[test]
fn unfinished_editor_round_trip() {
    let mut e = example();
    e.states[0].isInitial = false;
    let a = parse(&to_jff(&e).unwrap()).unwrap();
    assert!(build(&a.states, &a.transitions).is_err());
}

/// Проверяет общий путь сохранения/загрузки и отсутствие регистрации повреждённого файла.
#[test]
fn file_dispatch_validates_before_registration() {
    use crate::core::{
        api::{load_via_file_with, save_automaton},
        automaton::AutomatonStore,
    };
    let store = AutomatonStore::new();
    let path = std::env::temp_dir().join(format!("flax_pda_round_trip_{}.jff", std::process::id()));
    let path_str = path.to_str().unwrap();
    save_automaton(&example(), path_str).unwrap();
    let parse_file = |xml: &str| {
        let a = parse(xml)?;
        let mut e = example();
        e.states = a.states;
        e.transitions = a.transitions;
        Ok((true, e))
    };
    let loaded = load_via_file_with(&store, path_str, "PDA", parse_file).unwrap();
    assert!(matches!(loaded.data.automatonType, AutomatonType::PDA));
    let before = store.list_ids();
    let xml = std::fs::read_to_string(&path)
        .unwrap()
        .replacen("<pop/>", "", 1);
    std::fs::write(&path, xml).unwrap();
    assert!(load_via_file_with(&store, path_str, "PDA", parse_file).is_err());
    assert_eq!(store.list_ids(), before);
    std::fs::remove_file(path).unwrap();
}
