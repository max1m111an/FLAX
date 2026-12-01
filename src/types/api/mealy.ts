import { MealyAutomatonModel, StateMealyModel, TransitionMealyModel } from "@/types/Automaton.ts";
import { LineTestMealy, RunStepMealy, Trace } from "@/types/Testing.ts";

export type CreateMealyResponse = MealyAutomatonModel;
export type CreateMealyRequest = {
    name: string;
};
export type DeleteMealyResponse = void;
export type DeleteMealyRequest = {
    automatonId: number;
};
export type AddStateMealyRequest = {
    automatonId: number;
    label: string;
    x: number;
    y: number;
    isInitial: boolean;
};

export type AddStateMealyResponse = StateMealyModel;

export type UpdateStateMealyRequest = {
    automatonId: number;
    stateId: number;
    label?: string;
    x?: number;
    y?: number;
    isInitial?: boolean;
};

export type UpdateStateMealyResponse = StateMealyModel;

export type RemoveStateMealyRequest = {
    automatonId: number;
    stateId: number;
};

export type RemoveStateMealyResponse = void;

export type AddTransitMealyRequest = {
    automatonId: number;
    from: number;
    to: number;
    input: string;
    output: string;
};

export type AddTransitMealyResponse = TransitionMealyModel[];

export type UpdateTransitMealyRequest = {
    automatonId: number;
    transitionId: number;
    input?: string;
    output?: string;
    newFrom?: number;
    newTo?: number;
};

export type UpdateTransitMealyResponse = TransitionMealyModel[];

export type RemoveTransitMealyRequest = {
    automatonId: number;
    transitionsId: number[];
};

export type RemoveTransitMealyResponse = void;


export type RunStrMealyRequest = {
    automatonId: number;
    input: string;
}

export type RunStrMealyResponse = {
    output: string;
    steps: RunStepMealy[];
};

export type RunStrMealyTracesResponse = Trace<RunStepMealy>[];

export type MultiRunStrMealyRequest = {
    automatonId: number;
    inputs: string[];
}

export type MultiRunStrMealyResponse = LineTestMealy[];