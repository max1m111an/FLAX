import { PdaTrace } from "@/components/PdaTrace/PdaTrace.tsx";
import { useTabs } from "@/context/TabsContext.tsx";
import styles from "./ModelTestWidget.module.scss";
import React from "react";
import { TuringTape } from "@/components/TuringTape/TuringTape.tsx";
import Play from "@/assets/svg/Play.svg?react";
import FastForward from "@/assets/svg/FastForward.svg?react";
import Back from "@/assets/svg/Back.svg?react";
import Forward from "@/assets/svg/Forward.svg?react";
import Reset from "@/assets/svg/Reset.svg?react";
import { Button } from "@/components/ui/Button/Button.tsx";
import { Textfield } from "@/components/ui/Textfield/Textfield.tsx";
import { Typography } from "@/components/ui/Typography/Typography.tsx";
import { TraceCard } from "@/components/TraceCard/TraceCard.tsx";
import { useTesting } from "@/hooks/useTesting.tsx";

export default function SoloTesting() {
    const {
        testLine,
        setTestLine,
        isPlay,
        currentIndex,
        stepCount,
        branches,
        currentTab,
        handlePlay,
        handleStep,
        handleStepBack,
        handleFastForward,
        handleReset,
    } = useTesting();

    const { updateTab } = useTabs();
    const displayBranches = branches.length ? branches : [ { number: 1, trace: { steps: [], isFinal: false } } ];

    return (
        <>
            <div className={ styles.traceControls }>
                <Typography variant="pretitle" id="solo-input-label">Входная строка</Typography>
                <Textfield
                    aria-labelledby="solo-input-label"
                    value={ testLine }
                    disabled={ isPlay }
                    onChange={ (e: React.ChangeEvent<HTMLInputElement>) => setTestLine(e.target.value) }
                />
                { currentTab.type === "PDA" && <label>Лимит конфигураций
                    <Textfield type="number" min={ 1 } max={ 10000 } step={ 1 } disabled={ isPlay }
                        value={ currentTab.pdaMaxConfigs ?? 10000 }
                        onChange={ (e) => updateTab({ ...currentTab, pdaMaxConfigs: Number(e.target.value) }) } />
                </label> }
                {isPlay ? (
                    <>
                        <Button variant="control" onClick={ handleStepBack } disabled={ currentIndex === 0 }>
                            <Back /> Шаг назад
                        </Button>
                        <Button variant="control" onClick={ handleStep } disabled={ currentIndex === stepCount }>
                            <Forward /> Шаг вперед
                        </Button>
                        <Button variant="control" onClick={ handleFastForward } disabled={ currentIndex === stepCount }>
                            <FastForward /> До конца
                        </Button>
                        <Button variant="control" onClick={ handleReset }>
                            <Reset /> Сброс
                        </Button>
                        <Typography variant="label" className={ styles.stepCount }>Шаг {currentIndex}/{stepCount}</Typography>
                    </>
                ) : (
                    <Button variant="main" onClick={ handlePlay }>
                        <Play /> Запустить
                    </Button>
                )}
            </div>
            {isPlay && (
                <div className={ styles.branchRow } role="region" aria-label="Ветви трассировки" tabIndex={ 0 }>
                    {displayBranches.map(({ trace, number }) => trace.pda ? (
                        <PdaTrace key={ number } run={ trace.pda } input={ testLine } index={ currentIndex }
                            states={ currentTab.automaton.states } />
                    ) : trace.turing ? (
                        <TuringTape
                            key={ number }
                            input={ testLine }
                            run={ trace.turing }
                            index={ currentIndex }
                            states={ currentTab.automaton.states }
                        />
                    ) : (
                        <TraceCard
                            key={ number }
                            branchNumber={ number }
                            traceSteps={ trace }
                            currentIndex={ currentIndex }
                            currentAutomaton={ currentTab.automaton }
                            type={ currentTab.type }
                        />
                    ))}
                </div>
            )}
        </>
    );
}
