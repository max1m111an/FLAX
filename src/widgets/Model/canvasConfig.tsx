import { AutomatonType } from "@/types/Payloads.ts";
import { TransitionByType, TransitionModel } from "@/types/Automaton.ts";

export interface TableConfig<T extends TransitionModel> {
    separator: string;
    formatTransition: (transition: T, outputSeparator?: string) => string;
}

export type AutomatonConfigs = {
    [K in AutomatonType]: TableConfig<TransitionByType[K]>;
};

export const TABLE_CONFIGS: AutomatonConfigs = {
    FA: {
        separator: " ",
        formatTransition: (t) => t.symbol,
    },
    MEALY: {
        separator: ", ",
        formatTransition: (t, outputSeparator = " / ") => `${t.symbol}${outputSeparator}${t.output}`,
    },
};
