import { createClient } from "@supabase/supabase-js";
import { AutomatonModel } from "@/types/Automaton.ts";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const cloud = url && key ? createClient(url, key) : null;

export interface ProjectSummary {
    id: string;
    name: string;
    automaton_type: AutomatonModel["automatonType"];
    updated_at: string;
}

export interface Project extends ProjectSummary {
    model_data: AutomatonModel;
}

export type ProjectStorage = "local" | "cloud";

export const storageLabels = { local: "На компьютере", cloud: "В облаке" };

export class ProjectConflict extends Error {
    constructor() {
        super("Облачная копия отличается от открытой версии. Ваши правки остались в редакторе.");
    }
}

interface Library {
    list(): Promise<ProjectSummary[]>;
    get(id: string): Promise<Project>;
    find(id: string): Promise<ProjectSummary | null>;
    save(project: Project, expectedVersion?: string): Promise<void>;
    rename(id: string, name: string, expectedVersion: string): Promise<string | void>;
    remove(id: string): Promise<void>;
}

async function localRequest(id = "", method = "GET", body?: unknown) {
    const response = await fetch("http://127.0.0.1:1422/projects" + (id ? "/" + encodeURIComponent(id) : ""), {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: JSON.stringify(body),
    }).catch(() => { throw new Error("Локальная библиотека недоступна. Запустите сервис FLAX."); });
    if (method === "GET" && response.status === 404) return null;
    if (!response.ok) throw new Error(`Ошибка локальной библиотеки (${response.status})`);
    if (method === "GET") return response.json();
}

function table() {
    if (!cloud) throw new Error("Supabase не настроен");
    return cloud.from("projects");
}

export const libraries: Record<ProjectStorage, Library> = {
    local: {
        list: () => localRequest(),
        async get(id) {
            const project = await localRequest(id);
            if (!project) throw new Error("Локальная копия проекта удалена");
            return project;
        },
        find: (id) => localRequest(id),
        save: (project) => localRequest(project.id, "PUT", project),
        rename: (id, name) => localRequest(id, "PATCH", { name }),
        remove: (id) => localRequest(id, "DELETE"),
    },
    cloud: {
        async list() {
            const { data } = await table().select("id,name,automaton_type,updated_at").order("updated_at", { ascending: false }).throwOnError();
            return data as ProjectSummary[];
        },
        async get(id) {
            const { data } = await table().select("*").eq("id", id).single().throwOnError();
            return data as Project;
        },
        async find(id) {
            const { data } = await table().select("id,name,automaton_type,updated_at").eq("id", id).maybeSingle().throwOnError();
            return data as ProjectSummary | null;
        },
        async save(project, expectedVersion) {
            if (expectedVersion === undefined) {
                const { error } = await table().insert(project);
                if (error?.code === "23505") throw new ProjectConflict();
                if (error) throw error;
                return;
            }
            const { data } = await table().update(project).eq("id", project.id).eq("updated_at", expectedVersion)
                .select("id").maybeSingle().throwOnError();
            if (!data) throw new ProjectConflict();
        },
        async rename(id, name, expectedVersion) {
            const updated_at = nextProjectVersion(expectedVersion);
            const { data } = await table().update({ name, updated_at }).eq("id", id).eq("updated_at", expectedVersion)
                .select("id").maybeSingle().throwOnError();
            if (!data) throw new ProjectConflict();
            return updated_at;
        },
        async remove(id) {
            await table().delete().eq("id", id).throwOnError();
        },
    },
};

/** Генерирует новую метку облачной версии, отличную от предыдущей даже при совпадении времени. */
export function nextProjectVersion(previous?: string) {
    return new Date(Math.max(Date.now(), previous ? Date.parse(previous) + 1 : 0)).toISOString();
}
