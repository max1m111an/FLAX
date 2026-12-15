import { createContext, useContext, useRef, useState, ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ROUTES } from "@/configs/RoutesConst.ts";
import { save } from "@tauri-apps/plugin-dialog";
import { basename } from "@tauri-apps/api/path";
import { useRecentFiles } from "@/context/RecentFilesContext.tsx";
import { ConfirmCloseModal } from "@/components/ConfirmCloseModal/ConfirmCloseModal.tsx";
import { Model } from "@/types/Automaton.ts";
import { AppTab, NavigationTab, SettingsTab } from "@/types/Tabs.ts";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import Folder from "@/assets/svg/FolderOpen.svg?react";
import { buildTab, tabPath } from "@/utils/tabFactory.ts";
import { models } from "@/data/Models.ts";
import { jffService } from "@/services/jffService.ts";
import { isDirty, markDirty } from "@/services/dirtyState.ts";


import type { Project, ProjectStorage } from "@/services/projects.ts";
import { restoreProject } from "@/services/restoreProject.ts";

interface TabsContextProps {
    updateProjectTab: (id: number, changes: Partial<Pick<AppTab, "title" | "projectStorage" | "cloudVersion">>) => void;
    renameProjectTab: (projectId: string, storage: ProjectStorage, title: string, previous: string, version: string | void) => void;
    openProject: (id: string, storage: ProjectStorage, reload?: boolean) => Promise<void>;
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
    const [ pendingCloseTab, setPendingCloseTab ] = useState<AppTab | null>(null);
    const navigate = useNavigate();
    const location = useLocation();
    const { addFile, addProject } = useRecentFiles();

    const [ previousPath, setPreviousPath ] = useState("");
    if (previousPath !== location.pathname) {
        setPreviousPath(location.pathname);
        if (location.pathname === ROUTES.PROJECTS) {
            setTabs((prev) => prev.some((tab) => tab.type === "PROJECTS") ? prev : [
                ...prev, { id: "projects", type: "PROJECTS", title: "Мои проекты", icon: Folder, savedPath: null },
            ]);
        }
    }

    const addTab = async (model: Model): Promise<AppTab | void> => {
        try {
            const service = modelServiceRegistry.getService(model.type);

            const response = await service.createAutomaton("Без названия");

            const newTab = buildTab(response, model.icon, model.type);

            setTabs((prev) => [ ...prev, newTab ]);

            navigate(`/models/${newTab.id}`);

            return newTab;

        } catch (error) {
            console.error("Ошибка при создании автомата:", error);
        }
    };

    const openSettingsTab = (icon: SettingsTab["icon"]) => {
        const settingsTab: SettingsTab = { id: "settings", title: "Настройки", type: "SETTINGS", savedPath: null, icon };
        setTabs((prev) => prev.some((tab) => tab.type === "SETTINGS") ? prev : [ ...prev, settingsTab ]);
        navigate(ROUTES.SETTINGS);
    };

    const pendingOpens = useRef(new Map<string, Promise<AppTab>>());

    const openOnce = async (key: string, existing: NavigationTab | undefined, load: () => Promise<AppTab>) => {
        if (existing) {
            navigate(tabPath(existing));
            return;
        }
        let pending = pendingOpens.current.get(key);
        if (!pending) {
            pending = load().then((tab) => {
                setTabs((prev) => [ ...prev, tab ]);
                return tab;
            }).finally(() => pendingOpens.current.delete(key));
            pendingOpens.current.set(key, pending);
        }
        navigate(tabPath(await pending));
    };

    const openProject = async (id: string, storage: ProjectStorage, reload = false) => {
        const existing = tabs.find((tab): tab is AppTab => "automaton" in tab && tab.projectId === id);
        if (!reload && existing?.projectStorage === storage) {
            addProject({ id, name: existing.title, automaton_type: existing.type, updated_at: "" }, storage);
            navigate(tabPath(existing));
            return;
        }
        if (!reload && existing && isDirty(existing.id)) {
            throw new Error("Сохраните правки в открытой вкладке перед переключением на другую копию");
        }

        const key = `project:${id}`;
        if (pendingOpens.current.has(key)) return;
        const pending = (async () => {
            const { libraries } = await import("@/services/projects.ts");
            const project: Project = await libraries[storage].get(id);
            const model = models.find((entry) => entry.type === project.automaton_type);
            if (!model) throw new Error("Неизвестный тип автомата");
            const restored = await restoreProject(project);
            if (existing) {
                try {
                    if (!reload && isDirty(existing.id)) throw new Error("В открытой вкладке появились правки");
                    await modelServiceRegistry.getService(existing.type).deleteAutomaton(existing.id);
                    markDirty(existing.id, false);
                } catch (error) {
                    await modelServiceRegistry.getService(model.type).deleteAutomaton(restored.id);
                    throw error;
                }
            }
            const tab = { ...buildTab(restored, model.icon, model.type), projectId: id, title: project.name,
                projectStorage: storage, cloudVersion: storage === "cloud" ? project.updated_at : undefined };
            setTabs((prev) => prev.some((item) => item.id === existing?.id)
                ? prev.map((item) => item.id === existing?.id ? tab : item)
                : [ ...prev, tab ]);
            addProject(project, storage);
            return tab;
        })().finally(() => pendingOpens.current.delete(key));
        pendingOpens.current.set(key, pending);
        navigate(tabPath(await pending));
    };

    const loadTab = (path: string) => openOnce(`file:${path}`, tabs.find((tab) => tab.savedPath === path), async () => {
        const { data } = await jffService.loadJff({ path });
        const model = models.find((entry) => entry.type === data?.automatonType);
        if (!model) throw new Error("Неизвестный тип автомата");
        addFile(path, model.type);
        return buildTab(data, model.icon, model.type, true, path);
    });

    const updateProjectTab: TabsContextProps["updateProjectTab"] = (id, changes) => {
        setTabs((prev) => prev.map((tab) => tab.id === id ? { ...tab, ...changes } : tab));
    };

    const renameProjectTab: TabsContextProps["renameProjectTab"] = (projectId, storage, title, previous, version) => {
        setTabs((prev) => prev.map((tab) => {
            if (!("automaton" in tab) || tab.projectId !== projectId) return tab;
            return { ...tab, title: tab.projectStorage === storage ? title : tab.title,
                cloudVersion: version && tab.cloudVersion && Date.parse(tab.cloudVersion) === Date.parse(previous)
                    ? version : tab.cloudVersion };
        }));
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

            updateTab({
                ...currentTab,
                title: nameWithoutExt,
                isSaved: true,
                savedPath: filePath,
            });

            addFile(filePath, currentTab.type);
            markDirty(currentTab.id, false);

            return true;

        } catch (error) {
            console.error("Ошибка при сохранении файла:", error);
            return false;
        }
    };

    const closeTab = async (self_tab: NavigationTab): Promise<void> => {
        if (!("automaton" in self_tab)) {
            removeTabFromState(self_tab);
            return;
        }

        const service = modelServiceRegistry.getService(self_tab.type);

        await service.deleteAutomaton(self_tab.id);

        removeTabFromState(self_tab);
    };

    const removeTabFromState = (self_tab: NavigationTab) => {
        const newTabs = tabs.filter((tab) => tab.id !== self_tab.id);
        setTabs(newTabs);

        if (location.pathname === tabPath(self_tab)) {
            if (newTabs.length > 0) {
                const lastTab = newTabs[newTabs.length - 1];
                navigate(tabPath(lastTab));
            } else {
                navigate(ROUTES.MAIN);
            }
        }
    };

    const removeTab = (self_tab: NavigationTab): void => {
        if ("automaton" in self_tab && isDirty(self_tab.id)) {
            setPendingCloseTab(self_tab);
            return;
        }
        closeTab(self_tab);
    };

    const handleConfirmSave = async (): Promise<void> => {
        if (!pendingCloseTab) return;
        const saved = await saveTab(pendingCloseTab);
        if (saved) {
            await closeTab(pendingCloseTab);
        }
        setPendingCloseTab(null);
    };

    const handleConfirmDiscard = (): void => {
        if (!pendingCloseTab) return;
        closeTab(pendingCloseTab);
        setPendingCloseTab(null);
    };

    const handleCancelClose = (): void => {
        setPendingCloseTab(null);
    };

    return (
        <TabsContext.Provider value={ { tabs, addTab, removeTab, updateTab, loadTab, openProject, updateProjectTab, renameProjectTab, openSettingsTab, saveTab } }>
            {children}
            {pendingCloseTab && (
                <ConfirmCloseModal
                    title="Несохранённые изменения"
                    message="Файл не сохранён. Сохранить перед закрытием?"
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
