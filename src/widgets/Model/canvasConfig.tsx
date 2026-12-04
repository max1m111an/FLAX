import { AutomatonType } from "@/types/Payloads.ts";
import { TransitionByType, TransitionEditorEntry, TransitionModel } from "@/types/Automaton.ts";
import { EPS } from "@/configs/CommonConst.ts";

export interface TableConfig<T extends TransitionModel> {
    separator: string;
    formatTransition: (transition: T, outputSeparator?: string) => string;
    toEditorEntries: (transitions: T[]) => TransitionEditorEntry[];
    serializeTransitionsForEditor: (transitions: T[]) => string;
    parseTransitionsForEditor: (value: string) => TransitionEditorEntry[];
}

export type AutomatonConfigs = {
    [K in AutomatonType]: TableConfig<TransitionByType[K]>;
};

export const TABLE_CONFIGS: AutomatonConfigs = {
    FA: {
        separator: " ",
        formatTransition: (t) => t.symbol,
        toEditorEntries: (transitions) =>
            transitions.map((t) => ({ symbol: t.symbol })),
        serializeTransitionsForEditor: (transitions) =>
            transitions.map((t) => t.symbol).join("\n"),
        parseTransitionsForEditor: (value) => {
            const symbols = value.split(/\s+/).filter((symbol) => symbol !== "");

            return Array.from(new Set(symbols)).map((symbol) => ({ symbol }));
        },
    },
    MEALY: {
        separator: ", ",
        formatTransition: (t, outputSeparator = " / ") => `${t.symbol}${outputSeparator}${t.output}`,
        toEditorEntries: (transitions) =>
            transitions.map((t) => ({ symbol: t.symbol, output: t.output })),
        serializeTransitionsForEditor: (transitions) =>
            transitions.map((t) => `${t.symbol} ${t.output}`).join("\n"),
        parseTransitionsForEditor: (value) => {
            const entries: TransitionEditorEntry[] = [];
            const usedInputs = new Set<string>();
            const lines = value.split(/\r?\n/);

            lines.forEach((rawLine, index) => {
                const line = rawLine.trim();
                if (line === "") return;

                const match = /^(\S+) (\S+)$/.exec(line);
                if (!match) {
                    throw new Error(
                        `Строка ${index + 1}: ожидался формат «вход выход» через один пробел.`,
                    );
                }

                const [ , symbol, output ] = match;
                if (symbol === EPS || output === EPS) {
                    throw new Error(`Строка ${index + 1}: eps запрещён для машины Мили.`);
                }
                if (usedInputs.has(symbol)) {
                    throw new Error(`Строка ${index + 1}: вход «${symbol}» указан несколько раз.`);
                }

                usedInputs.add(symbol);
                entries.push({ symbol, output });
            });

            return entries;
        },
    },
};
