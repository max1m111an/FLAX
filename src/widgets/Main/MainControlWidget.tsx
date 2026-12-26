import FolderOpen from "@/assets/svg/FolderOpen.svg?react";
import Settings from "@/assets/svg/Settings.svg?react";
import Documentation from "@/assets/svg/Documentation.svg?react";
import { useTabs } from "@/context/TabsContext.tsx";
import styles from "../../scenes/MainScene.module.scss";
import { NavLink } from "react-router-dom";
import { ROUTES } from "@/configs/RoutesConst.ts";
import { open } from "@tauri-apps/plugin-dialog";


export default function MainControlWidget() {
    const { loadTab, openSettingsTab } = useTabs();
    const isDebugEnabled = import.meta.env.VITE_ENABLE_DEBUG === "true";

    const selectFile = async () => {
        try {
            const filePath = await open({
                multiple: false,
                directory: false,
                title: "Выберите файл",
                filters: [
                    {
                        name: "Файлы .jff",
                        extensions: [ "jff" ],
                    },
                ],
            });
            if (!filePath) {
                return;
            }

            loadTab(filePath);
        } catch (error) {
            console.error("Ошибка при выборе файла:", error);
        }
    };
    return (
        <div className={ styles.controlWrapper }>
            <button className={ styles.openFileButton } onClick={ selectFile }>
                <FolderOpen />
                Открыть файл (.jff)
            </button>
            <a
                href="https://neerc.ifmo.ru/wiki/index.php?title=%D0%97%D0%B0%D0%B3%D0%BB%D0%B0%D0%B2%D0%BD%D0%B0%D1%8F_%D1%81%D1%82%D1%80%D0%B0%D0%BD%D0%B8%D1%86%D0%B0"
                className={ styles.controlButton }
                target="_blank"
                rel="noopener noreferrer"
            >
                <Documentation />
                Документация
            </a>
            <button className={ styles.controlButton } onClick={ () => openSettingsTab(Settings) }>
                <Settings />
                Настройки
            </button>
            {isDebugEnabled && (
                <NavLink className={ styles.controlButton } to={ ROUTES.DEBUG }>
                    Дебаг
                </NavLink>
            )}
        </div>
    );
}