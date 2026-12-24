import { EPS } from "@/configs/CommonConst.ts";
import type { Direction, TransitionEditorEntry } from "@/types/Automaton.ts";

export const outcomes = { accepted: "Принята", rejected: "Отклонена", stepLimit: "Достигнут лимит шагов" };
export type TuringRule = { symbol: string; output: string; direction: Direction };

/** Разбирает одну строку редактора, сохраняя различие между пустой ячейкой и пробелом. */
export function parseRule(line: string): TuringRule {
    const match = line.trim().match(/^("(?:\\.|[^"\\])*"|\S+)\s+("(?:\\.|[^"\\])*"|\S+)\s+([LRS])$/u);
    if (!match) throw new Error("Укажите чтение, запись и направление, например: 1 0 R");
    const cells = match.slice(1, 3).map((token) => {
        let value = token;
        if (token.startsWith('"')) {
            try { value = JSON.parse(token); } catch { throw new Error("Проверьте кавычки вокруг символа"); }
        }
        if ([ ...value ].length > 1 || value === EPS) throw new Error("Ячейка содержит один символ или пустую строку. eps запрещён.");
        return value;
    });
    return { symbol: cells[0], output: cells[1], direction: match[3] as Direction };
}

/** Записывает правило в обратимом формате редактора. */
export function formatRule(entry: TransitionEditorEntry): string {
    return [ JSON.stringify(entry.symbol), JSON.stringify(entry.output), entry.direction ].join(" ");
}
