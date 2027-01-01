import { call } from "@/api/call.ts";
import { markDirty } from "@/services/dirtyState.ts";
import { IAutomatonService } from "@/services/IAutomatonService.ts";
import { AutomatonModel, StateMealyModel, TransitionMealyModel } from "@/types/Automaton.ts";
import { MultiRunStrMealyResponse, RunStrMealyTracesResponse } from "@/types/api/mealy.ts";
import { MealyStatePayload } from "@/types/Payloads.ts";

/**
 * Сервис для работы с машинами Мили (MEALY).
 * Инкапсулирует разбор пар вход/выход, нормализацию трасс и вызов команд бэкенда.
 */
export const mealyService: IAutomatonService<
    AutomatonModel,
    StateMealyModel,
    TransitionMealyModel,
    MealyStatePayload,
    MultiRunStrMealyResponse
> = {
    async createAutomaton (name: string) {
        const response = await call("mealy_create_new", { name });
        markDirty(response.id, true);
        return response;
    },

    async deleteAutomaton (automatonId: number) {
        await call("mealy_remove_automaton", { automatonId });
        markDirty(automatonId, false);
    },

    async addState (automatonId: number, payload: MealyStatePayload) {
        if (
            payload.label === undefined ||
            payload.x === undefined ||
            payload.y === undefined ||
            payload.isInitial === undefined
        ) {
            throw new Error("Не заполнены обязательные поля для создания состояния машины Мили");
        }

        const response = await call("mealy_add_state", {
            automatonId,
            label: payload.label,
            x: payload.x,
            y: payload.y,
            isInitial: payload.isInitial,
        });
        markDirty(automatonId, true);
        return response;
    },

    async removeState (automatonId: number, stateId: number) {
        await call("mealy_remove_state", { automatonId, stateId });
        markDirty(automatonId, true);
    },

    async updateState (automatonId: number, stateId: number, payload: MealyStatePayload) {
        const response = await call("mealy_update_state", {
            automatonId,
            stateId,
            label: payload.label,
            x: payload.x,
            y: payload.y,
            isInitial: payload.isInitial,
        });
        markDirty(automatonId, true);
        return response;
    },

    async addTransition (automatonId: number, from: number, to: number, symbolStr: string) {
        const tokens = symbolStr.trim().split(/\s+/).filter((token) => token !== "");
        if (tokens.length === 0 || tokens.length % 2 !== 0) {
            throw new Error("Укажите вход и выход для каждого перехода машины Мили");
        }
        const newTransitions = new Map<string, TransitionMealyModel>();

        try {
            for (let index = 0; index + 1 < tokens.length; index += 2) {
                const input = tokens[index];
                const output = tokens[index + 1];

                const response = await call("mealy_add_transition", {
                    automatonId,
                    from,
                    to,
                    input,
                    output,
                }) as TransitionMealyModel[];
                response.forEach((transition) => {
                    newTransitions.set(`${from}:${transition.symbol}`, transition);
                });
            }
        } catch (error) {
            if (newTransitions.size > 0) {
                try {
                    await call("mealy_remove_transition", {
                        automatonId,
                        transitionsId: Array.from(newTransitions.values()).map((transition) => transition.id),
                    });
                } catch (rollbackError) {
                    markDirty(automatonId, true);
                    throw new Error(`Не удалось отменить добавление переходов: ${String(rollbackError)}`);
                }
            }
            throw error;
        }

        markDirty(automatonId, true);
        return Array.from(newTransitions.values());
    },

    /**
     * Обновляет вход и/или выход существующего перехода машины Мили.
     * @param automatonId Идентификатор автомата.
     * @param transitionId Идентификатор перехода.
     * @param changes Новые значения входа и/или выхода.
     * @returns Обновлённый переход.
     */
    async updateTransition (automatonId: number, transitionId: number, changes) {
        const request = {
            automatonId,
            transitionId,
            ...(changes.symbol !== undefined ? { input: changes.symbol } : {}),
            ...(changes.output !== undefined ? { output: changes.output } : {}),
        };
        const response = await call("mealy_update_transition", request);
        markDirty(automatonId, true);

        return response;
    },

    async removeTransition (automatonId: number, transitionsId: number[]) {
        if (transitionsId.length === 0) return;
        await call("mealy_remove_transition", { automatonId, transitionsId });
        markDirty(automatonId, true);
    },

    async runStr (automatonId: number, input: string): Promise<RunStrMealyTracesResponse> {
        const response = await call("mealy_run_str", { automatonId, input });
        return [ { steps: response.steps, isFinal: true } ];
    },

    async runMultipleStr (automatonId: number, inputs: string[]) {
        return await call("mealy_multi_run", { automatonId, inputs });
    },

    async generateTestInputs (automatonId: number) {
        return await call("mealy_generate_inputs", { automatonId });
    },
};
