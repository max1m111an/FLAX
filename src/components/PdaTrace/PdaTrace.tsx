import type { BaseStateModel } from "@/types/Automaton.ts";
import type { PdaRunResult } from "@/types/api/pda.ts";
import { pdaOutcomes } from "@/utils/pdaRules.ts";
import clsx from "clsx";
import card from "@/components/TraceCard/TraceCard.module.scss";
import styles from "./PdaTrace.module.scss";

interface Props { run: PdaRunResult; input: string; index: number; states: BaseStateModel[] }

/** Показывает конфигурации принимающего пути с позицией Unicode и вершиной магазина слева. */
export function PdaTrace({ run, input, index, states }: Props) {
    const current = run.path[Math.min(index, run.path.length - 1)];
    const chars = Array.from(input);
    const stateLabel = (id: number) => states.find((s) => s.id === id)?.label ?? `q${id}`;
    return (
        <section className={ card.wrapper } aria-label="Результат PDA">
            <strong className={ clsx(styles.outcome, styles[run.outcome]) }>{ pdaOutcomes[run.outcome] }</strong>
            <span className={ card.stateLbl }>Сохранено конфигураций: { run.configCount }</span>
            { current ? <>
                <div className={ card.titleStepWrapper }>
                    <strong>{ stateLabel(current.stateId) }</strong>
                    <span>Позиция: { current.inputPosition } / { chars.length }</span>
                </div>
                <div className={ styles.input } aria-label={ `Вход, прочитано символов: ${current.inputPosition}` }>
                    { chars.length ? chars.map((char, i) => <span key={ i }
                        className={ clsx(i < current.inputPosition && styles.read, i === current.inputPosition && styles.cursor) }>{ char === " " ? "␠" : char }</span>) : "Пустая строка" }
                </div>
                <span className={ card.positionLbl }>Магазин · вершина слева</span>
                <code className={ styles.stack }>{ current.stack.length ? JSON.stringify(current.stack) : "Пустой магазин" }</code>
                <div className={ card.history }>
                    <span className={ card.positionLbl }>История конфигураций</span>
                    { run.path.slice(0, index + 1).map((step, i) => <div key={ i } className={ styles.historyRow }>
                        <span>{ i }. { stateLabel(step.stateId) }</span>
                        <span>Позиция { step.inputPosition }</span>
                        <code>{ step.stack.length ? JSON.stringify(step.stack) : "Пусто" }</code>
                    </div>) }
                </div>
            </> : <p className={ card.stateLbl }>{ run.outcome === "limitReached"
                ? "Поиск не завершён: увеличьте лимит конфигураций или проверьте правила роста магазина."
                : "Принимающего пути нет." }</p> }
        </section>
    );
}
