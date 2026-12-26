import type { PdaRunResult, PdaLineTest } from "@/types/api/pda.ts";
import type { TuringRun, TuringLine } from "@/types/api/turing.ts";

export type RunStepFA = {
    from: number;
    symbol: string;
    to: number;
}

export type RunStepMealy = {
    from: number;
    symbol: string;
    to: number;
    output: string;
}

export type LineTestFA = {
    line: string;
    isFinal: boolean;
    correctSymbols: number;
}
export type LineTestMealy = {
    line: string;
    output: string;
    isComplete: boolean;
}

export type LineTest = LineTestFA | LineTestMealy | TuringLine | PdaLineTest

export type RunStep = RunStepFA | RunStepMealy

export type Trace<T extends RunStep = RunStep> = {
    pda?: PdaRunResult;
    turing?: TuringRun;
    steps: T[];
    isFinal: boolean;
}

export type RunStepMoore = RunStepMealy;
export type LineTestMoore = LineTestMealy;
