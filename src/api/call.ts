import { invoke, InvokeArgs } from "@tauri-apps/api/core";
import { ApiCommands } from "@/api/commands.ts";

/**
 * Универсальная функция вызова Tauri-команд. Ошибки бэкенда приходят через reject `invoke`.
 * @param command Имя команды на бэкенде.
 * @param args Аргументы команды.
 * @returns Типизированный ответ бэкенда.
 */
export async function call<TCommand extends keyof ApiCommands>(
    command: TCommand,
    args: ApiCommands[TCommand]["req"],
): Promise<ApiCommands[TCommand]["res"]> {
    try {
        return await invoke<ApiCommands[TCommand]["res"]>(
            command,
            args as InvokeArgs,
        );
    } catch (error) {
        console.error(`[API Error] ${command}:`, error);
        throw error;
    }
}