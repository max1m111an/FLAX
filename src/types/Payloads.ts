export type AutomatonType = "FA" | "MEALY" | "MOORE" | "TURING" | "PDA";

export interface BaseStatePayload {
    label?: string;
    isInitial?: boolean;
    x?: number;
    y?: number;
}

export interface BaseTransitionPayload {
    from: number;
    to: number;
}

export interface FAStatePayload extends BaseStatePayload {
    type: "FA" | "TURING" | "PDA";
    isFinal?: boolean;
}

export interface MealyStatePayload extends BaseStatePayload {
    type: "MEALY";
}

export interface MooreStatePayload extends BaseStatePayload {
    type: "MOORE";
    output?: string;
}

export type StatePayload = FAStatePayload | MealyStatePayload | MooreStatePayload;

export interface FATransitionPayload extends BaseTransitionPayload {
    type: "FA";
    symbol: string;
}

export interface MealyTransitionPayload extends BaseTransitionPayload {
    type: "MEALY";
    symbol: string;
    outputSymbol: string;
}

export interface MooreTransitionPayload extends BaseTransitionPayload {
    type: "MOORE";
    symbol: string;
}

export type TransitionPayload = FATransitionPayload | MealyTransitionPayload | MooreTransitionPayload | PdaTransitionPayload;
export interface PdaTransitionPayload extends BaseTransitionPayload {
    type: "PDA";
    read: string;
    pop: string;
    push: string;
}
