import { useRef, useState } from "react";
import type { libraries } from "@/services/projects.ts";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import Upload from "@/assets/svg/Uploud.svg?react";
import Circle from "@/assets/svg/Circle.svg?react";
import ArrowUpRight from "@/assets/svg/ArrowUpRight.svg?react";
import Trashcan from "@/assets/svg/Trashcan.svg?react";
import Save from "@/assets/svg/Save.svg?react";
import PenLine from "@/assets/svg/PenLine.svg?react";
import Wrench from "@/assets/svg/Wrench.svg?react";
import Image from "@/assets/svg/Image.svg?react";
import Play from "@/assets/svg/Play.svg?react";
import Move from "@/assets/svg/Move.svg?react";
import clsx from "clsx";
import styles from "../../scenes/ModelScene.module.scss";
import { useCurrentTab, useTabs } from "@/context/TabsContext.tsx";
import { useRecentFiles } from "@/context/RecentFilesContext.tsx";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { isDirty, markDirty } from "@/services/dirtyState.ts";


export default function ModelControlWidget() {
    const { showSnackbar } = useSnackbar();
    const [ saving, setSaving ] = useState(false);
    const currentTab = useCurrentTab();
    const { updateTab, saveTab } = useTabs();
    const { addFile } = useRecentFiles();

    const latestTab = useRef(currentTab);
    latestTab.current = currentTab;

    async function saveProject(destination: keyof typeof libraries) {
        setSaving(true);
        try {
            const { cloud, libraries } = await import("@/services/projects.ts");
            if (destination === "cloud" && !(await cloud?.auth.getSession())?.data.session) {
                showSnackbar("warning", "Для сохранения войдите в аккаунт в разделе «Мои проекты → В облаке»");
                return;
            }
            await libraries[destination].save({ id: currentTab.projectId, name: currentTab.title,
                automaton_type: currentTab.type, model_data: currentTab.automaton, updated_at: new Date().toISOString() });
            if (!currentTab.savedPath && latestTab.current.automaton === currentTab.automaton) markDirty(currentTab.id, false);
            showSnackbar("success", destination === "local" ? "Проект сохранён на компьютере" : "Проект сохранён в облаке");
        } catch (error) {
            showSnackbar("error", error && typeof error === "object" && "message" in error ? String(error.message) : "Не удалось сохранить проект");
        } finally {
            setSaving(false);
        }
    }

    const handleSaveJFF = async () => {
        if (currentTab?.isSaved && !isDirty(currentTab.id)) {
            return;
        }
        const filePath = currentTab?.savedPath;
        if (filePath) {
            saveTab(currentTab);
            addFile(filePath, currentTab.type);
            return;
        }
        saveTab(currentTab);
    };
    const handleSaveAsJFF = async () => {
        saveTab(currentTab, true);
    };
    return (
        <div className={ styles.modelLeftControlWrapper }>
            <div className={ styles.modelTopGroup }>
                {/*<Cursor
                    className={ clsx(styles.modelControlIcon, currentTab?.activeControl == "cursor" && styles.active) }
                    onClick={ () => {
                        if (currentTab) {
                            updateTab({
                                ...currentTab,
                                activeControl: "cursor",
                            });
                        }
                    } } />*/}
                <Move
                    className={ clsx(styles.modelControlIcon, currentTab?.activeControl == "move" && styles.active) }
                    onClick={ () => {
                        if (currentTab) {
                            updateTab({
                                ...currentTab,
                                activeControl: "move",
                            });
                        }
                    } } />
                <Circle
                    className={ clsx(styles.modelControlIcon, currentTab?.activeControl == "node" && styles.active) }
                    onClick={ () => {
                        if (currentTab) {
                            updateTab({
                                ...currentTab,
                                activeControl: "node",
                            });
                        }
                    } } />
                <ArrowUpRight
                    className={ clsx(styles.modelControlIcon, currentTab?.activeControl == "edge" && styles.active) }
                    onClick={ () => {
                        if (currentTab) {
                            updateTab({
                                ...currentTab,
                                activeControl: "edge",
                            });
                        }
                    } } />
                <Trashcan
                    className={ clsx(styles.modelControlIcon, styles.trashcan, currentTab?.activeControl == "trashcan" && styles.active) }
                    onClick={ () => {
                        if (currentTab) {
                            updateTab({
                                ...currentTab,
                                activeControl: "trashcan",
                            });
                        }
                    } } />
                <div className={ styles.modelDivider } />
            </div>

            <div className={ styles.modelMiddleGroup }>
                <DropdownMenu.Root>
                    <DropdownMenu.Trigger className={ styles.modelControlIcon }
                        asChild>
                        <Save />
                    </DropdownMenu.Trigger>

                    <DropdownMenu.Content className={ styles.dropdown }>
                        <DropdownMenu.Group>
                            <DropdownMenu.Item className={ styles.item } disabled={ saving } onSelect={ () => saveProject("local") }>
                                <Save /> Сохранить на компьютере
                            </DropdownMenu.Item>
                            <DropdownMenu.Item className={ styles.item } disabled={ saving } onSelect={ () => saveProject("cloud") }>
                                <Upload /> Сохранить в облако
                            </DropdownMenu.Item>
                            <DropdownMenu.Item className={ styles.item } onClick={ handleSaveJFF }>
                                Сохранить файл .jff
                            </DropdownMenu.Item>
                            <DropdownMenu.Item className={ styles.item } onClick={ handleSaveAsJFF }>
                                Сохранить файл .jff как
                            </DropdownMenu.Item>
                        </DropdownMenu.Group>
                    </DropdownMenu.Content>
                </DropdownMenu.Root>
                <PenLine className={ styles.modelControlIcon } />
                <Wrench className={ styles.modelControlIcon } />
                <Image className={ styles.modelControlIcon } />
            </div>

            <div className={ styles.modelBottomGroup }>
                {/*<Settings
                    className={ clsx(styles.modelControlIcon, currentTab?.activePanel == "settings" && styles.active) }
                    onClick={ () => {
                        if (currentTab) {
                            if (currentTab.activePanel !== "settings") {
                                updateTab({
                                    ...currentTab,
                                    activePanel: "settings",
                                });
                            } else {
                                updateTab({
                                    ...currentTab,
                                    activePanel: null,
                                });
                            }
                        }
                    } } />*/}
                <Play
                    className={ clsx(styles.modelControlIcon, currentTab?.activePanel == "play" && styles.active) }
                    onClick={ () => {
                        if (currentTab) {
                            if (currentTab.activePanel !== "play") {
                                updateTab({
                                    ...currentTab,
                                    activePanel: "play",
                                });
                            } else {
                                updateTab({
                                    ...currentTab,
                                    activePanel: null,
                                });
                            }
                        }
                    } } />
            </div>
        </div>
    );
}