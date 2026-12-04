import { useCurrentTab, useTabs } from "@/context/TabsContext.tsx";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import { AppTab } from "@/types/Tabs.ts";
import {
    AutomatonModel,
    TransitionEditorEntry,
    TransitionMealyModel,
    TransitionModel,
} from "@/types/Automaton.ts";

/**
 * Извлекает текст ошибки из ответа бэкенда или исключения.
 * @param error Ошибка любого типа.
 * @returns Сообщение для пользователя.
 */
const getErrorMessage = (error: unknown): string => {
    if (typeof error === "string") return error;
    if (typeof error === "object" && error !== null && "message" in error) {
        return String((error as { message: unknown }).message);
    }

    return "неизвестная ошибка";
};

export const useTransitionAction = () => {
    const currentTab = useCurrentTab();
    const { updateTab } = useTabs();

    const service = modelServiceRegistry.getService(currentTab.type);

    const addTransition = async (startState: number, endState: number, symbolStr: string) => {
        try {
            const response = await service.addTransition(currentTab.id, startState, endState, symbolStr);
            const newTabData: AppTab = {
                ...currentTab,
                automaton: {
                    ...currentTab.automaton,
                    transitions: [ ...currentTab.automaton.transitions, ...response ],
                },
            };
            updateTab(newTabData);
        } catch (error) {
            console.error("Ошибка при добавлении перехода:", error);
        }
    };

    const removeTransitionsByIds = async (idsToDelete: number[]) => {
        if (idsToDelete.length === 0) return;

        try {
            await service.removeTransition(currentTab.id, idsToDelete);
            const newTabData = {
                ...currentTab,
                automaton: {
                    ...currentTab.automaton,
                    transitions: currentTab.automaton.transitions.filter(
                        (t) => !idsToDelete.includes(t.id),
                    ),
                } as AutomatonModel,
            };

            updateTab(newTabData);
        } catch (error) {
            console.error("Ошибка при удалении ребра:", error);
        }
    };

    const removeTransition = async (id: number) => {
        const target = currentTab.automaton.transitions.find((t) => t.id === id);
        if (!target) return;

        const groupIds = currentTab.automaton.transitions
            .filter((t) => t.from === target.from && t.to === target.to)
            .map((t) => t.id);

        await removeTransitionsByIds(groupIds);
    };

    /**
     * Применяет отредактированный список переходов для пары состояний.
     * FA сравнивается по символу, Мили — по входу; при изменении выхода
     * используется команда обновления. Успешно применённые изменения
     * сохраняются, ошибки возвращаются для показа в snackbar.
     * @param from Идентификатор начального состояния.
     * @param to Идентификатор конечного состояния.
     * @param desiredEntries Разобранные переходы из редактора.
     * @returns Фактические переходы пары и список ошибок.
     */
    const applyTransitionsEdit = async (
        from: number,
        to: number,
        desiredEntries: TransitionEditorEntry[],
    ): Promise<{ transitions: TransitionModel[]; errors: string[] }> => {
        const allTransitions = currentTab.automaton.transitions as TransitionModel[];
        const originalPair = allTransitions.filter((t) => t.from === from && t.to === to);
        const errors: string[] = [];
        let actualPair = [ ...originalPair ];

        const deleteByIds = async (ids: number[]) => {
            if (ids.length === 0) return;

            try {
                await service.removeTransition(currentTab.id, ids);
                actualPair = actualPair.filter((t) => !ids.includes(t.id));
            } catch (error) {
                errors.push(`не удалось удалить переходы: ${getErrorMessage(error)}`);
            }
        };

        if (currentTab.type === "MEALY") {
            const desiredByInput = new Map<string, TransitionEditorEntry>();
            desiredEntries.forEach((entry) => {
                if (!desiredByInput.has(entry.symbol)) {
                    desiredByInput.set(entry.symbol, entry);
                }
            });

            const currentByInput = new Map<string, TransitionMealyModel>();
            actualPair.forEach((transition) => {
                const mealyTransition = transition as TransitionMealyModel;
                currentByInput.set(mealyTransition.symbol, mealyTransition);
            });

            for (const [ input, entry ] of desiredByInput) {
                const existing = currentByInput.get(input);
                if (!existing || existing.output === entry.output) continue;

                try {
                    const response = await service.updateTransition(
                        currentTab.id,
                        existing.id,
                        { output: entry.output },
                    );
                    const updated = response[0] as TransitionMealyModel | undefined;
                    if (updated) {
                        actualPair = actualPair.map((t) => t.id === existing.id ? updated : t);
                        currentByInput.set(input, updated);
                    }
                } catch (error) {
                    errors.push(
                        `не удалось изменить «${input} ${entry.output}»: ${getErrorMessage(error)}`,
                    );
                }
            }

            for (const [ input, entry ] of desiredByInput) {
                if (currentByInput.has(input)) continue;

                try {
                    const response = await service.addTransition(
                        currentTab.id,
                        from,
                        to,
                        `${entry.symbol},${entry.output ?? ""}`,
                    );
                    actualPair.push(...response as TransitionModel[]);
                    response.forEach((transition) => {
                        const mealyTransition = transition as TransitionMealyModel;
                        currentByInput.set(mealyTransition.symbol, mealyTransition);
                    });
                } catch (error) {
                    errors.push(
                        `не удалось добавить «${input} ${entry.output}»: ${getErrorMessage(error)}`,
                    );
                }
            }

            const deleteIds = originalPair
                .filter((t) => !desiredByInput.has((t as TransitionMealyModel).symbol))
                .map((t) => t.id);
            await deleteByIds(deleteIds);
        } else {
            const desiredSymbols = new Set(desiredEntries.map((entry) => entry.symbol));
            const currentSymbols = new Set(actualPair.map((t) => t.symbol));

            for (const symbol of desiredSymbols) {
                if (currentSymbols.has(symbol)) continue;

                try {
                    const response = await service.addTransition(
                        currentTab.id,
                        from,
                        to,
                        symbol,
                    );
                    actualPair.push(...response as TransitionModel[]);
                } catch (error) {
                    errors.push(
                        `не удалось добавить «${symbol}»: ${getErrorMessage(error)}`,
                    );
                }
            }

            const deleteIds = originalPair
                .filter((t) => !desiredSymbols.has(t.symbol))
                .map((t) => t.id);
            await deleteByIds(deleteIds);
        }

        const otherTransitions = allTransitions.filter(
            (t) => !(t.from === from && t.to === to),
        );
        const newTabData: AppTab = {
            ...currentTab,
            automaton: {
                ...currentTab.automaton,
                transitions: [ ...otherTransitions, ...actualPair ],
            } as AutomatonModel,
        };
        updateTab(newTabData);

        return { transitions: actualPair, errors };
    };

    return { addTransition, removeTransition, removeTransitionsByIds, applyTransitionsEdit };
};
