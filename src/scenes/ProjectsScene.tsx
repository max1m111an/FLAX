import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTabs } from "@/context/TabsContext.tsx";
import { cloud, libraries, ProjectSummary } from "@/services/projects.ts";
import { markDirty } from "@/services/dirtyState.ts";
import styles from "./ProjectsScene.module.scss";

export default function ProjectsScene() {
    const [ params ] = useSearchParams();
    const { tabs, openProject, updateTab } = useTabs();
    const source = tabs.find((tab) => tab.id.toString() === params.get("tab"));
    const editor = source && source.type !== "SETTINGS" ? source : undefined;
    const [ location, setLocation ] = useState<keyof typeof libraries>("local");
    const [ user, setUser ] = useState<string | null>(null);
    const [ email, setEmail ] = useState("");
    const [ password, setPassword ] = useState("");
    const [ name, setName ] = useState(editor?.title ?? "");
    const [ rows, setRows ] = useState<ProjectSummary[]>([]);
    const [ revision, refresh ] = useState(0);
    const [ busy, setBusy ] = useState(false);
    const [ message, setMessage ] = useState("");
    const [ editing, setEditing ] = useState("");
    const [ renamed, setRenamed ] = useState("");
    const [ deleting, setDeleting ] = useState("");
    const library = libraries[location];
    const available = location === "local" || Boolean(user);

    useEffect(() => {
        const listener = cloud?.auth.onAuthStateChange((_event, session) => setUser(session?.user.id ?? null));
        return () => listener?.data.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        let active = true;
        setRows([]);
        setDeleting("");
        setEditing("");
        if (available) library.list().then((items) => {
            if (active) setRows(items);
        }).catch((error) => { if (active) setMessage(error.message); });
        return () => { active = false; };
    }, [ available, library, revision, user ]);

    async function run(action: () => Promise<void>) {
        setBusy(true);
        setMessage("");
        try {
            await action();
        } catch (error) {
            setMessage(error && typeof error === "object" && "message" in error ? String(error.message) : "Операция не выполнена");
        } finally {
            setBusy(false);
        }
    }

    async function authenticate(register: boolean) {
        if (!cloud) throw new Error("Supabase не настроен");
        const credentials = { email, password };
        const { data, error } = register ? await cloud.auth.signUp(credentials) : await cloud.auth.signInWithPassword(credentials);
        if (error) throw error;
        setPassword("");
        if (!data.session) setMessage("Подтвердите адрес по ссылке из письма и войдите.");
    }

    return (
        <main className={ styles.library }>
            <h1>Мои проекты</h1>
            <nav aria-label="Хранилище">
                <button disabled={ busy } aria-pressed={ location === "local" } onClick={ () => { setLocation("local"); setMessage(""); } }>На компьютере</button>
                <button disabled={ busy } aria-pressed={ location === "cloud" } onClick={ () => { setLocation("cloud"); setMessage(""); } }>В облаке</button>
                {location === "cloud" && user && <button disabled={ busy } onClick={ () => run(async () => {
                    const result = await cloud!.auth.signOut({ scope: "local" });
                    if (result.error) throw result.error;
                }) }>Выйти</button>}
            </nav>
            {!available && <form onSubmit={ (e) => { e.preventDefault(); void run(() => authenticate(false)); } }>
                <input aria-label="Электронная почта" placeholder="Электронная почта" type="email" required value={ email } onChange={ (e) => setEmail(e.target.value) } />
                <input aria-label="Пароль" placeholder="Пароль" type="password" required value={ password } onChange={ (e) => setPassword(e.target.value) } />
                <button disabled={ busy }>Войти</button>
                <button disabled={ busy || !email || !password } type="button" onClick={ () => run(() => authenticate(true)) }>Зарегистрироваться</button>
            </form>}
            {available && editor && <form onSubmit={ (e) => {
                e.preventDefault();
                void run(async () => {
                    await library.save({ id: editor.projectId, name: name.trim(), automaton_type: editor.type,
                        model_data: editor.automaton, updated_at: new Date().toISOString() });
                    if (!editor.savedPath) {
                        updateTab({ ...editor, title: name.trim() });
                        markDirty(editor.id, false);
                    }
                    refresh((value) => value + 1);
                    setMessage("Проект сохранён");
                });
            } }>
                <input aria-label="Название проекта" value={ name } required onChange={ (e) => setName(e.target.value) } />
                <button disabled={ busy || !name.trim() }>Сохранить {location === "local" ? "на компьютере" : "в облако"}</button>
            </form>}
            <p role="status">{message}</p>
            {available && rows.map((row) => (
                <article key={ row.id }>
                    <strong>{row.name}</strong><span>{row.automaton_type}</span>
                    <time>{new Date(row.updated_at).toLocaleString("ru-RU")}</time>
                    <button disabled={ busy } onClick={ () => run(async () => openProject(await library.get(row.id))) }>Открыть</button>
                    {editing === row.id ? <form onSubmit={ (e) => {
                        e.preventDefault();
                        void run(async () => { await library.rename(row.id, renamed.trim()); refresh((value) => value + 1); });
                    } }>
                        <input aria-label="Новое название" required value={ renamed } onChange={ (e) => setRenamed(e.target.value) } />
                        <button disabled={ busy || !renamed.trim() }>Применить</button>
                        <button type="button" onClick={ () => setEditing("") }>Отмена</button>
                    </form> : <button disabled={ busy } onClick={ () => { setEditing(row.id); setRenamed(row.name); } }>Переименовать</button>}
                    {deleting === row.id ? <>
                        <button disabled={ busy } onClick={ () => run(async () => { await library.remove(row.id); refresh((value) => value + 1); }) }>
                            {location === "local" ? "Удалить с компьютера" : "Удалить из облака"}
                        </button>
                        <button onClick={ () => setDeleting("") }>Отмена</button>
                    </> : <button disabled={ busy } onClick={ () => setDeleting(row.id) }>Удалить</button>}
                </article>
            ))}
        </main>
    );
}
