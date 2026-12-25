//! Чтение и запись JFF для автомата с магазинной памятью.
use crate::core::{jff::*, types::*};
use crate::pda::types::validate_graph;
use roxmltree::Node;
#[cfg(test)]
mod tests;

/// Читает обязательную метку без обрезки пробелов; пустой элемент обозначает eps.
fn field(n: Node, tag: &str) -> Result<String, String> {
    let mut nodes = n.children().filter(|n| n.has_tag_name(tag));
    let node = nodes.next().ok_or_else(|| format!("Отсутствует {tag}"))?;
    if nodes.next().is_some() {
        return Err(format!("Повтор элемента {tag}"));
    }
    let text: String = node
        .children()
        .filter(|n| n.is_text())
        .filter_map(|n| n.text())
        .collect();
    Ok(if text.is_empty() {
        EPSILON.into()
    } else {
        text
    })
}

/// Разбирает и проверяет граф до регистрации в хранилище; допускает незавершённый редактор.
pub(crate) fn parse_automaton(root: Node) -> Result<JffAutomaton, String> {
    let a = find_automaton(root)?;
    let states = parse_states(a, AutomatonType::PDA)?;
    let mut transitions = Vec::new();
    for n in a.children().filter(|n| n.has_tag_name("transition")) {
        let (from, to) = parse_transition_endpoints(n)?;
        transitions.push(TransitionData::new_pda(
            transitions.len() as i32,
            from,
            to,
            field(n, "read")?,
            field(n, "pop")?,
            field(n, "push")?,
        ));
    }
    validate_graph(&states, &transitions)?;
    Ok(JffAutomaton {
        states,
        transitions,
    })
}

/// Сохраняет граф, записывая eps пустыми элементами и экранируя слова.
pub(crate) fn to_jff(e: &AutomatonData) -> Result<String, String> {
    if !matches!(e.automatonType, AutomatonType::PDA) {
        return Err("Ожидался магазинный автомат".into());
    }
    validate_graph(&e.states, &e.transitions)?;
    let mut xml = document_header("pda");
    write_states(&mut xml, &e.states, AutomatonType::PDA);
    write_transitions_header(&mut xml);
    let mut transitions: Vec<_> = e.transitions.iter().collect();
    transitions.sort_by_key(|t| t.id);
    for t in transitions {
        xml.push_str(&format!(
            "\t\t<transition><from>{}</from><to>{}</to>",
            t.from, t.to
        ));
        for (tag, text) in [
            ("read", t.symbol.as_str()),
            ("pop", t.pop.as_deref().ok_or("Отсутствует pop")?),
            ("push", t.push.as_deref().ok_or("Отсутствует push")?),
        ] {
            if text == EPSILON {
                xml.push_str(&format!("<{tag}/>"));
            } else {
                xml.push_str(&format!("<{tag}>{}</{tag}>", escape(text)));
            }
        }
        xml.push_str("</transition>\n");
    }
    xml.push_str(document_footer());
    Ok(xml)
}
