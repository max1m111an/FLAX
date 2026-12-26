import { useRef, useState } from "react";
import { Textfield } from "@/components/ui/Textfield/Textfield.tsx";
import { Button } from "@/components/ui/Button/Button.tsx";
import { EPS } from "@/configs/CommonConst.ts";
import type { TransitionEditorEntry } from "@/types/Automaton.ts";
import { serializePdaEntry } from "@/utils/pdaRules.ts";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import styles from "./PdaTransitionEditor.module.scss";

interface Props {
    x: number;
    y: number;
    entries: TransitionEditorEntry[];
    creating: boolean;
    onSave: (entries: TransitionEditorEntry[]) => Promise<boolean>;
    onClose: () => void;
}

/** Редактирует read/pop/push над ребром; Enter сохраняет, Escape отменяет, Tab переключает поля. */
export function PdaTransitionEditor({ x, y, entries, creating, onSave, onClose }: Props) {
    const [ rows, setRows ] = useState(() => entries.length ? entries : [ { symbol: "", pop: EPS, push: EPS } ]);
    const [ saving, setSaving ] = useState(false);
    const busy = useRef(false);
    const { showSnackbar } = useSnackbar();

    /** Проверяет весь список до сохранения, оставляя поля доступными после ошибки. */
    const save = async () => {
        if (busy.current) return;
        try {
            const keys = rows.map(serializePdaEntry);
            if (new Set(keys).size !== keys.length) throw new Error("Полный дубликат правила");
            busy.current = true;
            setSaving(true);
            if (await onSave(rows)) onClose();
        } catch (error) {
            showSnackbar("error", error instanceof Error ? error.message : String(error));
        } finally {
            busy.current = false;
            setSaving(false);
        }
    };

    return (
        <form className={ styles.editor } style={ { left: `clamp(180px, ${x}px, 100% - 180px)`, top: Math.max(8, y - 28) } }
            aria-label={ creating ? "Создание перехода PDA" : "Редактирование переходов PDA" }
            onClick={ (e) => e.stopPropagation() }
            onPointerDown={ (e) => e.stopPropagation() }
            onSubmit={ (e) => { e.preventDefault(); void save(); } }
            onKeyDown={ (e) => {
                if (e.key === "Escape" && !saving) { e.preventDefault(); onClose(); }
            } }
        >
            <div className={ styles.rows }>
                { rows.map((row, index) => (
                    <div className={ styles.row } key={ index }>
                        { ([ [ "symbol", "read" ], [ "pop", "pop" ], [ "push", "push" ] ] as const).map(([ field, label ]) => (
                            <label key={ field }>{ label }
                                <Textfield autoFocus={ index === 0 && field === "symbol" }
                                    aria-label={ `${label}, правило ${index + 1}` }
                                    value={ row[field] ?? "" } disabled={ saving } required
                                    placeholder={ field === "symbol" ? "a" : EPS }
                                    onChange={ (e) => setRows((current) => current.map((item, i) => i === index ? { ...item, [field]: e.target.value } : item)) } />
                            </label>
                        )) }
                        { !creating && <button type="button" className={ styles.remove } disabled={ saving }
                            aria-label={ `Удалить правило ${index + 1}` }
                            onClick={ () => setRows(rows.filter((_, i) => i !== index)) }>×</button> }
                    </div>
                )) }
            </div>
            <span className={ styles.hint }>eps — { EPS }. Пробелы значимы.</span>
            <div className={ styles.actions }>
                { !creating && <Button type="button" variant="control" disabled={ saving }
                    onClick={ () => setRows([ ...rows, { symbol: "", pop: EPS, push: EPS } ]) }>+ Правило</Button> }
                <Button type="submit" disabled={ saving }>{ saving ? "Сохранение…" : "Сохранить" }</Button>
                <Button type="button" variant="control" disabled={ saving } onClick={ onClose }>Отмена</Button>
            </div>
        </form>
    );
}
