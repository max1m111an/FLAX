import { ComponentType, SVGProps } from "react";
import { AutomatonType } from "./Payloads";

export interface BaseStateModel {
    id: number;
    label: string;
    x: number;
    y: number;
    isInitial: boolean;
}

export interface BaseTransitionModel {
    id: number;
    from: number;
    to: number;
}

export interface StateFAModel extends BaseStateModel {
    isFinal: boolean;
}

export type StateMealyModel = BaseStateModel

export interface TransitionFAModel extends BaseTransitionModel {
    symbol: string;
}

export interface TransitionMealyModel extends BaseTransitionModel {
    symbol: string;
    output: string;
}

export interface StateMooreModel extends BaseStateModel {
    output: string;
}

export type TransitionMooreModel = TransitionFAModel;

export type Direction = "L" | "R" | "S";
export interface TransitionTuringModel extends TransitionMealyModel {
    direction: Direction;
}

export interface TransitionPdaModel extends TransitionFAModel {
    pop: string;
    push: string;
}

export type StateModel = StateFAModel | StateMealyModel | StateMooreModel;
export type TransitionModel = TransitionFAModel | TransitionMealyModel | TransitionTuringModel | TransitionPdaModel;

/**
 * Разобранный переход из редактора переходов.
 * Для FA используется только `symbol`, для Мили дополнительно `output`.
 */
export interface TransitionEditorEntry {
    symbol: string;
    output?: string;
    direction?: Direction;
    pop?: string;
    push?: string;
}

export interface TransitionByType {
    PDA: TransitionPdaModel;
    TURING: TransitionTuringModel;
    FA: TransitionFAModel;
    MEALY: TransitionMealyModel;
    MOORE: TransitionMooreModel;
}

interface StateByType {
    PDA: StateFAModel;
    TURING: StateFAModel;
    FA: StateFAModel;
    MEALY: StateMealyModel;
    MOORE: StateMooreModel;
}

export interface BaseAutomatonModel<K extends AutomatonType> {
    id: number;
    automatonType: K;
    name: string;
    states: StateByType[K][];
    transitions: TransitionByType[K][];
}

export type MooreAutomatonModel = BaseAutomatonModel<"MOORE">;
export type FAAutomatonModel = BaseAutomatonModel<"FA">;
export type MealyAutomatonModel = BaseAutomatonModel<"MEALY">;
export type AutomatonModel<K extends AutomatonType = AutomatonType> = {
    [Type in K]: BaseAutomatonModel<Type>;
}[K];

export interface Model {
    title: string;
    type: AutomatonType;
    icon: ComponentType<SVGProps<SVGSVGElement>>;
    description: string;
}