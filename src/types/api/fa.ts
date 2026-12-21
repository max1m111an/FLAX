import { FAAutomatonModel, StateFAModel, TransitionFAModel } from "@/types/Automaton.ts";
import { LineTestFA, RunStepFA, Trace } from "@/types/Testing.ts";

export type CreateFAResponse = FAAutomatonModel;

export type CreateFARequest = {
    name: string;
};

export type DeleteFAResponse = void;

export type DeleteFARequest = {
    automatonId: number;
};

export type AddStateFARequest = {
    automatonId: number;
    label: string;
    x: number;
    y: number;
    isInitial: boolean;
    isFinal: boolean;
}

export type AddStateFAResponse = StateFAModel;

export type RemoveStateFARequest = {
    automatonId: number;
    stateId: number;
}

export type RemoveStateFAResponse = void;

export type UpdateStateFARequest = {
    automatonId: number;
    stateId: number;
    label?: string;
    x?: number;
    y?: number;
    isInitial?: boolean;
    isFinal?: boolean;
}

export type UpdateStateFAResponse = StateFAModel;

export type AddTransitFARequest = {
    automatonId: number;
    from: number;
    to: number;
    symbols: string[];
}

export type AddTransitFAResponse = TransitionFAModel[];

export type UpdateTransitFARequest = {
    automatonId: number;
    transitionId: number;
    newFrom?: number;
    newTo?: number;
    newSymbol?: string;
}

export type UpdateTransitFAResponse = TransitionFAModel[];

export type RemoveTransitFARequest = {
    automatonId: number;
    transitionsId: number[];
}

export type RemoveTransitFAResponse = void;


export type RunStrFARequest = {
    automatonId: number;
    input: string;
}

export type RunStrFAResponse = Trace<RunStepFA>[];


export type MultiRunStrFARequest = {
    automatonId: number;
    inputs: string[];
}

export type MultiRunStrFAResponse = LineTestFA[];

export type GenerateInputsRequest = {
    automatonId: number;
}

export type GenerateInputsResponse = string[];
