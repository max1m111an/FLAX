import { call } from "@/api/call.ts";
import { markDirty } from "@/services/dirtyState.ts";
import type { IAutomatonService } from "@/services/IAutomatonService.ts";
import type { BaseAutomatonModel, StateFAModel, TransitionTuringModel } from "@/types/Automaton.ts";
import type { BaseStatePayload } from "@/types/Payloads.ts";
import type { TuringLine } from "@/types/api/turing.ts";
import { parseRule } from "@/utils/turingRules.ts";

/** Помечает вкладку изменённой после успешной операции. */
async function changed<T>(id: number, operation: Promise<T>): Promise<T> {
    const result = await operation;
    markDirty(id, true);
    return result;
}

export const turingService: IAutomatonService<BaseAutomatonModel<"TURING">, StateFAModel, TransitionTuringModel,
    BaseStatePayload & { isFinal?: boolean }, TuringLine[]> = {
        async createAutomaton(name) {
            const machine = await call("turing_create_new", { name });
            markDirty(machine.id, true);
            return machine;
        },
        async deleteAutomaton(automatonId) {
            await call("turing_remove_automaton", { automatonId });
            markDirty(automatonId, false);
        },
        addState(automatonId, { label, x, y, isInitial, isFinal }) {
            return changed(automatonId, call("turing_add_state", { automatonId, label, x, y, isInitial, isFinal }));
        },
        updateState(automatonId, stateId, { label, x, y, isInitial, isFinal }) {
            return changed(automatonId, call("turing_update_state", { automatonId, stateId, label, x, y, isInitial, isFinal }));
        },
        removeState(automatonId, stateId) {
            return changed(automatonId, call("turing_remove_state", { automatonId, stateId }));
        },
        async addTransition(automatonId, from, to, text) {
            const { symbol: read, output: write, direction } = parseRule(text);
            return changed(automatonId, call("turing_add_transition", { automatonId, from, to, read, write, direction }));
        },
        updateTransition(automatonId, transitionId, { symbol: read, output: write, direction }) {
            return changed(automatonId, call("turing_update_transition", { automatonId, transitionId, read, write, direction }));
        },
        async removeTransition(automatonId, transitionsId) {
            if (transitionsId.length) await changed(automatonId, call("turing_remove_transition", { automatonId, transitionsId }));
        },
        async runStr(automatonId, input) {
            const run = await call("turing_run_str", { automatonId, input });
            return [ { steps: run.steps.map((step) => ({ ...step, symbol: step.read })), isFinal: run.outcome === "accepted", turing: run } ];
        },
        runMultipleStr(automatonId, inputs) {
            return call("turing_multi_run", { automatonId, inputs });
        },
        generateTestInputs(automatonId) {
            return call("turing_generate_inputs", { automatonId });
        },
    };
