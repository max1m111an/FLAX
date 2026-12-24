import clsx from "clsx";
import ArrowRight from "@/assets/svg/ArrowRight.svg?react";
import ArrowRightToLine from "@/assets/svg/ArrowRightToLine.svg?react";
import type { TuringRun } from "@/types/api/turing.ts";
import { outcomes } from "@/utils/turingRules.ts";
import { TraceCell } from "@/components/TraceCard/TraceCard.tsx";
import trace from "@/components/TraceCard/TraceCard.module.scss";
import styles from "./TuringTape.module.scss";

interface Props {
    input: string;
    run: TuringRun;
    index: number;
    states: { id: number; label: string }[];
}

/** Различает пустую ячейку, пробел и записанный символ ленты. */
function cellLabel(value: string) {
    return value === "" ? "□" : value === " " ? "␣" : value;
}

/** Показывает семь ячеек вокруг головки и правило, выполненное на выбранном шаге. */
export function TuringTape({ input, run, index, states }: Props) {
    const step = run.steps[index - 1];
    const head = step?.headAfter ?? 0;
    const stateId = step?.to ?? run.steps[0]?.from ?? run.stateId;
    const label = (id: number) => states.find((state) => state.id === id)?.label ?? String(id);
    const cells = Array.from(input);
    const window = Array.from({ length: 7 }, (_, offset) => cells[head + offset - 3] ?? "");
    for (let i = 0; i < index; i++) {
        const { headBefore, write } = run.steps[i];
        const offset = headBefore - head + 3;
        if (offset >= 0 && offset < window.length) window[offset] = write;
    }

    const atEnd = index === run.stepCount;
    const headClass = atEnd && run.outcome !== "stepLimit"
        ? (run.outcome === "accepted" ? trace.statesWrapperSuccess : trace.statesWrapperError)
        : trace.statesWrapperCurrent;
    const statusClass = {
        accepted: trace.stateLblAccepted,
        rejected: trace.stateLblRejected,
        stepLimit: trace.stepLbl,
    }[run.outcome];

    return (
        <section className={ trace.wrapper } aria-label="Лента машины Тьюринга">
            <div className={ trace.titleStepWrapper }>
                <span className={ trace.positionLbl }>Позиция</span>
                <span className={ trace.stepLbl }>{index}/{run.stepCount}</span>
            </div>
            {run.steps.length > 0 && (
                <div className={ trace.lineStateWrapper } aria-label="Чтение и запись по шагам">
                    {run.steps.map((rule, i) => (
                        <TraceCell key={ i }
                            symbol={ cellLabel(rule.read) }
                            output={ cellLabel(rule.write) }
                            statusClass={ i < index ? trace.statesWrapperSuccess : i === index ? trace.statesWrapperCurrent : undefined }
                        />
                    ))}
                </div>
            )}
            <div className={ clsx(trace.stateStatusWrapper, styles.summary) }>
                <span className={ trace.stateLbl }>Состояние: {label(stateId)}</span>
                {atEnd && <span className={ clsx(trace.stateLbl, statusClass) }>{outcomes[run.outcome]}</span>}
            </div>
            {index > 0 && (
                <div className={ trace.wrapper }>
                    <p className={ trace.positionLbl }>История</p>
                    {run.steps.slice(0, index).map((executed, i) => (
                        <div key={ i } className={ clsx(trace.historyCard, trace.historyCardSuccess, styles.row) }>
                            <span className={ trace.historyActive }>{i + 1}.</span>
                            <span className={ trace.historyState }>
                                {label(executed.from)}<ArrowRight />{label(executed.to)}<ArrowRightToLine />
                            </span>
                            <span className={ clsx(trace.historySymbol, trace.historyMealy) }>
                                {cellLabel(executed.read)}<ArrowRight />{cellLabel(executed.write)}
                                <span title={ { L: "Влево", R: "Вправо", S: "На месте" }[executed.direction] }>
                                    {executed.direction}
                                </span>
                            </span>
                        </div>
                    ))}
                </div>
            )}
            <details className={ styles.tapeDetails }>
                <summary className={ trace.positionLbl }>Лента · головка в ячейке {head}</summary>
                <div className={ styles.tape } aria-label={ `Лента, головка в ячейке ${head}` }>
                    {window.map((value, i) => (
                        <div key={ i }
                            className={ clsx(trace.statesWrapper, trace.statesWrapperMealy, styles.cell, i === 3 && headClass) }
                            aria-current={ i === 3 ? "step" : undefined }
                            title={ `Ячейка ${head + i - 3}: ${value === "" ? "пустая" : JSON.stringify(value)}` }>
                            <span className={ clsx(trace.state, styles.coordinate) }>{head + i - 3}</span>
                            <span className={ clsx(trace.state, trace.stateOutput) }>{cellLabel(value)}</span>
                        </div>
                    ))}
                </div>
            </details>
        </section>
    );
}
