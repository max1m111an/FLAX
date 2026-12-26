import { Trace } from "@/types/Testing.ts";
import { TransitionEditorEntry } from "@/types/Automaton.ts";

export interface IAutomatonService<
    TAutomaton,
    TState,
    TTransition,
    TStatePayload,
    TMultiRunResponse
> {
    createAutomaton(name: string): Promise<TAutomaton>;
    deleteAutomaton(id: number): Promise<void>;

    addState(automatonId: number, payload: TStatePayload): Promise<TState>;
    updateState(automatonId: number, stateId: number, payload: Partial<TStatePayload>): Promise<TState>;
    removeState(automatonId: number, stateId: number): Promise<void>;

    addTransition(automatonId: number, from: number, to: number, symbolStr: string): Promise<TTransition[]>;
    updateTransition(
        automatonId: number,
        transitionId: number,
        changes: Partial<TransitionEditorEntry>,
    ): Promise<TTransition[]>;
    removeTransition(automatonId: number, transitionsId: number[]): Promise<void>;

    runStr(automatonId: number, input: string, options?: { maxConfigs?: number }): Promise<Trace[]>;
    runMultipleStr(automatonId: number, inputs: string[], options?: { maxConfigs?: number }): Promise<TMultiRunResponse>;
    generateTestInputs(automatonId: number): Promise<string[]>;
}
