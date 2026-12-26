import { createContext, useContext, useState, ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ROUTES } from "@/configs/RoutesConst.ts";
import { save } from "@tauri-apps/plugin-dialog";
import { basename } from "@tauri-apps/api/path";
import { exists } from "@tauri-apps/plugin-fs";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import { useRecentFiles } from "@/context/RecentFilesContext.tsx";
import { ConfirmCloseModal } from "@/components/ConfirmCloseModal/ConfirmCloseModal.tsx";
import { Model } from "@/types/Automaton.ts";
import { AppTab, NavigationTab, SettingsTab } from "@/types/Tabs.ts";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import { buildTab } from "@/utils/tabFactory.ts";
import { models } from "@/data/Models.ts";
import { jffService } from "@/services/jffService.ts";
import { isDirty } from "@/services/dirtyState.ts";


interface TabsContextProps {
    tabs: NavigationTab[];
    addTab: (model: Model, type?: string) => Promise<AppTab | void>;
    openSettingsTab: (icon: SettingsTab["icon"]) => void;
    removeTab: (tab: NavigationTab) => void;
    updateTab: (updatedTab: AppTab) => void;
    loadTab: (path: string) => Promise<void>;
    saveTab: (currentTab: AppTab, isSaveAs?: boolean) => Promise<boolean>;
}

const TabsContext = createContext<TabsContextProps | undefined>(undefined);

export const TabsProvider = ({ children }: { children: ReactNode }) => {
    const [ tabs, setTabs ] = useState<NavigationTab[]>([]);
    const [ pendingCloseTab, setPendingCloseTab ] = useState<{ tab: AppTab; reason: "dirty" | "missing" } | null>(null);
    const navigate = useNavigate();
    const location = useLocation();
    const { showSnackbar } = useSnackbar();
    const { addFile, removeFile } = useRecentFiles();

    const isMissingFileError = (message: string): boolean => {
        return /не удалось прочитать файл|не удалось сохранить файл|no such file|not found|os error 2|os error 3|системе не удается найти|не удаётся найти|cannot find the file|cannot find the path/i.test(message);
    };

    const addTab = async (model: Model): Promise<AppTab | void> => {
        try {
            const service = modelServiceRegistry.getService(model.type);

            const response = await service.createAutomaton("Без названия");

            const newTab = buildTab(response, model.icon, model.type);

            setTabs((prev) => [ ...prev, newTab ]);

            navigate(`/models/${newTab.id}`);

            return newTab;

        } catch (error) {
            showSnackbar("error", `Ошибка при создании автомата: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const openSettingsTab = (icon: SettingsTab["icon"]) => {
        const settingsTab: SettingsTab = { id: "settings", title: "Настройки", type: "SETTINGS", savedPath: null, icon };
        setTabs((prev) => prev.some((tab) => tab.type === "SETTINGS") ? prev : [ ...prev, settingsTab ]);
        navigate(ROUTES.SETTINGS);
    };

    const loadTab = async (path: string) => {
        try {
            const { data, isAutomaton } = await jffService.loadJff({ path });
            if (!data) throw new Error("Бэкенд не вернул данные автомата");
            if (isAutomaton === false) {
                await modelServiceRegistry.getService(data.automatonType).deleteAutomaton(data.id);
                throw new Error("Файл не содержит автомат");
            }
            const model = models.find((item) => item.type === data.automatonType);
            if (!model) throw new Error("Неподдерживаемый тип автомата");

            const newTab = buildTab(data, model.icon, model.type, true, path);
            setTabs((prev) => [ ...prev, newTab ]);
            navigate(`/models/${newTab.id}`);
            addFile(path, model.type);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);

            if (isMissingFileError(message)) {
                removeFile(path);
                showSnackbar("error", "Файл был перемещен или удален");
                return;
            }

            showSnackbar("error", `Ошибка открытия файла: ${message}`);
        }
    };

    const updateTab = (updatedTab: AppTab) => {
        setTabs((prev) => prev.map((t) => t.id === updatedTab.id ? updatedTab : t));
    };

    const saveTab = async (currentTab: AppTab, isSaveAs: boolean = false): Promise<boolean> => {
        let filePath = currentTab.savedPath;
        try {
            if (isSaveAs || filePath === null) {
                filePath = await save({
                    defaultPath: `${currentTab?.title}.jff`,
                    filters: [ { name: "Единый формат .jff", extensions: [ "jff" ] } ],
                });
            }

            if (!filePath) return false;

            const fileName = await basename(filePath);
            const nameWithoutExt = fileName.replace(/\.jff$/i, "");
            await jffService.saveJff({
                automatonId: currentTab.id,
                path: filePath,
            });

            setTabs((prev) => prev.map((tab) => tab.id === currentTab.id
                ? { ...tab, title: nameWithoutExt, isSaved: true, savedPath: filePath }
                : tab));

            addFile(filePath, currentTab.type);

            return true;

        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (!isSaveAs && filePath && isMissingFileError(message)) {
                removeFile(filePath);
                showSnackbar("error", "Файл был перемещен или удален. Используйте \"Сохранить как...\".");
                return false;
            }
            showSnackbar("error", `Ошибка при сохранении файла: ${message}`);
            return false;
        }
    };

    const closeTab = async (self_tab: NavigationTab): Promise<void> => {
        if (self_tab.type === "SETTINGS") {
            removeTabFromState(self_tab);
            return;
        }

        const service = modelServiceRegistry.getService(self_tab.type);

        try {
            await service.deleteAutomaton(self_tab.id);
            removeTabFromState(self_tab);
        } catch (error) {
            showSnackbar("error", `Ошибка закрытия автомата: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const removeTabFromState = (self_tab: NavigationTab) => {
        const newTabs = tabs.filter((tab) => tab.id !== self_tab.id);
        setTabs(newTabs);

        const tabPath = self_tab.type === "SETTINGS" ? ROUTES.SETTINGS : `/models/${self_tab.id}`;
        if (location.pathname === tabPath) {
            if (newTabs.length > 0) {
                const lastTab = newTabs[newTabs.length - 1];
                const navigatePath = lastTab.type === "SETTINGS" ? ROUTES.SETTINGS : `/models/${lastTab.id}`;
                navigate(navigatePath);
            } else {
                navigate(ROUTES.MAIN);
            }
        }
    };

    const removeTab = async (self_tab: NavigationTab): Promise<void> => {
        if (self_tab.type === "SETTINGS") {
            await closeTab(self_tab);
            return;
        }

        if (self_tab.savedPath) {
            try {
                const fileExists = await exists(self_tab.savedPath);
                if (!fileExists) {
                    removeFile(self_tab.savedPath);
                    setPendingCloseTab({ tab: self_tab, reason: "missing" });
                    return;
                }
            } catch {
                // Если проверка существования недоступна, не блокируем закрытие.
            }
        }

        if (isDirty(self_tab.id)) {
            setPendingCloseTab({ tab: self_tab, reason: "dirty" });
            return;
        }

        await closeTab(self_tab);
    };

    const handleConfirmSave = async (): Promise<void> => {
        if (!pendingCloseTab) return;
        const saved = await saveTab(pendingCloseTab.tab, pendingCloseTab.reason === "missing");
        if (saved) {
            await closeTab(pendingCloseTab.tab);
        }
        setPendingCloseTab(null);
    };

    const handleConfirmDiscard = (): void => {
        if (!pendingCloseTab) return;
        closeTab(pendingCloseTab.tab);
        setPendingCloseTab(null);
    };

    const handleCancelClose = (): void => {
        setPendingCloseTab(null);
    };

    return (
        <TabsContext.Provider value={ { tabs, addTab, removeTab, updateTab, loadTab, openSettingsTab, saveTab } }>
            {children}
            {pendingCloseTab && (
                <ConfirmCloseModal
                    title={ pendingCloseTab.reason === "missing" ? "Файл недоступен" : "Несохранённые изменения" }
                    message={ pendingCloseTab.reason === "missing"
                        ? "Файл был перемещен или удален. Сохранить копию перед закрытием?"
                        : "Файл не сохранён. Сохранить перед закрытием?" }
                    saveLabel={ pendingCloseTab.reason === "missing" ? "Сохранить как..." : "Сохранить" }
                    discardLabel={ pendingCloseTab.reason === "missing" ? "Закрыть" : "Не сохранять" }
                    onSave={ handleConfirmSave }
                    onDiscard={ handleConfirmDiscard }
                    onCancel={ handleCancelClose }
                />
            )}
        </TabsContext.Provider>
    );
};
// eslint-disable-next-line react-refresh/only-export-components
export const useTabs = () => {
    const context = useContext(TabsContext);
    if (!context) throw new Error("useTabs must be used within TabsProvider");
    return context;
};

// eslint-disable-next-line react-refresh/only-export-components
export const CurrentTabContext = createContext<AppTab | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useCurrentTab = (): AppTab => {
    const tab = useContext(CurrentTabContext);
    if (!tab) throw new Error("useCurrentTab must be used within ModelScene");
    return tab;
};