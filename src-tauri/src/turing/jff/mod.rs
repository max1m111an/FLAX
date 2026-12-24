//! Импорт и экспорт одноленточной машины.
use super::types::cell;
use crate::core::{jff::*, types::*};
use roxmltree::Node;
#[cfg(test)]
mod tests;
/// Читает обязательный элемент без обрезки пробелов.
fn field(n: Node, tag: &str) -> Result<String, String> {
    let mut nodes = n.children().filter(|x| x.has_tag_name(tag));
    let el = nodes.next().ok_or_else(|| format!("Отсутствует {tag}"))?;
    if nodes.next().is_some() {
        return Err(format!("Повтор элемента {tag}"));
    }
    Ok(el.text().unwrap_or("").into())
}
/// Разбирает состояния и проверяет правила до регистрации.
pub(crate) fn parse_automaton(root: Node) -> Result<JffAutomaton, String> {
    if root
        .descendants()
        .filter(|n| n.has_tag_name("automaton"))
        .count()
        != 1
        || root.descendants().any(|n| {
            n.has_tag_name("block")
                || n.attribute("tape").is_some_and(|v| v != "1")
                || n.has_tag_name("tapes") && n.text().unwrap_or("").trim() != "1"
        })
    {
        return Err("Поддерживается одна лента без вложенных машин".into());
    }
    let a = find_automaton(root)?;
    let states = parse_states(a, AutomatonType::TURING)?;
    let ids: std::collections::HashSet<_> = states.iter().map(|s| s.id).collect();
    if ids.len() != states.len() {
        return Err("Повтор ID состояния".into());
    }
    let mut transitions = Vec::new();
    for n in a.children().filter(|n| n.has_tag_name("transition")) {
        let (from, to) = parse_transition_endpoints(n)?;
        if !ids.contains(&from) || !ids.contains(&to) {
            return Err("Неизвестное состояние".into());
        }
        let read = field(n, "read")?;
        let write = field(n, "write")?;
        cell(&read)?;
        cell(&write)?;
        check_unique_input(&transitions, from, &read, None)?;
        let direction = super::types::parse_direction(&field(n, "move")?)?;
        transitions.push(TransitionData::new_turing(
            transitions.len() as i32,
            from,
            to,
            read,
            write,
            direction,
        ));
    }
    Ok(JffAutomaton {
        states,
        transitions,
    })
}
/// Записывает состояния и символы ленты, включая пустые.
pub(crate) fn to_jff(e: &AutomatonData) -> Result<String, String> {
    use std::fmt::Write;
    let mut xml = document_header("turing");
    write_states(&mut xml, &e.states, AutomatonType::TURING);
    write_transitions_header(&mut xml);
    for t in &e.transitions {
        let write = t.output.as_deref().ok_or("Нет символа записи")?;
        let direction = t.direction.ok_or("Нет направления")?;
        writeln!(xml,"<transition><from>{}</from><to>{}</to><read>{}</read><write>{}</write><move>{direction:?}</move></transition>",t.from,t.to,escape(&t.symbol),escape(write)).expect("запись в строку");
    }
    xml.push_str(document_footer());
    Ok(xml)
}
