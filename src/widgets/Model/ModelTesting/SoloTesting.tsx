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
        traces,
        currentTab,
        handlePlay,
        handleStep,
        handleStepBack,
        handleFastForward,
        handleReset,
    } = useTesting();

    const displayTraces = traces.length > 0 ? traces : [ { steps: [], isFinal: false } ];

    return (
        <>
            <Typography variant="pretitle">Входная строка</Typography>

            <Textfield
                value={ testLine }
                disabled={ isPlay }
                onChange={ (e: React.ChangeEvent<HTMLInputElement>) => {
                    setTestLine(e.target.value);
                } }
            />

            {!isPlay && (
                <Button variant="main" onClick={ handlePlay }>
                    <Play />
                    Запустить
                </Button>
            )}

            {isPlay && (
                <>
                    <div className={ styles.traceControls }>
                        <Button
                            variant="control"
                            onClick={ handleStep }
                            disabled={ currentIndex === stepCount }
                        >
                            <Forward />
                            Шаг вперед
                        </Button>
                        <Button variant="control" onClick={ handleStepBack } disabled={ currentIndex === 0 }>
                            <Back />
                            Шаг назад
                        </Button>
                    </div>

                    <div className={ styles.traceControls }>
                        <Button variant="control" fullWidth onClick={ handleFastForward } disabled={ currentIndex === stepCount }>
                            <FastForward />
                            До конца
                        </Button>

                        <Button variant="control" fullWidth onClick={ handleReset }>
                            <Reset />
                            Сброс
                        </Button>
                    </div>

                    {displayTraces.map((traceObj, i) => {
                        if (traceObj.turing) {
                            return (
                                <TuringTape
                                    key={ i }
                                    input={ testLine }
                                    run={ traceObj.turing }
                                    index={ currentIndex }
                                    states={ currentTab.automaton.states }
                                />
                            );
                        }
                        return (
                            <TraceCard
                                key={ i }
                                traceSteps={ traceObj }
                                currentIndex={ currentIndex }
                                currentAutomaton={ currentTab.automaton }
                                type={ currentTab.type }
                            />
                        );
                    })}
                </>
            )}
        </>
    );
}
