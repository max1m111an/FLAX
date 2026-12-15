import { useSyncExternalStore } from "react";
import { ROUTES } from "@/configs/RoutesConst.ts";
import { NavLink } from "react-router-dom";
import { tabPath } from "@/utils/tabFactory.ts";
import HomeIcon from "@/assets/svg/Home.svg?react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import Plus from "@/assets/svg/Plus.svg?react";
import Cancel from "@/assets/svg/Cancel.svg?react";
import Cloud from "@/assets/svg/Cloud.svg?react";
import Monitor from "@/assets/svg/Monitor.svg?react";
import { useTabs } from "@/context/TabsContext.tsx";
import { subscribeDirty, getDirtySnapshot } from "@/services/dirtyState.ts";
import clsx from "clsx";
import styles from "./TabsWidget.module.scss";
import { models } from "@/data/Models.ts";


export default function TabsWidget() {
    const { tabs, addTab, removeTab } = useTabs();
    const dirtyTabs = useSyncExternalStore(subscribeDirty, getDirtySnapshot, getDirtySnapshot);

    return (
        <div className={ styles.tabsWrapper }>
            <NavLink to={ ROUTES.MAIN } className={ ({ isActive }) => clsx(styles.tab, isActive && styles.active) }>
                <HomeIcon />
                Главная
            </NavLink>
            {tabs.map((tab) => (
                <NavLink key={ tab.id } to={ tabPath(tab) }
                    className={ ({ isActive }) => clsx(styles.tab, isActive && styles.active) }>
                    <tab.icon />
                    <span className={ clsx(styles.title, typeof tab.id === "number" && dirtyTabs.has(tab.id) && styles.isDirty) }>
                        {tab.title}
                    </span>
                    {"automaton" in tab && tab.projectStorage && (
                        <span className={ styles.storage } role="img"
                            aria-label={ tab.projectStorage === "cloud" ? "В облаке" : "На компьютере" }
                            title={ tab.projectStorage === "cloud" ? "В облаке" : "На компьютере" }>
                            {tab.projectStorage === "cloud" ? <Cloud aria-hidden /> : <Monitor aria-hidden />}
                        </span>
                    )}
                    <Cancel className={ styles.cancelIcon } onClick={ (event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        removeTab(tab);
                    } } />
                </NavLink>
            ))}

            <DropdownMenu.Root>
                <DropdownMenu.Trigger className={ styles.plusButton }>
                    <Plus />
                </DropdownMenu.Trigger>

                <DropdownMenu.Content className={ styles.dropdown }>
                    <DropdownMenu.Group>
                        {models.map((model) => {
                            return (
                                <DropdownMenu.Item key={ model.title } className={ styles.item }
                                    onClick={ () => addTab(model) }>
                                    <model.icon />
                                    {model.title}
                                </DropdownMenu.Item>
                            );
                        })}
                    </DropdownMenu.Group>
                </DropdownMenu.Content>
            </DropdownMenu.Root>
        </div>
    );
}
