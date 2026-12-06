import { AutomatonType } from "@/types/Payloads.ts";
import { TransitionByType, TransitionEditorEntry, TransitionModel } from "@/types/Automaton.ts";
import { EPS } from "@/configs/CommonConst.ts";

export interface TableConfig<T extends TransitionModel> {
    separator: string;
    inlinePlaceholder: string;
    editorPlaceholder: string;
    editorHint: string;
    formatTransition: (transition: T, outputSeparator?: string) => string;
    toEditorEntries: (transitions: T[]) => TransitionEditorEntry[];
    serializeTransitionsForEditor: (transitions: T[]) => string;
    parseTransitionsForEditor: (value: string) => TransitionEditorEntry[];
    getComparableValue: (entries: TransitionEditorEntry[]) => string;
    entryKey: (entry: TransitionEditorEntry) => string;
    transitionKey: (transition: T) => string;
    getUpdateChanges: (
        transition: T,
        entry: TransitionEditorEntry,
    ) => Partial<TransitionEditorEntry> | null;
    serializeEntryForAdd: (entry: TransitionEditorEntry) => string;
}

export type AutomatonConfigs = {
    [K in AutomatonType]: TableConfig<TransitionByType[K]>;
};

export const TABLE_CONFIGS: AutomatonConfigs = {
    FA: {
        separator: " ",
        inlinePlaceholder: "abc",
        editorPlaceholder: "a b c",
        editorHint: "Переходы через пробел или с новой строки. eps — «$».",
        formatTransition: (t) => t.symbol,
        toEditorEntries: (transitions) =>
            transitions.map((t) => ({ symbol: t.symbol })),
        serializeTransitionsForEditor: (transitions) =>
            transitions.map((t) => t.symbol).join("\n"),
        parseTransitionsForEditor: (value) => {
            const symbols = value.split(/\s+/).filter((symbol) => symbol !== "");

            return Array.from(new Set(symbols)).map((symbol) => ({ symbol }));
        },
        getComparableValue: (entries) =>
            entries.map((entry) => entry.symbol).sort().join("\n"),
        entryKey: (entry) => entry.symbol,
        transitionKey: (transition) => transition.symbol,
        getUpdateChanges: () => null,
        serializeEntryForAdd: (entry) => entry.symbol,
    },
    MEALY: {
        separator: ", ",
        inlinePlaceholder: "ab cd",
        editorPlaceholder: "a b\nc d",
        editorHint: "Каждая строка: вход пробел выход, без «/».",
        formatTransition: (t, outputSeparator = " / ") => `${t.symbol}${outputSeparator}${t.output}`,
        toEditorEntries: (transitions) =>
            transitions.map((t) => ({ symbol: t.symbol, output: t.output })),
        serializeTransitionsForEditor: (transitions) =>
            transitions.map((t) => `${t.symbol} ${t.output}`).join("\n"),
        parseTransitionsForEditor: (value) => {
            const entriesByInput = new Map<string, TransitionEditorEntry>();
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

                entriesByInput.set(symbol, { symbol, output });
            });

            return Array.from(entriesByInput.values());
        },
        getComparableValue: (entries) =>
            entries.map((entry) => `${entry.symbol} ${entry.output ?? ""}`).sort().join("\n"),
        entryKey: (entry) => entry.symbol,
        transitionKey: (transition) => transition.symbol,
        getUpdateChanges: (transition, entry) =>
            transition.output === entry.output ? null : { output: entry.output },
        serializeEntryForAdd: (entry) => `${entry.symbol},${entry.output ?? ""}`,
    },
};
