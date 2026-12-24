import { MooreAutomatonModel, StateMooreModel, TransitionMooreModel } from "@/types/Automaton.ts";
import { LineTestMoore, RunStepMoore, Trace } from "@/types/Testing.ts";

export type CreateMooreResponse = MooreAutomatonModel;
export type CreateMooreRequest = {
    name: string;
};
export type DeleteMooreResponse = void;
export type DeleteMooreRequest = {
    automatonId: number;
};
export type AddStateMooreRequest = {
    automatonId: number;
    label: string;
    x: number;
    y: number;
    isInitial: boolean;
    output?: string;
};

export type AddStateMooreResponse = StateMooreModel;

export type UpdateStateMooreRequest = {
    automatonId: number;
    stateId: number;
    label?: string;
    x?: number;
    y?: number;
    isInitial?: boolean;
    output?: string;
};

export type UpdateStateMooreResponse = StateMooreModel;

export type RemoveStateMooreRequest = {
    automatonId: number;
    stateId: number;
};

export type RemoveStateMooreResponse = void;

export type AddTransitMooreRequest = {
    automatonId: number;
    from: number;
    to: number;
    input: string;
};

export type AddTransitMooreResponse = TransitionMooreModel[];

export type UpdateTransitMooreRequest = {
    automatonId: number;
    transitionId: number;
    input?: string;
};

export type UpdateTransitMooreResponse = TransitionMooreModel[];

export type RemoveTransitMooreRequest = {
    automatonId: number;
    transitionsId: number[];
};

export type RemoveTransitMooreResponse = void;


export type RunStrMooreRequest = {
    automatonId: number;
    input: string;
}

export type RunStrMooreResponse = {
    output: string;
    steps: RunStepMoore[];
};

export type RunStrMooreTracesResponse = Trace<RunStepMoore>[];

export type MultiRunStrMooreRequest = {
    automatonId: number;
    inputs: string[];
}

export type MultiRunStrMooreResponse = LineTestMoore[];
