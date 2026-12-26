import { useCurrentTab, useTabs } from "@/context/TabsContext.tsx";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import { AppTab } from "@/types/Tabs.ts";
import {
    AutomatonModel,
    TransitionEditorEntry,
    TransitionModel,
} from "@/types/Automaton.ts";
import { TABLE_CONFIGS, TableConfig } from "@/widgets/Model/canvasConfig.tsx";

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
    const { showSnackbar } = useSnackbar();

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
            return true;
        } catch (error) {
            showSnackbar("error", `Ошибка при добавлении перехода: ${getErrorMessage(error)}`);
            return false;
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
            showSnackbar("error", `Ошибка при удалении ребра: ${error instanceof Error ? error.message : String(error)}`);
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

        const config = TABLE_CONFIGS[currentTab.type] as TableConfig<TransitionModel>;

        const desiredByKey = new Map<string, TransitionEditorEntry>();
        desiredEntries.forEach((entry) => {
            const key = config.entryKey(entry);
            if (!desiredByKey.has(key)) {
                desiredByKey.set(key, entry);
            }
        });

        const currentByKey = new Map<string, TransitionModel>();
        actualPair.forEach((transition) => {
            currentByKey.set(config.transitionKey(transition), transition);
        });

        for (const [ key, entry ] of desiredByKey) {
            const existing = currentByKey.get(key);
            if (!existing) continue;

            const changes = config.getUpdateChanges(existing, entry);
            if (!changes) continue;

            try {
                const response = await service.updateTransition(
                    currentTab.id,
                    existing.id,
                    changes,
                );
                const updated = response[0] as TransitionModel | undefined;
                if (updated) {
                    actualPair = actualPair.map((t) => t.id === existing.id ? updated : t);
                    currentByKey.set(key, updated);
                }
            } catch (error) {
                errors.push(
                    `не удалось изменить «${config.getComparableValue([ entry ])}»: ${getErrorMessage(error)}`,
                );
            }
        }

        for (const [ key, entry ] of desiredByKey) {
            if (currentByKey.has(key)) continue;

            try {
                const response = await service.addTransition(
                    currentTab.id,
                    from,
                    to,
                    config.serializeEntryForAdd(entry),
                );
                actualPair.push(...response as TransitionModel[]);
                response.forEach((transition) => {
                    currentByKey.set(config.transitionKey(transition as TransitionModel), transition as TransitionModel);
                });
            } catch (error) {
                errors.push(
                    `не удалось добавить «${config.getComparableValue([ entry ])}»: ${getErrorMessage(error)}`,
                );
            }
        }

        const deleteIds = originalPair
            .filter((t) => !desiredByKey.has(config.transitionKey(t)))
            .map((t) => t.id);
        if (![ "TURING", "PDA" ].includes(currentTab.type) || errors.length === 0) {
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
