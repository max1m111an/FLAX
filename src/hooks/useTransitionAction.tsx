import { useCurrentTab, useTabs } from "@/context/TabsContext.tsx";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import { AppTab } from "@/types/Tabs.ts";
import {
    AutomatonModel,
    TransitionEditorEntry,
    TransitionModel,
} from "@/types/Automaton.ts";
import { AutomatonType } from "@/types/Payloads.ts";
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

/**
 * Приводит локальный список переходов в соответствие с ответом бэкенда.
 * Для Мили и Тьюринга новый переход с уже занятой парой `(from, symbol)`
 * заменяет существующий, поэтому его локальная копия удаляется; для остальных
 * типов новые переходы просто добавляются.
 * @param type Тип автомата.
 * @param existing Текущие переходы вкладки.
 * @param created Переходы, фактически созданные бэкендом.
 * @returns Обновлённый список переходов вкладки.
 */
const mergeCreatedTransitions = (
    type: AutomatonType,
    existing: TransitionModel[],
    created: TransitionModel[],
): TransitionModel[] => {
    if (type !== "MEALY" && type !== "TURING") {
        return [ ...existing, ...created ];
    }

    const createdByKey = new Map<string, TransitionModel>();
    created.forEach((transition) => {
        createdByKey.set(`${transition.from}:${transition.symbol}`, transition);
    });

    return [
        ...existing.filter((transition) => !createdByKey.has(`${transition.from}:${transition.symbol}`)),
        ...createdByKey.values(),
    ];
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
                    transitions: mergeCreatedTransitions(
                        currentTab.type,
                        currentTab.automaton.transitions as TransitionModel[],
                        response as TransitionModel[],
                    ),
                } as AutomatonModel,
            };
            updateTab(newTabData);
        } catch (error) {
            showSnackbar("error", `Ошибка при добавлении перехода: ${error instanceof Error ? error.message : String(error)}`);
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
     * FA сравнивается по символу, Мили и Тьюринг — по входу; при изменении
     * выхода или направления используется команда обновления. Заменённые
     * бэкендом переходы на других рёбрах удаляются из локального состояния.
     * Успешно применённые изменения сохраняются, ошибки возвращаются
     * для показа в snackbar.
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
            desiredByKey.set(config.entryKey(entry), entry);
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

        const replacedKeys = new Set<string>();

        for (const [ key, entry ] of desiredByKey) {
            if (currentByKey.has(key)) continue;

            try {
                const response = await service.addTransition(
                    currentTab.id,
                    from,
                    to,
                    config.serializeEntryForAdd(entry),
                ) as TransitionModel[];
                actualPair = mergeCreatedTransitions(currentTab.type, actualPair, response);
                response.forEach((transition) => {
                    currentByKey.set(config.transitionKey(transition), transition);
                    if (currentTab.type === "MEALY" || currentTab.type === "TURING") {
                        replacedKeys.add(`${transition.from}:${transition.symbol}`);
                    }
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
        if (currentTab.type !== "TURING" || errors.length === 0) {
            await deleteByIds(deleteIds);
        }

        const otherTransitions = allTransitions.filter(
            (t) => !(t.from === from && t.to === to)
                && !replacedKeys.has(`${t.from}:${t.symbol}`),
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
