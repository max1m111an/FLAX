import { formatPdaEntry, serializePdaEntry, parsePdaEntry } from "@/utils/pdaRules.ts";
import { AutomatonType } from "@/types/Payloads.ts";
import { TransitionByType, TransitionEditorEntry, TransitionModel } from "@/types/Automaton.ts";
import { parseRule, formatRule } from "@/utils/turingRules.ts";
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

const inputLabels: TableConfig<TransitionByType["FA"]> = {
    separator: " ",
    inlinePlaceholder: "a bc d",
    editorPlaceholder: "a bc d",
    editorHint: "Переходы через пробел или с новой строки. eps — «$».",
    formatTransition: (t) => t.symbol,
    toEditorEntries: (transitions) =>
        transitions.map((t) => ({ symbol: t.symbol })),
    serializeTransitionsForEditor: (transitions) =>
        transitions.map((t) => t.symbol).join(" "),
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
};

export const TABLE_CONFIGS: AutomatonConfigs = {
    PDA: {
        separator: "; ",
        inlinePlaceholder: "read / pop / push",
        editorPlaceholder: "read / pop / push",
        editorHint: "Три метки: read, pop, push. eps — «$». Пробелы значимы.",
        formatTransition: formatPdaEntry,
        toEditorEntries: (transitions) => transitions.map(({ symbol, pop, push }) => ({ symbol, pop, push })),
        serializeTransitionsForEditor: (transitions) => transitions.map(serializePdaEntry).join("\n"),
        parseTransitionsForEditor: (text) => text.split("\n").filter(Boolean).map(parsePdaEntry),
        getComparableValue: (entries) => entries.map(serializePdaEntry).sort().join("\n"),
        entryKey: serializePdaEntry,
        transitionKey: serializePdaEntry,
        getUpdateChanges: () => null,
        serializeEntryForAdd: serializePdaEntry,
    },
    TURING: {
        separator: "; ",
        inlinePlaceholder: "1 0 R",
        editorPlaceholder: "1 0 R",
        editorHint: 'По одному правилу на строку: чтение, запись, движение (L, R, S). "" — пустая ячейка, " " — пробел.',
        formatTransition: (t) => formatRule(t),
        toEditorEntries: (transitions) => transitions.map(({ symbol, output, direction }) => ({ symbol, output, direction })),
        serializeTransitionsForEditor: (transitions) => transitions.map(formatRule).join("\n"),
        parseTransitionsForEditor: (text) => {
            const rules = text.split("\n").filter((line) => line.trim()).map(parseRule);
            if (new Set(rules.map((rule) => rule.symbol)).size !== rules.length) throw new Error("Повтор символа чтения");
            return rules;
        },
        getComparableValue: (entries) => entries.map(formatRule).sort().join("\n"),
        entryKey: (entry) => entry.symbol,
        transitionKey: (transition) => transition.symbol,
        getUpdateChanges: (t, entry) => t.output === entry.output && t.direction === entry.direction
            ? null : { output: entry.output, direction: entry.direction },
        serializeEntryForAdd: formatRule,
    },
    FA: inputLabels,
    MOORE: {
        ...inputLabels,
        editorHint: "Входные метки через пробел или с новой строки. eps запрещён.",
        parseTransitionsForEditor: (value) => {
            const entries = inputLabels.parseTransitionsForEditor(value);
            if (entries.some((entry) => entry.symbol === EPS)) {
                throw new Error("Машина Мура не поддерживает eps-переходы");
            }
            return entries;
        },
    },
    MEALY: {
        separator: " ",
        inlinePlaceholder: "123 4 abc d",
        editorPlaceholder: "123 4 abc d",
        editorHint: "Пары через пробел: вход выход. eps запрещён.",
        formatTransition: (t, outputSeparator = " / ") => `${t.symbol}${outputSeparator}${t.output}`,
        toEditorEntries: (transitions) =>
            transitions.map((t) => ({ symbol: t.symbol, output: t.output })),
        serializeTransitionsForEditor: (transitions) =>
            transitions
                .flatMap((t) => [ t.symbol, String(t.output ?? "") ])
                .filter((token) => token !== "")
                .join(" "),
        parseTransitionsForEditor: (value) => {
            const entriesByInput = new Map<string, TransitionEditorEntry>();
            const tokens = value.trim().split(/\s+/).filter((token) => token !== "");

            if (tokens.length % 2 !== 0) {
                throw new Error(
                    "Ожидались пары «вход выход» через пробел: например, «123 4 abc d».",
                );
            }

            for (let index = 0; index < tokens.length; index += 2) {
                const symbol = tokens[index];
                const output = tokens[index + 1];

                if (symbol === EPS || output === EPS) {
                    throw new Error(`Переход ${index / 2 + 1}: eps запрещён для машины Мили.`);
                }

                entriesByInput.set(symbol, { symbol, output });
            }

            return Array.from(entriesByInput.values());
        },
        getComparableValue: (entries) =>
            entries.map((entry) => `${entry.symbol}→${entry.output ?? ""}`).sort().join("\n"),
        entryKey: (entry) => entry.symbol,
        transitionKey: (transition) => transition.symbol,
        getUpdateChanges: (transition, entry) =>
            transition.output === entry.output ? null : { output: entry.output },
        serializeEntryForAdd: (entry) => `${entry.symbol} ${entry.output ?? ""}`,
    },
};
