import { AutomatonModel } from "@/types/Automaton";
import { ROUTES } from "@/configs/RoutesConst.ts";
import { AppTab, NavigationTab } from "@/types/Tabs";
import { ComponentType, SVGProps } from "react";
import { AutomatonType } from "@/types/Payloads.ts";

export function tabPath(tab: NavigationTab) {
    if (tab.type === "SETTINGS") return ROUTES.SETTINGS;
    if (tab.type === "PROJECTS") return ROUTES.PROJECTS;
    return `/models/${tab.id}`;
}

export const buildTab = (
    automaton: AutomatonModel,
    icon: ComponentType<SVGProps<SVGSVGElement>>,
    type: AutomatonType,
    isSaved: boolean = false,
    savedPath: string | null = null,
): AppTab => {
    return {
        id: automaton.id,
        projectId: crypto.randomUUID(),
        type,
        title: automaton.name,
        icon,
        automaton,

        activeControl: "move",
        activePanel: null,
        selectedState: null,
        selectedTransition: null,
        selectedNodeId: null,
        testMode: "solo",
        testInput: "",
        pendingTestLine: null,
        pendingTraces: null,

        isSaved,
        savedPath,
    };
};