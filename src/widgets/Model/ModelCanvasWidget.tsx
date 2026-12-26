import { PdaTransitionEditor } from "@/components/PdaTransitionEditor/PdaTransitionEditor.tsx";
import { serializePdaEntry } from "@/utils/pdaRules.ts";
import { Modal } from "@/components/Modal/Modal.tsx";
import { Button } from "@/components/ui/Button/Button.tsx";
import { State } from "@/components/State/State.tsx";
import React, { useCallback, useMemo, useRef, useState } from "react";
import Transition from "@/components/Edge/Transition.tsx";
import calculatePoints, { buildSelfLoop } from "@/utils/calculatePoints.ts";
import { Textfield } from "@/components/ui/Textfield/Textfield.tsx";
import styles from "./ModelCanvasWidget.module.scss";
import { useCurrentTab } from "@/context/TabsContext.tsx";
import { AutomatonModel, TransitionByType, TransitionModel } from "@/types/Automaton.ts";
import { NODE_RADIUS, NODE_SIZE } from "@/configs/CanvasConst.ts";
import { ContextMenuInput, ContextMenuItem, useContextMenu } from "@/context/ContextMenuContext.tsx";
import Mark from "@/assets/svg/Mark.svg?react";
import { useStateActions } from "@/hooks/useStateAction.tsx";
import { AutomatonType } from "@/types/Payloads.ts";
import { useTransitionAction } from "@/hooks/useTransitionAction.tsx";
import { TABLE_CONFIGS } from "@/widgets/Model/canvasConfig.tsx";
import { EditTransitionsModal } from "@/widgets/Model/EditTransitionsModal.tsx";
import { getNextStateLabel } from "@/utils/generateLabels.ts";
import stateStyles from "@/components/State/StateNode.module.scss";

export default function ModelCanvasWidget<K extends AutomatonType>({ automaton }: { automaton: AutomatonModel<K> }) {
    const currentTab = useCurrentTab();
    const type: K = automaton.automatonType;
    const { separator, formatTransition, inlinePlaceholder } = TABLE_CONFIGS[type];

    const [ draftState, setDraftState ] = useState<{ x: number; y: number } | null>(null);
    const [ editingOutputId, setEditingOutputId ] = useState<number | null>(null);
    const [ output, setOutput ] = useState("");

    const [ openModal, setOpenModal ] = useState<boolean>(false);
    const [ targetTransitionsPair, setTargetTransitionsPair ] = useState<{ from: number; to: number } | null>(null);

    const [ tempEdge, setTempEdge ] = useState<{
        from: { x: number; y: number };
        to: { x: number; y: number };
    } | null>(null);

    const [ draftEdge, setDraftEdge ] = useState<{
        from: number;
        to: number;
    } | null>(null);

    const { setMenuState } = useContextMenu();
    const { handleOutputChange, handleFinalChange, handleInitialChange, handleNameChange, addState, removeState, saveStatePosition, moveStateLocal } = useStateActions();
    const { addTransition, removeTransition, applyTransitionsEdit } = useTransitionAction();

    const canvasRef = useRef<HTMLDivElement | null>(null);
    const getCanvasRect = useCallback((): DOMRect => canvasRef.current!.getBoundingClientRect(), []);

    const handleModalClose = useCallback(() => {
        setOpenModal(false);
        setTargetTransitionsPair(null);
    }, []);

    const transitions: TransitionByType[K][] = automaton.transitions;
    const canvasBounds = useMemo(() => automaton.states.reduce((bounds, state) => ({
        minWidth: Math.max(bounds.minWidth, state.x + NODE_SIZE),
        minHeight: Math.max(bounds.minHeight, state.y + NODE_SIZE),
    }), { minWidth: 0, minHeight: 0 }), [ automaton.states ]);

    const modalTransitions = useMemo(() => {
        if (!targetTransitionsPair) return [];
        return transitions.filter(
            (t) => t.from === targetTransitionsPair.from && t.to === targetTransitionsPair.to,
        );
    }, [ targetTransitionsPair, transitions ]);

    const { groupedTransitions, directedKeys } = useMemo(() => {
        const groups = Object.values(
            transitions.reduce<Record<string, TransitionByType[K][]>>((acc, edge) => {
                const key = `${edge.from}-${edge.to}`;
                if (!acc[key]) acc[key] = [];
                acc[key].push(edge);
                return acc;
            }, {}),
        ).map((group) => ({
            ...group[0],
            allSymbols: group.map((t) => formatTransition(t)),
        }));

        const keys = new Set(transitions.map((t) => `${t.from}-${t.to}`));

        return { groupedTransitions: groups, directedKeys: keys };
    }, [ transitions, formatTransition ]);

    const clampToCanvas = (x: number, y: number) => {
        const rect = getCanvasRect();
        return {
            x: Math.max(0, Math.min(x, rect.width - NODE_SIZE)),
            y: Math.max(0, Math.min(y, rect.height - NODE_SIZE)),
        };
    };

    const handleAddState = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = getCanvasRect();
        const { x, y } = clampToCanvas(
            e.clientX - rect.left - NODE_RADIUS,
            e.clientY - rect.top - NODE_RADIUS,
        );

        if (type === "MOORE") {
            setDraftState({ x, y });
        } else {
            addState(x, y);
        }
    };

    const handleEdgeDrop = (startState: number, endState?: number) => {
        setTempEdge(null);
        if (endState === undefined) return;
        if (type === "TURING") {
            setTargetTransitionsPair({ from: startState, to: endState });
            setOpenModal(true);
            return;
        }
        setDraftEdge({ from: startState, to: endState });
    };

    const handleAddTransition = async (startState: number, endState: number, symbolStr: string) => {
        setDraftEdge(null);
        addTransition(startState, endState, symbolStr);
    };

    const handleTransitionEditRequest = useCallback((transitionId: number) => {
        const clickedTransition = transitions.find((t) => t.id === transitionId);
        if (!clickedTransition) return;

        setTargetTransitionsPair({ from: clickedTransition.from, to: clickedTransition.to });
        setOpenModal(true);
    }, [ transitions ]);

    const handleTransitionDeleteRequest = useCallback((transitionId: number) => {
        removeTransition(transitionId);
    }, [ removeTransition ]);

    const inlinePair = draftEdge ?? (type === "PDA" ? targetTransitionsPair : null);

    const CURVE = 40;

    const hasReverse = (from: number, to: number): boolean =>
        from !== to && directedKeys.has(`${to}-${from}`);

    const handleRightClickState = (e: React.MouseEvent, stateId: number) => {
        e.preventDefault();
        e.stopPropagation();
        const clickedState = automaton.states.find((state) => state.id === stateId);

        if (!clickedState) return;
        const isFinal = "isFinal" in clickedState ? clickedState.isFinal === true : false;
        setMenuState({
            visible: true,
            x: e.pageX,
            y: e.pageY,
            content: (
                <>
                    <ContextMenuItem
                        onClick={ (e) => e.stopPropagation() }
                        isInput
                    >
                        <ContextMenuInput
                            defaultValue={ clickedState.label }
                            onKeyDown={ (e) => {
                                if (e.key === "Enter") {
                                    handleNameChange(e.currentTarget.value, clickedState.id);
                                }
                            } }
                            onBlur={ (e) => {
                                handleNameChange(e.currentTarget.value, clickedState.id);
                            } }
                        />
                    </ContextMenuItem>
                    <ContextMenuItem onClick={ () => handleInitialChange(!clickedState.isInitial, clickedState.id) }>
                        Начальное
                        {clickedState.isInitial && <Mark />}
                    </ContextMenuItem>
                    {"output" in clickedState && (
                        <ContextMenuItem onClick={ () => {
                            setOutput(clickedState.output);
                            setEditingOutputId(clickedState.id);
                        } }>
                            Изменить выход
                        </ContextMenuItem>
                    )}
                    {"isFinal" in clickedState && (
                        <ContextMenuItem onClick={ () => handleFinalChange(!isFinal, clickedState.id) }>
                            Финальное
                            {isFinal && <Mark />}
                        </ContextMenuItem>
                    )}
                    <ContextMenuItem onClick={ () => removeState(clickedState.id) } isRed>
                        Удалить
                    </ContextMenuItem>
                </>
            ),
        });
    };

    const handleRightClickTransition = (e: React.MouseEvent, transitionId: number) => {
        e.preventDefault();
        e.stopPropagation();

        setMenuState({
            visible: true,
            x: e.pageX,
            y: e.pageY,
            content: (
                <ContextMenuItem onClick={ () => handleTransitionEditRequest(transitionId) }>
                    Изменить
                </ContextMenuItem>
            ),
        });
    };

    return (
        <div
            ref={ canvasRef }
            className={ styles.modelCanvasWrapper }
            style={ canvasBounds }
            onClick={ (e) => {
                if (currentTab.activeControl === "node" && e.currentTarget.contains(e.target as Node)) {
                    handleAddState(e);
                }
            } }
        >
            {automaton.states.map((state) => (
                <State
                    label={ state.label }
                    output={ "output" in state ? state.output : undefined }
                    initialPosition={ { x: state.x, y: state.y } }
                    isInitial={ state.isInitial }
                    isFinal={ "isFinal" in state ? state.isFinal : false }
                    onStartEdge={ (pos) => setTempEdge({ from: pos, to: pos }) }
                    onMoveEdge={ (pos) =>
                        setTempEdge((prev) => prev && { ...prev, to: pos })
                    }
                    onEndEdge={ (hoveredNodeId) => handleEdgeDrop(state.id, hoveredNodeId) }
                    key={ state.id }
                    id={ state.id }
                    onDeleteNode={ () => removeState(state.id) }
                    onMoveNode={ moveStateLocal }
                    onEndMoveNode={ (id, pos) => saveStatePosition(id, pos.x, pos.y) }
                    getCanvasRect={ getCanvasRect }
                    onContextMenu={ (e) => handleRightClickState(e, state.id) }
                    highlightStatus={ currentTab.selectedState?.find((s) => s.id === state.id)?.status || null }
                    activeControl={ currentTab.activeControl }
                />
            ))}

            <svg style={ { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", pointerEvents: "none" } }>
                {groupedTransitions.map((edgeGroup) => {
                    const relatedTransitionIds = transitions
                        .filter((t) => edgeGroup.from !== undefined && edgeGroup.to !== undefined && t.from === edgeGroup.from && t.to === edgeGroup.to)
                        .map((t) => t.id);

                    const highlightData = currentTab.selectedTransition?.find((h) =>
                        relatedTransitionIds.includes(h.id),
                    );
                    const highlightStatus = highlightData ? highlightData.status : null;
                    const isSelected = !!(highlightData && !highlightData.status);

                    if (edgeGroup.from === edgeGroup.to) {
                        const state = automaton.states.find((s) => s.id === edgeGroup.from);
                        if (!state) return null;
                        const loop = buildSelfLoop(state.x, state.y);
                        if (!loop) return null;

                        return (
                            <Transition
                                key={ edgeGroup.id }
                                id={ edgeGroup.id }
                                x1={ loop.textX }
                                y1={ loop.textY }
                                x2={ loop.textX }
                                y2={ loop.textY }
                                loopD={ loop.d }
                                textX={ loop.textX }
                                textY={ loop.textY }
                                angle={ 0 }
                                label={ edgeGroup.allSymbols.join(separator) }
                                activeControl={ currentTab.activeControl }
                                highlightStatus={ highlightStatus }
                                isSelected={ isSelected }
                                onMouseDown={ (edgeId) => {
                                    if (currentTab.activeControl === "trashcan") {
                                        handleTransitionDeleteRequest(edgeId);
                                    }
                                } }
                                onContextMenu={ (e) => handleRightClickTransition(e, edgeGroup.id) }
                            />
                        );
                    }

                    const reverse = hasReverse(edgeGroup.from, edgeGroup.to);
                    const bend = reverse ? -CURVE : 0;
                    const points = calculatePoints(edgeGroup, automaton.states, bend);

                    if (!points) return null;

                    return (
                        <Transition
                            key={ edgeGroup.id }
                            id={ edgeGroup.id }
                            x1={ points.x1 }
                            y1={ points.y1 }
                            x2={ points.x2 }
                            y2={ points.y2 }
                            cx={ points.cx }
                            cy={ points.cy }
                            curved={ points.curved }
                            textX={ points.textX }
                            textY={ points.textY }
                            angle={ points.angle }
                            label={ edgeGroup.allSymbols.join(separator) }
                            activeControl={ currentTab.activeControl }
                            highlightStatus={ highlightStatus }
                            isSelected={ isSelected }
                            onMouseDown={ (edgeId) => {
                                if (currentTab.activeControl === "trashcan") {
                                    handleTransitionDeleteRequest(edgeId);
                                }
                            } }
                            onContextMenu={ (e) => handleRightClickTransition(e, edgeGroup.id) }
                        />
                    );
                })}

                {draftEdge && (() => {
                    if (draftEdge.from === draftEdge.to) {
                        const state = automaton.states.find((s) => s.id === draftEdge.from);
                        if (!state) return null;

                        const loop = buildSelfLoop(state.x, state.y);
                        if (!loop) return null;
                        return (
                            <Transition
                                x1={ loop.textX }
                                y1={ loop.textY }
                                x2={ loop.textX }
                                y2={ loop.textY }
                                loopD={ loop.d }
                                activeControl={ currentTab.activeControl }
                            />
                        );
                    }

                    const fakeEdge = { id: -1, from: draftEdge.from, to: draftEdge.to, symbol: "" } as TransitionModel;
                    const points = calculatePoints(fakeEdge, automaton.states);

                    if (!points) return null;
                    return (
                        <Transition
                            x1={ points.x1 }
                            y1={ points.y1 }
                            x2={ points.x2 }
                            y2={ points.y2 }
                            activeControl={ currentTab.activeControl }
                        />
                    );
                })()}

                {tempEdge && (
                    <Transition
                        x1={ tempEdge.from.x }
                        y1={ tempEdge.from.y }
                        x2={ tempEdge.to.x }
                        y2={ tempEdge.to.y }
                        activeControl={ currentTab.activeControl }
                    />
                )}
            </svg>

            {inlinePair && (((): React.ReactNode => {
                let inputX = 0;
                let inputY = 0;

                if (inlinePair.from === inlinePair.to) {
                    const state = automaton.states.find((s) => s.id === inlinePair.from);
                    if (!state) return null;

                    const loop = buildSelfLoop(state.x, state.y);
                    if (!loop) return null;

                    inputX = loop.textX;
                    inputY = loop.textY;
                } else {
                    const fakeEdge = { id: -1, from: inlinePair.from, to: inlinePair.to, symbol: "" } as TransitionModel;
                    const points = calculatePoints(fakeEdge, automaton.states);
                    if (!points) return null;

                    inputX = (points.x1 + points.x2) / 2;
                    inputY = (points.y1 + points.y2) / 2;
                }

                if (type === "PDA") {
                    return <PdaTransitionEditor
                        key={ `${inlinePair.from}-${inlinePair.to}-${draftEdge ? "new" : "edit"}` }
                        x={ inputX } y={ inputY } creating={ !!draftEdge }
                        entries={ draftEdge ? [] : TABLE_CONFIGS.PDA.toEditorEntries(modalTransitions as TransitionByType["PDA"][]) }
                        onClose={ () => { setDraftEdge(null); handleModalClose(); } }
                        onSave={ async (entries) => {
                            if (draftEdge) return addTransition(inlinePair.from, inlinePair.to, serializePdaEntry(entries[0]));
                            const result = await applyTransitionsEdit(inlinePair.from, inlinePair.to, entries);
                            if (result.errors.length) throw new Error(result.errors.join("; "));
                            return true;
                        } }
                    />;
                }

                return (
                    <Textfield
                        key="draft-edge-input"
                        autoFocus
                        onEdge
                        placeholder={ inlinePlaceholder }
                        style={ {
                            position: "absolute",
                            left: inputX,
                            top: inputY,
                            transform: "translate(-50%, -50%)",
                        } }
                        onKeyDown={ (e) => {
                            if (e.key === "Enter") {
                                handleAddTransition(inlinePair.from, inlinePair.to, (e.target as HTMLInputElement).value);
                            } else if (e.key === "Escape") {
                                setDraftEdge(null);
                            }
                        } }
                        onBlur={ (e) => {
                            const val = (e.target as HTMLInputElement).value;
                            if (val.trim()) {
                                handleAddTransition(inlinePair.from, inlinePair.to, val);
                            } else {
                                setDraftEdge(null);
                            }
                        } }
                    />
                );
            })())}

            {draftState && (
                <>
                    <div
                        className={ styles.draftState }
                        style={ {
                            left: draftState.x,
                            top: draftState.y,
                        } }
                        onClick={ (e) => e.stopPropagation() }
                    >
                        <div className={ stateStyles.stateNode }>
                            {getNextStateLabel(automaton.states)}
                        </div>
                    </div>
                    <Textfield
                        autoFocus
                        onEdge
                        aria-label="Выход состояния"
                        placeholder="0 a bb"
                        style={ {
                            position: "absolute",
                            left: `clamp(64px, ${draftState.x + NODE_RADIUS}px, 100% - 64px)`,
                            top: draftState.y,
                            transform: "translate(-50%, -50%)",
                        } }
                        onClick={ (e) => e.stopPropagation() }
                        onKeyDown={ (e) => {
                            if (e.nativeEvent.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
                            e.preventDefault();
                            if (e.key === "Escape") e.currentTarget.value = "";
                            e.currentTarget.blur();
                        } }
                        onBlur={ (e) => {
                            const value = e.currentTarget.value;
                            setDraftState(null);
                            if (value.length > 0) addState(draftState.x, draftState.y, value);
                        } }
                    />
                </>
            )}
            {editingOutputId !== null && (
                <Modal isOpen onClose={ () => setEditingOutputId(null) }>
                    <form className={ styles.outputForm } onSubmit={ (e) => {
                        e.preventDefault();
                        if (!output.length) return;
                        handleOutputChange(editingOutputId, output);
                        setEditingOutputId(null);
                    } }>
                        <label htmlFor="moore-state-output">Выход состояния</label>
                        <Textfield id="moore-state-output" autoFocus required value={ output }
                            onChange={ (e) => setOutput(e.target.value) } />
                        <Button type="submit" disabled={ !output.length }>
                            Сохранить
                        </Button>
                    </form>
                </Modal>
            )}
            <EditTransitionsModal
                isOpen={ openModal && type !== "PDA" }
                type={ type }
                pair={ targetTransitionsPair }
                transitions={ modalTransitions }
                onClose={ handleModalClose }
                onApply={ async (entries) => {
                    if (!targetTransitionsPair) {
                        return { transitions: [], errors: [] };
                    }

                    const result = await applyTransitionsEdit(
                        targetTransitionsPair.from,
                        targetTransitionsPair.to,
                        entries,
                    );

                    return {
                        transitions: result.transitions as TransitionByType[K][],
                        errors: result.errors,
                    };
                } }
            />
        </div>
    );
}
