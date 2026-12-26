import { call } from "@/api/call.ts";
import { markDirty } from "@/services/dirtyState.ts";
import type { IAutomatonService } from "@/services/IAutomatonService.ts";
import type { BaseAutomatonModel, StateFAModel, TransitionPdaModel } from "@/types/Automaton.ts";
import type { BaseStatePayload } from "@/types/Payloads.ts";
import type { PdaLineTest } from "@/types/api/pda.ts";
import { parsePdaEntry, validatePdaBudget } from "@/utils/pdaRules.ts";

/** Помечает вкладку изменённой после успешной операции. */
async function changed<T>(id: number, operation: Promise<T>): Promise<T> {
    const result = await operation;
    markDirty(id, true);
    return result;
}

export const pdaService: IAutomatonService<BaseAutomatonModel<"PDA">, StateFAModel, TransitionPdaModel,
    BaseStatePayload & { isFinal?: boolean }, PdaLineTest[]> = {
        async createAutomaton(name) {
            const machine = await call("pda_create_new", { name });
            markDirty(machine.id, true);
            return machine;
        },
        async deleteAutomaton(automatonId) {
            await call("pda_remove_automaton", { automatonId });
            markDirty(automatonId, false);
        },
        addState(automatonId, { label, x, y, isInitial, isFinal }) {
            return changed(automatonId, call("pda_add_state", { automatonId, label, x, y, isInitial, isFinal }));
        },
        updateState(automatonId, stateId, { label, x, y, isInitial, isFinal }) {
            return changed(automatonId, call("pda_update_state", { automatonId, stateId, label, x, y, isInitial, isFinal }));
        },
        removeState(automatonId, stateId) {
            return changed(automatonId, call("pda_remove_state", { automatonId, stateId }));
        },
        async addTransition(automatonId, from, to, text) {
            const { symbol: read, pop, push } = parsePdaEntry(text);
            return changed(automatonId, call("pda_add_transition", { automatonId, from, to, read, pop, push }));
        },
        updateTransition(automatonId, transitionId, { symbol: read, pop, push }) {
            return changed(automatonId, call("pda_update_transition", { automatonId, transitionId, read, pop, push }));
        },
        async removeTransition(automatonId, transitionsId) {
            if (transitionsId.length) await changed(automatonId, call("pda_remove_transition", { automatonId, transitionsId }));
        },
        async runStr(automatonId, input, options) {
            validatePdaBudget(options?.maxConfigs);
            const run = await call("pda_run_str", { automatonId, input, maxConfigs: options?.maxConfigs });
            return [ { steps: [], isFinal: run.outcome === "accepted", pda: run } ];
        },
        async runMultipleStr(automatonId, inputs, options) {
            validatePdaBudget(options?.maxConfigs);
            return call("pda_multi_run", { automatonId, inputs, maxConfigs: options?.maxConfigs });
        },
        generateTestInputs(automatonId) {
            return call("pda_generate_inputs", { automatonId });
        },
    };
