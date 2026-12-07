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

interface Library {
    list(): Promise<ProjectSummary[]>;
    get(id: string): Promise<Project>;
    save(project: Project): Promise<void>;
    rename(id: string, name: string): Promise<void>;
    remove(id: string): Promise<void>;
}

async function localRequest(id = "", method = "GET", body?: unknown) {
    const response = await fetch("http://127.0.0.1:1422/projects" + (id ? "/" + encodeURIComponent(id) : ""), {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: JSON.stringify(body),
    }).catch(() => { throw new Error("Локальная библиотека недоступна. Запустите сервис FLAX."); });
    if (!response.ok) throw new Error(`Ошибка локальной библиотеки (${response.status})`);
    if (method === "GET") return response.json();
}

function table() {
    if (!cloud) throw new Error("Supabase не настроен");
    return cloud.from("projects");
}

export const libraries: Record<"local" | "cloud", Library> = {
    local: {
        list: () => localRequest(),
        get: (id) => localRequest(id),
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
        async save(project) {
            await table().upsert(project, { onConflict: "owner_id,id" }).throwOnError();
        },
        async rename(id, name) {
            await table().update({ name, updated_at: new Date().toISOString() }).eq("id", id).select("id").single().throwOnError();
        },
        async remove(id) {
            await table().delete().eq("id", id).throwOnError();
        },
    },
};
