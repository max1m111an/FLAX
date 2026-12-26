import { pdaOutcomes } from "@/utils/pdaRules.ts";
import { outcomes } from "@/utils/turingRules.ts";
import React from "react";
import clsx from "clsx";
import styles from "./ModelTestWidget.module.scss";
import { LineTest, LineTestFA, LineTestMealy } from "@/types/Testing.ts";
import { countConsumedTokens, splitTestInput } from "@/utils/testTokens.ts";

const isFA = (trace: LineTest): trace is LineTestFA => "isFinal" in trace;
const isMealy = (trace: LineTest): trace is LineTestMealy => "output" in trace;

export interface TableConfig {
    header: string;
    getRowClass: (trace: LineTest) => string;
    renderInputCell: (trace: LineTest) => React.ReactNode;
    renderResultCell: (trace: LineTest) => React.ReactNode;
}

const outputTable: TableConfig = {
    header: "Вывод",
    getRowClass: (trace) => {
        if (!isMealy(trace)) return "";
        return trace.isComplete ? styles.rowAccepted : styles.rowRejected;
    },
    renderInputCell: (trace) => {
        if (!isMealy(trace)) return null;

        const textClass = trace.isComplete ? styles.charSuccess : styles.charError;
        const tokens = splitTestInput(trace.line);

        return (
            <div className={ styles.charCell }>
                {tokens.map((token, index) => (
                    <span key={ index } className={ clsx(styles.resultChar, textClass) }>
                        {token}
                    </span>
                ))}
            </div>
        );
    },
    renderResultCell: (trace) => {
        if (!isMealy(trace)) return null;

        const statusClass = trace.isComplete ? styles.statusAccepted : styles.statusRejected;

        return (
            <td className={ clsx(styles.tableCell, statusClass) }>
                {trace.output || "-"}
            </td>
        );
    },
};

export const TABLE_CONFIGS: Record<string, TableConfig> = {
    PDA: {
        header: "Исход · конфигурации",
        getRowClass: (trace) => "configCount" in trace
            ? trace.outcome === "accepted" ? styles.rowAccepted : trace.outcome === "rejected" ? styles.rowRejected : ""
            : "",
        renderInputCell: (trace) => <code>{ JSON.stringify(trace.line) }</code>,
        renderResultCell: (trace) => "configCount" in trace && <td className={ styles.tableCell }>{ pdaOutcomes[trace.outcome] } · { trace.configCount }</td>,
    },
    TURING: {
        header: "Результат",
        getRowClass: (trace) => "outcome" in trace && trace.outcome === "accepted" ? styles.rowAccepted : "",
        renderInputCell: (trace) => <code>{JSON.stringify(trace.line)}</code>,
        renderResultCell: (trace) => "stepCount" in trace && <td>{outcomes[trace.outcome]} · {trace.stepCount}</td>,
    },
    FA: {
        header: "Статус",
        getRowClass: (trace) => {
            if (!isFA(trace)) return "";
            return trace.isFinal ? styles.rowAccepted : styles.rowRejected;
        },
        renderInputCell: (trace) => {
            if (!isFA(trace)) return null;

            const tokens = splitTestInput(trace.line);
            const consumed = countConsumedTokens(tokens, trace.correctSymbols);

            return (
                <div className={ styles.charCell }>
                    {tokens.map((token, index) => (
                        <span key={ index }
                            className={ clsx(styles.resultChar, index < consumed ? styles.charSuccess : styles.charError) }>
                            {token}
                        </span>
                    ))}
                </div>
            );
        },
        renderResultCell: (trace) => {
            if (!isFA(trace)) return null;
            return (
                <td className={ trace.isFinal ? styles.statusAccepted : styles.statusRejected }>
                    {trace.isFinal ? "Принята" : "Отклонена"}
                </td>
            );
        },
    },
    MEALY: outputTable,
    MOORE: outputTable,
};
