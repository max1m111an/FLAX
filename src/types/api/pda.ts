import type { BaseAutomatonModel, StateFAModel, TransitionPdaModel } from "@/types/Automaton.ts";
import type { BaseStatePayload } from "@/types/Payloads.ts";

type Machine = { automatonId: number };
type StateFields = BaseStatePayload & { isFinal?: boolean };
export type PdaRule = { read: string; pop: string; push: string };
type Command<Req, Res> = { req: Req; res: Res };
export type PdaOutcome = "accepted" | "rejected" | "limitReached";
export type PdaPathStep = { stateId: number; inputPosition: number; stack: string; transitionId: number | null };
export type PdaRunResult = { outcome: PdaOutcome; configCount: number; path: PdaPathStep[] };
export type PdaLineTest = { line: string; outcome: PdaOutcome; configCount: number };

export interface PdaCommands {
    pda_create_new: Command<{ name?: string }, BaseAutomatonModel<"PDA">>;
    pda_remove_automaton: Command<Machine, void>;
    pda_add_state: Command<Machine & StateFields, StateFAModel>;
    pda_update_state: Command<Machine & StateFields & { stateId: number }, StateFAModel>;
    pda_remove_state: Command<Machine & { stateId: number }, void>;
    pda_add_transition: Command<Machine & PdaRule & { from: number; to: number }, TransitionPdaModel[]>;
    pda_update_transition: Command<Machine & Partial<PdaRule> & { transitionId: number }, TransitionPdaModel[]>;
    pda_remove_transition: Command<Machine & { transitionsId: number[] }, void>;
    pda_run_str: Command<Machine & { input: string; maxConfigs?: number }, PdaRunResult>;
    pda_multi_run: Command<Machine & { inputs: string[]; maxConfigs?: number }, PdaLineTest[]>;
    pda_generate_inputs: Command<Machine, string[]>;
}
