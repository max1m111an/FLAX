//! Тесты выбора домена по имени IPC-команды.

use super::{Route, route};

#[test]
fn fa_commands_route_to_fa() {
    assert_eq!(route("fa_create_new"), Route::Fa);
    assert_eq!(route("fa_add_state"), Route::Fa);
    assert_eq!(route("fa_remove_automaton"), Route::Fa);
}

#[test]
fn mealy_commands_route_to_mealy() {
    assert_eq!(route("mealy_create_new"), Route::Mealy);
    assert_eq!(route("mealy_multi_run"), Route::Mealy);
    assert_eq!(route("mealy_generate_inputs"), Route::Mealy);
}

#[test]
fn moore_commands_route_to_moore() {
    assert_eq!(route("moore_add_state"), Route::Moore);
    assert_eq!(route("moore_update_state"), Route::Moore);
    assert_eq!(route("moore_remove_state"), Route::Moore);
    assert_eq!(route("moore_run_str"), Route::Moore);
    assert_eq!(route("moore_multi_run"), Route::Moore);
    assert_eq!(route("moore_generate_inputs"), Route::Moore);
    assert_eq!(route("moore_create_new"), Route::Moore);
    assert_eq!(route("moore_remove_automaton"), Route::Moore);
}

#[test]
fn other_commands_route_to_core() {
    assert_eq!(route("load_file"), Route::Core);
    assert_eq!(route("save_file"), Route::Core);
    assert_eq!(route("unknown_command"), Route::Core);
}

#[test]
fn partial_prefixes_are_not_mistaken_for_domains() {
    assert_eq!(route("fa"), Route::Core);
    assert_eq!(route("faq"), Route::Core);
    assert_eq!(route("mealy"), Route::Core);
    assert_eq!(route("mealyish"), Route::Core);
    assert_eq!(route("moore"), Route::Core);
    assert_eq!(route("mooreish"), Route::Core);
}

#[test]
fn turing_prefix_requires_underscore() {
    assert_eq!(route("turing_run_str"), Route::Turing);
    assert_eq!(route("turing"), Route::Core);
}

/// Направляет все команды PDA в свой домен только при полном префиксе.
#[test]
fn pda_commands_route_to_pda() {
    for suffix in [
        "create_new",
        "add_state",
        "update_state",
        "remove_state",
        "add_transition",
        "update_transition",
        "remove_transition",
        "run_str",
        "multi_run",
        "generate_inputs",
        "remove_automaton",
    ] {
        assert_eq!(route(&format!("pda_{suffix}")), Route::Pda);
    }
    assert_eq!(route("pda"), Route::Core);
    assert_eq!(route("pdaish"), Route::Core);
}
