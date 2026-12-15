import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { useTabs } from "@/context/TabsContext.tsx";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import { cloud, libraries, ProjectSummary } from "@/services/projects.ts";
import { Button } from "@/components/ui/Button/Button.tsx";
import { IconButton } from "@/components/ui/IconButton/IconButton.tsx";
import { Textfield } from "@/components/ui/Textfield/Textfield.tsx";
import Folder from "@/assets/svg/FolderOpen.svg?react";
import Cloud from "@/assets/svg/Cloud.svg?react";
import Edit from "@/assets/svg/PenLine.svg?react";
import Trash from "@/assets/svg/Trashcan.svg?react";
import Exit from "@/assets/svg/ArrowRightToLine.svg?react";
import Arrow from "@/assets/svg/ArrowRight.svg?react";
import Mealy from "@/assets/svg/Mealy.svg?react";
import FA from "@/assets/svg/CircleDot.svg?react";
import styles from "./ProjectsScene.module.scss";

function errorMessage(error: unknown) {
    if (error && typeof error === "object" && "message" in error) {
        if (error.message === "Invalid login credentials") return "Проверьте адрес почты и пароль";
        if (error.message === "Email not confirmed") return "Подтвердите почту по ссылке из письма";
        return String(error.message);
    }
    return "Не удалось выполнить операцию";
}

function AccountForm() {
    const { showSnackbar } = useSnackbar();
    const [ register, setRegister ] = useState(false);
    const [ email, setEmail ] = useState("");
    const [ password, setPassword ] = useState("");
    const [ confirmation, setConfirmation ] = useState("");
    const [ busy, setBusy ] = useState(false);

    async function submit() {
        if (register && password !== confirmation) {
            showSnackbar("warning", "Пароли не совпадают");
            return;
        }
        setBusy(true);
        try {
            if (!cloud) throw new Error("Supabase не настроен");
            const credentials = { email: email.trim(), password };
            const { data, error } = register ? await cloud.auth.signUp(credentials) : await cloud.auth.signInWithPassword(credentials);
            if (error) throw error;
            setPassword("");
            setConfirmation("");
            setRegister(false);
            showSnackbar("success", data.session ? (register ? "Аккаунт создан" : "Вы вошли в аккаунт") : "Проверьте почту и подтвердите регистрацию");
        } catch (error) {
            showSnackbar("error", errorMessage(error));
        } finally {
            setBusy(false);
        }
    }

    return <form className={ styles.account } onSubmit={ (e) => { e.preventDefault(); void submit(); } }>
        <span className={ styles.emblem }><Cloud /></span>
        <h2>{register ? "Создать аккаунт" : "Войти в FLAX"}</h2>
        <p>Открывайте свои автоматы на любом компьютере.</p>
        <label>Электронная почта<Textfield type="email" placeholder="name@example.com" autoComplete="email" required
            value={ email } onChange={ (e) => setEmail(e.target.value) } /></label>
        <label>Пароль<Textfield type="password" autoComplete={ register ? "new-password" : "current-password" }
            minLength={ register ? 6 : undefined } required value={ password } onChange={ (e) => setPassword(e.target.value) } /></label>
        {register && <label>Повторите пароль<Textfield type="password" autoComplete="new-password" required
            value={ confirmation } onChange={ (e) => setConfirmation(e.target.value) } /></label>}
        <Button disabled={ busy }>{busy ? "Подождите…" : register ? "Создать аккаунт" : "Войти"} <Arrow /></Button>
        <button className={ styles.link } disabled={ busy } type="button" onClick={ () => {
            setRegister(!register);
            setPassword("");
            setConfirmation("");
        } }>{register ? "Уже есть аккаунт? Войти" : "Создать новый аккаунт"}</button>
    </form>;
}

export default function ProjectsScene() {
    const { openProject, renameProjectTab } = useTabs();
    const { showSnackbar } = useSnackbar();
    const [ location, setLocation ] = useState<keyof typeof libraries>("local");
    const [ user, setUser ] = useState<User | null>(null);
    const [ rows, setRows ] = useState<ProjectSummary[]>([]);
    const [ revision, refresh ] = useState(0);
    const [ loading, setLoading ] = useState(true);
    const [ failed, setFailed ] = useState(false);
    const [ busy, setBusy ] = useState(false);
    const [ editing, setEditing ] = useState("");
    const [ renamed, setRenamed ] = useState("");
    const [ deleting, setDeleting ] = useState("");
    const library = libraries[location];
    const available = location === "local" || Boolean(user);
    const userId = user?.id;
    const Icon = location === "local" ? Folder : Cloud;

    useEffect(() => {
        const listener = cloud?.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
        return () => listener?.data.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        let active = true;
        setRows([]);
        setFailed(false);
        setLoading(available);
        setDeleting("");
        setEditing("");
        if (available) library.list().then((items) => {
            if (active) setRows(items);
        }).catch((error) => {
            if (active) {
                setFailed(true);
                showSnackbar("error", errorMessage(error));
            }
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [ available, library, revision, userId, showSnackbar ]);

    async function run(action: () => Promise<void>, success: string) {
        setBusy(true);
        try {
            await action();
            showSnackbar("success", success);
            refresh((value) => value + 1);
        } catch (error) {
            showSnackbar("error", errorMessage(error));
        } finally {
            setBusy(false);
        }
    }

    return <section className={ styles.library }>
        <div className={ styles.content }>
            <nav aria-label="Хранилище">
                <button disabled={ busy } aria-pressed={ location === "local" } onClick={ () => setLocation("local") }><Folder />На компьютере</button>
                <button disabled={ busy } aria-pressed={ location === "cloud" } onClick={ () => setLocation("cloud") }><Cloud />В облаке</button>
                {location === "cloud" && user && <div className={ styles.identity }><span>{user.email}</span>
                    <Button variant="control" disabled={ busy } onClick={ () => run(async () => {
                        const { error } = await cloud!.auth.signOut({ scope: "local" });
                        if (error) throw error;
                    }, "Вы вышли из аккаунта") }><Exit /> Выйти</Button>
                </div>}
            </nav>
            {!available ? <AccountForm /> : <div className={ styles.list }>
                {loading && <p role="status">Загрузка проектов…</p>}
                {failed && <Button variant="control" onClick={ () => refresh((v) => v + 1) }>Повторить загрузку</Button>}
                {!loading && !failed && !rows.length && <div className={ styles.empty }>
                    <span className={ styles.emblem }><Icon /></span><h2>Пока нет проектов</h2>
                    <p>В редакторе выберите «{location === "local" ? "Сохранить на компьютере" : "Сохранить в облако"}».</p>
                </div>}
                {rows.map((row) => <article key={ row.id }>
                    <span className={ styles.emblem }>{row.automaton_type === "FA" ? <FA /> : <Mealy />}</span>
                    <div className={ styles.details }>
                        {editing === row.id ? <Textfield autoFocus form={ `rename-${row.id}` } aria-label="Новое название"
                            required value={ renamed } onFocus={ (e) => e.target.select() }
                            onKeyDown={ (e) => { if (e.key === "Escape") setEditing(""); } }
                            onChange={ (e) => setRenamed(e.target.value) } /> : <strong>{row.name}</strong>}
                        <small>{row.automaton_type} · {new Date(row.updated_at).toLocaleString("ru-RU")}</small>
                    </div>
                    {editing === row.id ? <form id={ `rename-${row.id}` } className={ styles.actions } onSubmit={ (e) => {
                        e.preventDefault();
                        void run(async () => {
                            const version = await library.rename(row.id, renamed.trim(), row.updated_at);
                            renameProjectTab(row.id, location, renamed.trim(), row.updated_at, version);
                        }, "Проект переименован");
                    } }>
                        <Button disabled={ busy || !renamed.trim() }>Сохранить</Button>
                        <Button type="button" variant="control" onClick={ () => setEditing("") }>Отмена</Button>
                    </form> : deleting === row.id ? <div className={ styles.actions }>
                        <Button disabled={ busy } className={ styles.danger } onClick={ () => run(() => library.remove(row.id), "Проект удалён") }>
                            {location === "local" ? "Удалить с компьютера" : "Удалить из облака"}
                        </Button>
                        <Button variant="control" onClick={ () => setDeleting("") }>Отмена</Button>
                    </div> : <div className={ styles.actions }>
                        <Button variant="control" disabled={ busy } onClick={ () => run(() => openProject(row.id, location), "Проект открыт") }>Открыть <Arrow /></Button>
                        <IconButton title="Переименовать" aria-label="Переименовать" disabled={ busy } onClick={ () => { setEditing(row.id); setRenamed(row.name); } }><Edit /></IconButton>
                        <IconButton title="Удалить" aria-label="Удалить" disabled={ busy } onClick={ () => setDeleting(row.id) }><Trash /></IconButton>
                    </div>}
                </article>)}
            </div>}
        </div>
    </section>;
}
