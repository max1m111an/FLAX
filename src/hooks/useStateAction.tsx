import { useCurrentTab, useTabs } from "@/context/TabsContext.tsx";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import { AppTab } from "@/types/Tabs.ts";
import { StatePayload } from "@/types/Payloads.ts";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import { AutomatonModel } from "@/types/Automaton.ts";
import { getNextStateLabel } from "@/utils/generateLabels.ts";


export const useStateActions = () => {
    const currentTab = useCurrentTab();
    const { updateTab } = useTabs();
    const { showSnackbar } = useSnackbar();

    const service = modelServiceRegistry.getService(currentTab.type);
    if (!service) {
        showSnackbar("error",`API сервис для автомата типа ${currentTab.type} не найден`);
        return {
            handleFinalChange: async () => {},
            handleOutputChange: async () => {},
            handleNameChange: async () => {},
            handleXChange: async () => {},
            handleYChange: async () => {},
            handleInitialChange: async () => {},
            removeTransition: async () => {},
            addState: async () => {},
            removeState: async () => {},
            saveStatePosition: async () => {},
            moveStateLocal: async () => {},

        };
    }

    const selectedStateId = currentTab?.selectedNodeId ?? null;
    const moveStateLocal = (id: number, pos: { x: number; y: number }) => {
        updateTab({
            ...currentTab,
            automaton: {
                ...currentTab.automaton,
                states: currentTab.automaton.states.map((state) =>
                    state.id === id ? { ...state, x: pos.x, y: pos.y } : state,
                ),
            } as AutomatonModel,
        });
    };

    const addState = async (x: number, y: number, output?: string) => {
        const nextLabel = getNextStateLabel(currentTab.automaton.states);
        const payload: StatePayload = {
            type: currentTab.type,
            label: nextLabel,
            x,
            y,
            isInitial: false,
            ...(currentTab.type === "MOORE" ? { output } : { isFinal: false }),
        } as StatePayload;

        try {
            const response = await service.addState(currentTab.id, payload);

            const newTabData: AppTab = {
                ...currentTab,
                automaton: {
                    ...currentTab.automaton,
                    states: [ ...currentTab.automaton.states, response ],
                },
            };
            updateTab(newTabData);
        } catch (error) {
            showSnackbar("error", `Ошибка при добавлении вершины: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const removeState = async (id: number) => {
        try {
            await service.removeState(currentTab.id, id);
            const newTabData = {
                ...currentTab,
                selectedNodeId: currentTab.selectedNodeId === id ? null : currentTab.selectedNodeId,
                automaton: {
                    ...currentTab.automaton,
                    states: currentTab.automaton.states.filter((state) => state.id !== id),
                    transitions: currentTab.automaton.transitions.filter(
                        (t) => t.from !== id && t.to !== id,
                    ),
                } as AutomatonModel,
            };
            updateTab(newTabData);
        } catch (error) {
            showSnackbar("error", `Ошибка при удалении состояния: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const fetchUpdateState = async (automatonId: number, stateId: number, payload: StatePayload) => {
        if (!currentTab) return;
        try {
            const response = await service.updateState(automatonId, stateId, payload);
            const newTabData: AppTab = {
                ...currentTab,
                automaton: {
                    ...currentTab.automaton,
                    states: currentTab.automaton.states.map((s) =>
                        s.id === stateId ? response : s,
                    ),
                },
            };
            updateTab(newTabData);
        } catch (error) {
            showSnackbar("error", `Ошибка при обновлении состояния: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const saveStatePosition = async (id: number, x: number, y: number ) => {
        const payload = {
            type: currentTab.type,
            x,
            y,
        };

        try {
            const response = await service.updateState(
                currentTab.id,
                id,
                payload,
            );
            const newTabData: AppTab = {
                ...currentTab,
                automaton: {
                    ...currentTab.automaton,
                    states: currentTab.automaton.states.map((state) =>
                        state.id === id ? response : state,
                    ),
                },
            };
            updateTab(newTabData);
        } catch (error) {
            showSnackbar("error", `Ошибка при сохранении позиции вершины: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const handleNameChange = async (name: string, stateId: number | undefined) => {
        if (!currentTab) return;
        if (stateId === undefined || stateId === null) return;
        if (name.length === 0) {
            showSnackbar("error", "Длина должна быть больше 0");
            return;
        }
        const payload = {
            type: currentTab.type,
            label: name,
        } as StatePayload;

        await fetchUpdateState(currentTab.id, stateId, payload);
    };

    const handleInitialChange = async (isInitial: boolean, stateId: number | undefined) => {
        if (stateId === undefined || stateId === null) return;


        const oldInitialStateId: number | undefined = currentTab.automaton.states.find((state) => state.isInitial)?.id;

        const payload = {
            type: currentTab.type,
            isInitial: isInitial,
        };

        try {
            const response = await service.updateState(currentTab.id, stateId, payload);
            const newTabData: AppTab = {
                ...currentTab,
                automaton: {
                    ...currentTab.automaton,
                    states: currentTab.automaton.states.map((s) => {
                        if (s.id === stateId) {
                            return response;
                        }

                        if (isInitial) {
                            return { ...s, isInitial: false };
                        }

                        return s;
                    }),
                },
            };
            updateTab(newTabData);
            if (isInitial && oldInitialStateId !== undefined && oldInitialStateId !== stateId) {
                showSnackbar("warning", "Начальное состояние было переопределено");
            }
        } catch (error) {
            showSnackbar("error", `Ошибка при обновлении состояния: ${error instanceof Error ? error.message : String(error)}`);
        }

    };

    const handleOutputChange = (id: number, output: string) =>
        fetchUpdateState(currentTab.id, id, { type: "MOORE", output });

    const handleFinalChange = async (isFinal: boolean, stateId: number | undefined) => {
        if (!currentTab) return;
        if (stateId === undefined || stateId === null) return;

        const payload = {
            type: currentTab.type,
            isFinal,
        } as StatePayload;

        await fetchUpdateState(currentTab.id, stateId, payload);
    };

    const handleXChange = async (x: string) => {
        if (selectedStateId === null) return;

        const newValue = parseInt(x, 10);
        if (Number.isNaN(newValue)) {
            showSnackbar("error", "Координата X должна быть числом");
            return;
        }

        const payload = {
            type: currentTab.type,
            x: newValue,
        } as StatePayload;

        await fetchUpdateState(currentTab.id, selectedStateId, payload);
    };

    const handleYChange = async (y: string) => {
        if (selectedStateId === null) return;

        const newValue = parseInt(y, 10);
        if (Number.isNaN(newValue)) {
            showSnackbar("error", "Координата Y должна быть числом");
            return;
        }

        const payload = {
            type: currentTab.type,
            y: newValue,
        } as StatePayload;

        await fetchUpdateState(currentTab.id, selectedStateId, payload);
    };

    return { handleOutputChange, handleFinalChange, handleNameChange, handleXChange, handleYChange, handleInitialChange, addState, removeState, saveStatePosition, moveStateLocal };
};