import type { BaseAutomatonModel, StateFAModel, TransitionTuringModel, Direction } from "@/types/Automaton.ts";
import type { BaseStatePayload } from "@/types/Payloads.ts";

type Machine = { automatonId: number };
type StateFields = BaseStatePayload & { isFinal?: boolean };
type Rule = { read: string; write: string; direction: Direction };
type Command<Req, Res> = { req: Req; res: Res };
export type TuringStep = Rule & { from: number; to: number; headBefore: number; headAfter: number };
export type TuringOutcome = "accepted" | "rejected" | "stepLimit";
export type TuringLine = { line: string; outcome: TuringOutcome; stepCount: number };
export type TuringRun = Omit<TuringLine, "line"> & {
    stateId: number;
    head: number;
    tape: { position: number; symbol: string }[];
    steps: TuringStep[];
};

export interface TuringCommands {
    turing_create_new: Command<{ name: string }, BaseAutomatonModel<"TURING">>;
    turing_remove_automaton: Command<Machine, void>;
    turing_add_state: Command<Machine & StateFields, StateFAModel>;
    turing_update_state: Command<Machine & StateFields & { stateId: number }, StateFAModel>;
    turing_remove_state: Command<Machine & { stateId: number }, void>;
    turing_add_transition: Command<Machine & Rule & { from: number; to: number }, TransitionTuringModel[]>;
    turing_update_transition: Command<Machine & Partial<Rule> & { transitionId: number }, TransitionTuringModel[]>;
    turing_remove_transition: Command<Machine & { transitionsId: number[] }, void>;
    turing_run_str: Command<Machine & { input: string; maxSteps?: number }, TuringRun>;
    turing_multi_run: Command<Machine & { inputs: string[]; maxSteps?: number }, TuringLine[]>;
    turing_generate_inputs: Command<Machine, string[]>;
}
