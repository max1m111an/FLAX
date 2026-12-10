/**
 * Разбивает входную строку теста на цепочки-метки по пробелам.
 * @param line Входная строка, например "ab cd".
 * @returns Массив цепочек; пустая строка даёт пустой массив.
 */
export const splitTestInput = (line: string): string[] => {
    const trimmed = line.trim();
    return trimmed === "" ? [] : trimmed.split(/\s+/);
};

/**
 * Убирает пробельные символы из входной строки перед отправкой на бэкенд:
 * бэкенд читает вход как непрерывную последовательность символов.
 * @param line Входная строка с пробелами-разделителями.
 * @returns Строка без пробелов.
 */
export const compactTestInput = (line: string): string =>
    line.replace(/\s+/g, "");

/**
 * Считает, сколько цепочек входа поглощено, по количеству поглощённых символов.
 * @param tokens Цепочки входной строки.
 * @param consumedChars Количество поглощённых символов.
 * @returns Число полностью поглощённых цепочек.
 */
export const countConsumedTokens = (
    tokens: string[],
    consumedChars: number,
): number => {
    let chars = 0;
    let count = 0;

    for (const token of tokens) {
        if (chars + token.length > consumedChars) break;
        chars += token.length;
        count++;
    }

    return count;
};
