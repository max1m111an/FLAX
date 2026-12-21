import { invoke, InvokeArgs } from "@tauri-apps/api/core";
import { ApiCommands } from "@/api/commands.ts";

/**
 * Приводит ответ бэкенда старого формата `{ status, message, ... }`
 * к форме, которую ожидают сервисы фронтенда.
 * @param command Имя Tauri-команды.
 * @param response Сырой ответ бэкенда.
 * @returns Полезная нагрузка ответа либо `undefined` для команд без данных.
 */
const unwrapResponse = (command: string, response: unknown): unknown => {
    if (typeof response !== "object" || response === null) return response;

    const payload = response as Record<string, unknown>;

    switch (command) {
    case "fa_create_new":
    case "mealy_create_new":
        return payload.automaton;
    case "fa_add_state":
    case "fa_update_state":
    case "mealy_add_state":
    case "mealy_update_state":
        return payload.state;
    case "fa_add_transition":
    case "fa_update_transition":
    case "mealy_add_transition":
    case "mealy_update_transition":
        return payload.transition;
    case "fa_run_str":
    case "fa_multi_run_str":
        return payload.traces;
    case "mealy_run_str":
        return { output: payload.output, steps: payload.steps };
    case "mealy_multi_run":
        return payload.results;
    case "fa_generate_inputs":
    case "mealy_generate_inputs":
        return payload.inputs;
    case "save_file":
    case "fa_remove_automaton":
    case "mealy_remove_automaton":
    case "fa_remove_state":
    case "mealy_remove_state":
    case "fa_remove_transition":
    case "mealy_remove_transition":
        return undefined;
    default:
        return response;
    }
};

/**
 * Универсальная функция вызова Tauri-команд с проверкой статуса ответа
 * и приведением полезной нагрузки к контракту фронтенда.
 * @param command Имя команды на бэкенде.
 * @param args Аргументы команды.
 * @returns Типизированный ответ бэкенда.
 */
export async function call<TCommand extends keyof ApiCommands>(
    command: TCommand,
    args: ApiCommands[TCommand]["req"],
): Promise<ApiCommands[TCommand]["res"]> {
    try {
        const response = await invoke<ApiCommands[TCommand]["res"] | { status: number; message?: string }>(
            command,
            args as InvokeArgs,
        );
        if (response == null) {
            if (command === "save_file" || command.includes("_remove_")) {
                return undefined as ApiCommands[TCommand]["res"];
            }
            throw new Error(`Команда ${command} не вернула данные`);
        }
        if (!("status" in response)) return response;

        const status = response.status;
        if (status !== 200) {
            throw new Error(`Ошибка API: ${String(response.message || "Неизвестная ошибка")}`);
        }

        return unwrapResponse(command, response) as ApiCommands[TCommand]["res"];
    } catch (error) {
        console.error(`[API Error] ${command}:`, error);
        if (error instanceof Error) throw error;
        if (typeof error === "object" && error !== null && "message" in error) {
            throw Object.assign(new Error(String(error.message)), error);
        }
        throw new Error(String(error));
    }
}
