import { EPS } from "@/configs/CommonConst.ts";
import { call } from "@/api/call.ts";
import { markDirty } from "@/services/dirtyState.ts";
import { IAutomatonService } from "@/services/IAutomatonService.ts";
import { AutomatonModel, StateMooreModel, TransitionMooreModel } from "@/types/Automaton.ts";
import { MultiRunStrMooreResponse, RunStrMooreTracesResponse } from "@/types/api/moore.ts";
import { MooreStatePayload } from "@/types/Payloads.ts";

/**
 * Сервис для работы с машинами Мура (MOORE).
 * Выход принадлежит состоянию, переход передаёт целую входную метку.
 */
export const mooreService: IAutomatonService<
    AutomatonModel,
    StateMooreModel,
    TransitionMooreModel,
    MooreStatePayload,
    MultiRunStrMooreResponse
> = {
    async createAutomaton (name: string) {
        const response = await call("moore_create_new", { name });
        markDirty(response.id, true);
        return response;
    },

    async deleteAutomaton (automatonId: number) {
        await call("moore_remove_automaton", { automatonId });
        markDirty(automatonId, false);
    },

    async addState (automatonId: number, payload: MooreStatePayload) {
        if (
            payload.label === undefined ||
            payload.x === undefined ||
            payload.y === undefined ||
            payload.isInitial === undefined
        ) {
            throw new Error("Не заполнены обязательные поля для создания состояния машины Мура");
        }

        const response = await call("moore_add_state", {
            automatonId,
            label: payload.label,
            x: payload.x,
            y: payload.y,
            isInitial: payload.isInitial,
            output: payload.output,
        });
        markDirty(automatonId, true);
        return response;
    },

    async removeState (automatonId: number, stateId: number) {
        await call("moore_remove_state", { automatonId, stateId });
        markDirty(automatonId, true);
    },

    async updateState (automatonId: number, stateId: number, payload: MooreStatePayload) {
        const response = await call("moore_update_state", {
            automatonId,
            stateId,
            label: payload.label,
            x: payload.x,
            y: payload.y,
            isInitial: payload.isInitial,
            output: payload.output,
        });
        markDirty(automatonId, true);
        return response;
    },

    async addTransition (automatonId: number, from: number, to: number, symbolStr: string) {
        const tokens = symbolStr.trim().split(/\s+/).filter((token) => token !== "");
        if (tokens.length === 0 || tokens.includes(EPS)) {
            throw new Error("Введите непустую входную метку машины Мура. eps запрещён.");
        }
        const newTransitions: TransitionMooreModel[] = [];

        try {
            for (const input of tokens) {

                const response = await call("moore_add_transition", {
                    automatonId,
                    from,
                    to,
                    input,
                });
                newTransitions.push(...response);
            }
        } catch (error) {
            if (newTransitions.length > 0) {
                try {
                    await call("moore_remove_transition", {
                        automatonId,
                        transitionsId: newTransitions.map((transition) => transition.id),
                    });
                } catch (rollbackError) {
                    markDirty(automatonId, true);
                    throw new Error(`Не удалось отменить добавление переходов: ${String(rollbackError)}`);
                }
            }
            throw error;
        }

        markDirty(automatonId, true);
        return newTransitions;
    },

    /**
     * Обновляет входную метку существующего перехода машины Мура.
     * @param automatonId Идентификатор автомата.
     * @param transitionId Идентификатор перехода.
     * @param changes Новая входная метка.
     * @returns Обновлённый переход.
     */
    async updateTransition (automatonId: number, transitionId: number, changes) {
        const request = {
            automatonId,
            transitionId,
            ...(changes.symbol !== undefined ? { input: changes.symbol } : {}),
        };
        const response = await call("moore_update_transition", request);
        markDirty(automatonId, true);

        return response;
    },

    async removeTransition (automatonId: number, transitionsId: number[]) {
        if (transitionsId.length === 0) return;
        await call("moore_remove_transition", { automatonId, transitionsId });
        markDirty(automatonId, true);
    },

    async runStr (automatonId: number, input: string): Promise<RunStrMooreTracesResponse> {
        const response = await call("moore_run_str", { automatonId, input });
        const consumed = response.steps.map((step) => step.symbol).join("");
        return [ { steps: response.steps, isFinal: consumed === input } ];
    },

    async runMultipleStr (automatonId: number, inputs: string[]) {
        return await call("moore_multi_run", { automatonId, inputs });
    },

    async generateTestInputs (automatonId: number) {
        return await call("moore_generate_inputs", { automatonId });
    },
};
