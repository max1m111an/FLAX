import type { ProjectStorage } from "@/services/projects.ts";
import { AutomatonModel } from "@/types/Automaton.ts";
import { ComponentType, SVGProps } from "react";
import { AutomatonType } from "@/types/Payloads.ts";
import { RunStep, Trace } from "@/types/Testing.ts";


export interface TraceHighlight {
    id: number;
    status?: "success" | "error";
}

export interface BaseTab {
    id: number;
    title: string;
    type: AutomatonType;
    isSaved: boolean;
    savedPath: string | null;
    icon: ComponentType<SVGProps<SVGSVGElement>>;
}

export interface FATab extends BaseTab{
    projectId: string;
    projectStorage?: ProjectStorage;
    cloudVersion?: string;
    automaton: AutomatonModel;
    activeControl: ActiveControl;
    activePanel: string | null;
    selectedState: TraceHighlight[] | null;
    selectedTransition: TraceHighlight[] | null;
    selectedNodeId: number | null;
    testMode: string;
    testInput: string;
    pendingTestLine: string | null;
    pendingTraces: Trace<RunStep>[] | null;
}


export type AppTab = FATab;

export interface SettingsTab {
    id: "settings";
    title: string;
    type: "SETTINGS";
    icon: BaseTab["icon"];
    savedPath: null;
}

export interface ProjectsTab extends Omit<SettingsTab, "type" | "id"> {
    id: "projects";
    type: "PROJECTS";
}

export type NavigationTab = AppTab | SettingsTab | ProjectsTab;
export type ActiveControl = "move" | "edge" | "node" | "trashcan";