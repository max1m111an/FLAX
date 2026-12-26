import { EPS } from "@/configs/CommonConst.ts";
import type { AutomatonModel, TransitionEditorEntry, TransitionPdaModel } from "@/types/Automaton.ts";
import type { PdaOutcome } from "@/types/api/pda.ts";

export const pdaOutcomes: Record<PdaOutcome, string> = {
    accepted: "Принято",
    rejected: "Отклонено",
    limitReached: "Достигнут лимит конфигураций",
};

/** Проверяет три метки, сохраняя значимые пробелы и слова Unicode. */
export function validatePdaEntry(entry: TransitionEditorEntry): void {
    for (const [ field, value ] of [ [ "read", entry.symbol ], [ "pop", entry.pop ], [ "push", entry.push ] ]) {
        if (typeof value !== "string" || !value.length || (value !== EPS && value.includes(EPS))) {
            throw new Error(`${field}: введите непустое слово без ${EPS} либо ${EPS} (eps)`);
        }
    }
}

/** Кодирует правило для общего интерфейса сервиса без потери пробелов и разделителей. */
export function serializePdaEntry(entry: TransitionEditorEntry): string {
    validatePdaEntry(entry);
    return JSON.stringify([ entry.symbol, entry.pop, entry.push ]);
}

/** Декодирует правило из внутреннего представления сервиса. */
export function parsePdaEntry(text: string): Pick<TransitionPdaModel, "symbol" | "pop" | "push"> {
    const values: unknown = JSON.parse(text);
    if (!Array.isArray(values) || values.length !== 3 || values.some((v) => typeof v !== "string")) {
        throw new Error("Укажите read, pop и push");
    }
    const entry = { symbol: values[0], pop: values[1], push: values[2] };
    validatePdaEntry(entry);
    return entry;
}

/** Отображает eps и заключает слова с пробелами в кавычки. */
export function displayPdaWord(text: string): string {
    return text === EPS ? "eps" : /\s/.test(text) ? JSON.stringify(text) : text;
}

/** Формирует метку ребра: чтение, снятие и помещение в магазин. */
export function formatPdaEntry(entry: TransitionEditorEntry): string {
    return `${displayPdaWord(entry.symbol)} / ${displayPdaWord(entry.pop ?? "")} → ${displayPdaWord(entry.push ?? "")}`;
}

/** Проверяет бюджет до IPC, включая дробные и пустые значения поля. */
export function validatePdaBudget(maxConfigs?: number): void {
    if (maxConfigs !== undefined && (!Number.isInteger(maxConfigs) || maxConfigs < 1 || maxConfigs > 10000)) {
        throw new Error("Лимит конфигураций должен быть целым числом от 1 до 10 000");
    }
}

/** Выделяет данные, изменение которых делает предыдущий прогон PDA неактуальным. */
export function pdaGraphKey(automaton: AutomatonModel): string {
    return JSON.stringify([
        automaton.id,
        automaton.states.map((state) => [ state.id, state.isInitial, "isFinal" in state && state.isFinal ]),
        automaton.transitions,
    ]);
}
