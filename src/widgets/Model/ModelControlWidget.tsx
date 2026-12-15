import { useRef, useState } from "react";
import { Modal } from "@/components/Modal/Modal.tsx";
import { Button } from "@/components/ui/Button/Button.tsx";
import { Textfield } from "@/components/ui/Textfield/Textfield.tsx";
import type { ProjectStorage } from "@/services/projects.ts";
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
    const [ destination, setDestination ] = useState<ProjectStorage | null>(null);
    const [ conflict, setConflict ] = useState(false);
    const [ name, setName ] = useState("");
    const currentTab = useCurrentTab();
    const { updateTab, saveTab, updateProjectTab, openProject } = useTabs();
    const { addFile } = useRecentFiles();

    const latestTab = useRef(currentTab);
    latestTab.current = currentTab;

    async function saveProject(target: ProjectStorage, proposedName?: string, asCopy = false) {
        if (saving || proposedName?.trim() === "") return;
        setSaving(true);
        try {
            const { cloud, libraries, nextProjectVersion, ProjectConflict } = await import("@/services/projects.ts");
            if (target === "cloud" && !(await cloud?.auth.getSession())?.data.session) {
                showSnackbar("warning", "Для сохранения войдите в аккаунт в разделе «Мои проекты → В облаке»");
                return;
            }

            const library = libraries[target];
            const existing = asCopy ? null : await library.find(currentTab.projectId);
            const title = existing?.name ?? proposedName?.trim() ?? (currentTab.projectStorage ? currentTab.title : undefined);
            if (!title) {
                setName(currentTab.title);
                setDestination(target);
                return;
            }

            const expected = target === "cloud" && !asCopy ? currentTab.cloudVersion : undefined;
            const updatedAt = nextProjectVersion(expected);
            try {
                await library.save({
                    id: asCopy ? crypto.randomUUID() : currentTab.projectId,
                    name: asCopy ? `${currentTab.title} (копия)` : title,
                    automaton_type: currentTab.type,
                    model_data: currentTab.automaton,
                    updated_at: updatedAt,
                }, expected);
            } catch (error) {
                if (error instanceof ProjectConflict) {
                    setDestination(null);
                    setConflict(true);
                    showSnackbar("warning", error.message);
                    return;
                }
                throw error;
            }

            if (!asCopy) {
                const storage = currentTab.projectStorage ?? target;
                updateProjectTab(currentTab.id, {
                    projectStorage: storage,
                    title: storage === target ? title : currentTab.title,
                    ...(target === "cloud" ? { cloudVersion: updatedAt } : {}),
                });
                if (!currentTab.savedPath && latestTab.current.automaton === currentTab.automaton) markDirty(currentTab.id, false);
            }
            setDestination(null);
            setConflict(false);
            showSnackbar("success", asCopy ? "Правки сохранены отдельной копией в облаке"
                : target === "local" ? "Проект сохранён на компьютере" : "Проект сохранён в облаке");
        } catch (error) {
            showSnackbar("error", error && typeof error === "object" && "message" in error ? String(error.message) : "Не удалось сохранить проект");
        } finally {
            setSaving(false);
        }
    }

    async function openCloudVersion() {
        setSaving(true);
        try {
            await openProject(currentTab.projectId, "cloud", true);
            setConflict(false);
        } catch (error) {
            showSnackbar("error", error && typeof error === "object" && "message" in error ? String(error.message) : "Не удалось открыть облачную версию");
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
            <Modal isOpen={ destination !== null } onClose={ () => { if (!saving) setDestination(null); } }>
                <form role="dialog" aria-modal="true" aria-labelledby="save-project-title" className={ styles.saveProjectForm }
                    onSubmit={ (e) => { e.preventDefault(); if (destination) void saveProject(destination, name); } }>
                    <h2 id="save-project-title">{destination === "cloud" ? "Сохранить в облако" : "Сохранить на компьютере"}</h2>
                    <label>Название проекта<Textfield autoFocus required value={ name }
                        onFocus={ (e) => e.target.select() } onChange={ (e) => setName(e.target.value) } /></label>
                    <footer><Button type="button" variant="control" disabled={ saving } onClick={ () => setDestination(null) }>Отмена</Button>
                        <Button disabled={ saving || !name.trim() }>Сохранить</Button></footer>
                </form>
            </Modal>
            <Modal isOpen={ conflict } onClose={ () => { if (!saving) setConflict(false); } }>
                <section role="dialog" aria-modal="true" aria-labelledby="cloud-conflict-title" className={ styles.saveProjectForm }>
                    <h2 id="cloud-conflict-title">Облачная копия отличается</h2>
                    <p>Открытие облачной версии заменит текущий граф. Чтобы сохранить свои правки, сделайте отдельную копию.</p>
                    <Button disabled={ saving } onClick={ () => saveProject("cloud", currentTab.title, true) }>Сохранить отдельную копию</Button>
                    <Button variant="control" fullWidth disabled={ saving } onClick={ openCloudVersion }>Заменить граф облачной версией</Button>
                    <Button variant="control" fullWidth disabled={ saving } onClick={ () => setConflict(false) }>Вернуться к редактированию</Button>
                </section>
            </Modal>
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

                    <DropdownMenu.Content className={ styles.dropdown } onCloseAutoFocus={ (e) => { if (destination) e.preventDefault(); } }>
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