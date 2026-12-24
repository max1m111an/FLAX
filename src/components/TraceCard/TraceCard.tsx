import styles from "./TraceCard.module.scss";
import clsx from "clsx";
import { AutomatonModel } from "@/types/Automaton.ts";
import ArrowRight from "@/assets/svg/ArrowRight.svg?react";
import ArrowRightToLine from "@/assets/svg/ArrowRightToLine.svg?react";
import { RunStep, RunStepMealy, Trace } from "@/types/Testing.ts";
import { AutomatonType } from "@/types/Payloads.ts";
import { EPS } from "@/configs/CommonConst.ts";

interface TraceCellProps {
    symbol: string;
    output?: string;
    statusClass?: string;
    textClass?: string;
}

/** Показывает символ шага и его выход в общей ячейке трассы. */
export function TraceCell({ symbol, output, statusClass, textClass }: TraceCellProps) {
    return (
        <div className={ clsx(styles.statesWrapper, output !== undefined && styles.statesWrapperMealy, statusClass) }>
            <p className={ clsx(styles.state, textClass) }>{symbol}</p>
            {output !== undefined && (
                <p className={ clsx(styles.state, styles.stateOutput, textClass) }>{output || "\u00A0"}</p>
            )}
        </div>
    );
}

interface TraceCardProps {
    traceSteps: Trace;
    currentIndex: number;
    currentAutomaton: AutomatonModel;
    type: AutomatonType;
}

/**
 * Карточка пошагового прогона одной ветки автомата.
 */
export function TraceCard({
    traceSteps,
    currentIndex,
    currentAutomaton,
    type,
}: TraceCardProps) {
    const hasStepOutput = type !== "FA";
    const steps = traceSteps.steps ?? [];
    const initialMooreState = currentAutomaton.automatonType === "MOORE"
        ? currentAutomaton.states.find((state) => state.isInitial)
        : undefined;
    const initialStateId = currentAutomaton.states.find((s) => s.isInitial)?.id;
    const traceSymbols = steps
        .filter((step) => step.symbol !== EPS)
        .map((step) => step.symbol);
    const testLineLength = traceSymbols.length;

    let totalRealConsumed = 0;
    let sliceEnd = 0;

    for (let i = 0; i < steps.length; i++) {
        if (steps[i].symbol !== EPS) {
            totalRealConsumed++;
        }
        if (totalRealConsumed <= currentIndex) {
            sliceEnd = i + 1;
        }
    }

    const visibleSteps: (RunStep | undefined)[] = currentIndex === 0
        ? []
        : steps.slice(0, sliceEnd);

    const isFailedAtCurrentStep = currentIndex > totalRealConsumed && !traceSteps.isFinal;
    if (isFailedAtCurrentStep) {
        visibleSteps.push(undefined);
    }

    const lastExecutedStep = steps[sliceEnd - 1];
    const currentStateId = lastExecutedStep ? lastExecutedStep.to : initialStateId;
    const currentStateLabel = currentAutomaton.states.find((n) => n.id === currentStateId)?.label;

    const isAtEnd = currentIndex >= traceSymbols.length;
    const showTraceStatus = isFailedAtCurrentStep || isAtEnd;
    const isAccepted = !isFailedAtCurrentStep && isAtEnd && traceSteps.isFinal;

    return (
        <div className={ styles.wrapper }>
            <div className={ styles.titleStepWrapper }>
                <p className={ styles.positionLbl }>Позиция</p>
                <p className={ styles.stepLbl }>
                    {currentIndex}/{testLineLength}
                </p>
            </div>

            <div className={ styles.lineStateWrapper }>
                {initialMooreState && (
                    <div className={ clsx(styles.statesWrapper, styles.statesWrapperMealy, styles.statesWrapperSuccess) }>
                        <p className={ clsx(styles.state, styles.stateSuccess) }>λ</p>
                        <p className={ clsx(styles.state, styles.stateOutput, styles.stateSuccess) }>{initialMooreState.output}</p>
                    </div>
                )}
                {traceSymbols.map((char, index) => {
                    const isActiveForTrace = index <= totalRealConsumed;
                    const isPassed = index < currentIndex && isActiveForTrace;
                    const isCurrent = index === currentIndex && isActiveForTrace;
                    const isOk = index < totalRealConsumed;

                    const mealyStep = hasStepOutput
                        ? steps.filter((s) => s.symbol !== EPS)[index] as RunStepMealy | undefined
                        : undefined;
                    const output = isPassed ? (mealyStep?.output ?? "—") : "";

                    const statusClass = isPassed
                        ? (isOk ? styles.statesWrapperSuccess : styles.statesWrapperError)
                        : (isCurrent ? styles.statesWrapperCurrent : "");
                    const textClass = isPassed
                        ? (isOk ? styles.stateSuccess : styles.stateError)
                        : (isCurrent ? styles.stateCurrent : "");

                    return (
                        <TraceCell key={ index } symbol={ char } output={ hasStepOutput ? output : undefined }
                            statusClass={ statusClass } textClass={ textClass } />
                    );
                })}
            </div>

            <div className={ styles.stateStatusWrapper }>
                <p className={ styles.stateLbl }>
                    Состояние: {currentStateLabel || "—"}
                </p>
                {showTraceStatus && (
                    <p
                        className={ clsx(
                            styles.stateLbl,
                            isAccepted && styles.stateLblAccepted,
                            !isAccepted && styles.stateLblRejected,
                        ) }
                    >
                        {isAccepted ? "Принято" : "Отклонено"}
                    </p>
                )}
            </div>

            {(initialMooreState || visibleSteps.length > 0) && (
                <div className={ styles.wrapper }>
                    <p className={ styles.positionLbl }>История</p>

                    {initialMooreState && (
                        <div className={ clsx(styles.historyCard, styles.historyCardSuccess) }>
                            <span className={ styles.historyActive }>0.</span>
                            <span className={ styles.historyState }>{initialMooreState.label}<ArrowRightToLine /></span>
                            <span className={ clsx(styles.historySymbol, styles.historyMealy) }>
                                λ <ArrowRight /> {initialMooreState.output}
                            </span>
                        </div>
                    )}
                    {visibleSteps.map((step, index) => {
                        const prevStep = index > 0 ? visibleSteps[index - 1] : undefined;
                        const isOk = step !== undefined;

                        const fromNodeId = step
                            ? step.from
                            : (prevStep ? prevStep.to : initialStateId);
                        const toNodeId = step ? step.to : undefined;
                        const symbolLabel = step ? step.symbol : traceSymbols[totalRealConsumed];
                        const mealyOutput = step ? (step as RunStepMealy).output : "—";

                        return (
                            <div
                                key={ index }
                                className={ clsx(
                                    styles.historyCard,
                                    isOk ? styles.historyCardSuccess : styles.historyCardError,
                                ) }
                            >
                                <span className={ styles.historyActive }>{index + 1}.</span>
                                {(type === "FA" || hasStepOutput) && (
                                    <span className={ styles.historyState }>
                                        {currentAutomaton.states.find((n) => n.id === fromNodeId)?.label || "—"}
                                        <ArrowRight />
                                        {toNodeId !== undefined
                                            ? currentAutomaton.states.find((n) => n.id === toNodeId)?.label
                                            : "—"}
                                        <ArrowRightToLine />
                                    </span>
                                )}
                                {type === "FA" && (
                                    <span className={ styles.historySymbol }>
                                        {symbolLabel}
                                    </span>
                                )}
                                {hasStepOutput && (
                                    <span className={ clsx(styles.historySymbol, styles.historyMealy) }>
                                        {symbolLabel}
                                        <ArrowRight />
                                        {mealyOutput}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}