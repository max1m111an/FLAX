//! Чтение и запись машин Мура в формате JFF.
use super::api::parse_input_label;
use crate::core::jff::{
    JffAutomaton, document_footer, document_header, element_text, find_automaton, parse_states,
    parse_transitions, state_output, write_states, write_transition, write_transitions_header,
};
use crate::core::types::AutomatonType;
use crate::core::types::{AutomatonData, check_label};
use roxmltree::Node;
#[cfg(test)]
mod tests;

/// Сохраняет входные метки переходов и выходные метки состояний.
pub fn to_jff(data: &AutomatonData) -> String {
    let mut xml = document_header("moore");
    write_states(&mut xml, &data.states, AutomatonType::MOORE);
    write_transitions_header(&mut xml);
    for t in &data.transitions {
        write_transition(&mut xml, t.from, t.to, Some(&t.symbol));
    }
    xml.push_str(document_footer());
    xml
}

/// Разбирает состояния и переходы, отклоняя некорректные входы и выходы.
pub(crate) fn parse_automaton(root: Node) -> Result<JffAutomaton, String> {
    let automaton = find_automaton(root)?;
    let mut states = parse_states(automaton, AutomatonType::MOORE)?;
    for (state, node) in states
        .iter_mut()
        .zip(automaton.children().filter(|n| n.has_tag_name("state")))
    {
        state.output = Some(
            check_label(&state_output(node), "Выход состояния")
                .map_err(|_| format!("Состояние '{}' не имеет выходного символа", state.label))?,
        );
    }
    let transitions = parse_transitions(automaton, |node, _| {
        Ok((
            parse_input_label(&element_text(node, "read").unwrap_or_default())?,
            None,
        ))
    })?;
    Ok(JffAutomaton {
        states,
        transitions,
    })
}
