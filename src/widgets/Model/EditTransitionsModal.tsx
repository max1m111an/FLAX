import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/Modal/Modal.tsx";
import { TextArea } from "@/components/ui/Textfield/Textfield.tsx";
import { Button } from "@/components/ui/Button/Button.tsx";
import RotateCcw from "@/assets/svg/Rotate-ccw.svg?react";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import { AutomatonType } from "@/types/Payloads.ts";
import { TransitionEditorEntry, TransitionModel } from "@/types/Automaton.ts";
import { TABLE_CONFIGS, TableConfig } from "@/widgets/Model/canvasConfig.tsx";
import styles from "./EditTransitionsModal.module.scss";

interface EditTransitionsModalProps<T extends TransitionModel> {
    isOpen: boolean;
    type: AutomatonType;
    pair: { from: number; to: number } | null;
    transitions: T[];
    onClose: () => void;
    onApply: (
        entries: TransitionEditorEntry[],
    ) => Promise<{ transitions: T[]; errors: string[] }>;
}

/**
 * Строит каноническое представление набора переходов для сравнения.
 * @param entries Переходы из редактора.
 * @param type Тип автомата.
 * @returns Строка, не зависящая от порядка переходов.
 */
const getComparableValue = (
    entries: TransitionEditorEntry[],
    type: AutomatonType,
): string => {
    const lines = entries.map((entry) =>
        type === "MEALY" ? `${entry.symbol} ${entry.output ?? ""}` : entry.symbol,
    );

    return lines.sort().join("\n");
};

/**
 * Извлекает текст ошибки из исключения.
 * @param error Ошибка любого типа.
 * @returns Сообщение для пользователя.
 */
const getErrorMessage = (error: unknown): string => {
    if (error instanceof Error) return error.message;
    if (typeof error === "string") return error;
    if (typeof error === "object" && error !== null && "message" in error) {
        return String((error as { message: unknown }).message);
    }

    return "неизвестная ошибка";
};

/**
 * Модальное окно редактирования переходов между двумя состояниями.
 * Показывает переходы в многострочном поле, позволяет добавлять, изменять
 * и удалять их, а также откатывать изменения к состоянию на момент открытия.
 */
export function EditTransitionsModal<T extends TransitionModel>({
    isOpen,
    type,
    pair,
    transitions,
    onClose,
    onApply,
}: EditTransitionsModalProps<T>) {
    const { showSnackbar } = useSnackbar();
    const config = TABLE_CONFIGS[type] as TableConfig<TransitionModel>;

    const [ value, setValue ] = useState("");
    const [ isApplying, setIsApplying ] = useState(false);
    const snapshotRef = useRef<TransitionEditorEntry[]>([]);
    const snapshotKeyRef = useRef<string | null>(null);

    useEffect(() => {
        if (!isOpen || !pair) {
            snapshotKeyRef.current = null;
            return;
        }

        const key = `${type}-${pair.from}-${pair.to}`;
        if (snapshotKeyRef.current === key) return;

        snapshotKeyRef.current = key;
        snapshotRef.current = config.toEditorEntries(transitions);
        setValue(config.serializeTransitionsForEditor(transitions));
    }, [ isOpen, pair, type, transitions, config ]);

    /**
     * Отправляет разобранные переходы на применение и обновляет поле
     * фактическим результатом.
     * @param entries Переходы, которые нужно получить для пары.
     * @param successMessage Сообщение об успешном применении.
     */
    const applyEntries = async (
        entries: TransitionEditorEntry[],
        successMessage: string,
    ) => {
        setIsApplying(true);

        try {
            const result = await onApply(entries);
            setValue(config.serializeTransitionsForEditor(result.transitions));

            if (result.errors.length > 0) {
                showSnackbar(
                    "error",
                    `Не удалось изменить часть переходов: ${result.errors.join("; ")}`,
                );
            } else {
                showSnackbar("success", successMessage);
            }
        } catch (error) {
            showSnackbar(
                "error",
                `Не удалось изменить переходы: ${getErrorMessage(error)}`,
            );
        } finally {
            setIsApplying(false);
        }
    };

    /**
     * Разбирает текст поля и применяет переходы.
     */
    const handleApply = async () => {
        let entries: TransitionEditorEntry[];

        try {
            entries = config.parseTransitionsForEditor(value);
        } catch (error) {
            showSnackbar("error", getErrorMessage(error));
            return;
        }

        await applyEntries(entries, "Переходы успешно изменены");
    };

    /**
     * Возвращает переходы к состоянию на момент открытия окна.
     */
    const handleRevert = async () => {
        await applyEntries(snapshotRef.current, "Изменения отменены");
    };

    /**
     * Удаляет все переходы текущей пары состояний.
     */
    const handleDeleteAll = async () => {
        await applyEntries([], "Переходы удалены");
    };

    const currentComparable = getComparableValue(
        config.toEditorEntries(transitions),
        type,
    );
    const snapshotComparable = getComparableValue(snapshotRef.current, type);

    let parsedValue: TransitionEditorEntry[] | null = null;
    try {
        parsedValue = config.parseTransitionsForEditor(value);
    } catch {
        parsedValue = null;
    }

    const valueComparable = parsedValue
        ? getComparableValue(parsedValue, type)
        : null;
    const isEditDisabled = isApplying
        || (valueComparable !== null && valueComparable === currentComparable);
    const isRevertDisabled = isApplying
        || (
            valueComparable !== null
            && valueComparable === snapshotComparable
            && currentComparable === snapshotComparable
        );

    return (
        <Modal isOpen={ isOpen } onClose={ onClose }>
            <h3 className={ styles.title }>Изменение переходов</h3>

            <TextArea
                autoFocus
                rows={ 8 }
                className={ styles.editor }
                value={ value }
                disabled={ isApplying }
                placeholder={ type === "MEALY" ? "a b\nc d" : "a b c" }
                onChange={ (e) => setValue(e.target.value) }
            />

            <p className={ styles.hint }>
                {type === "MEALY"
                    ? "Каждая строка: вход пробел выход, без «/»."
                    : "Переходы через пробел или с новой строки. eps — «$»."}
            </p>

            <div className={ styles.actions }>
                <Button
                    type="button"
                    className={ styles.applyBtn }
                    onClick={ handleApply }
                    disabled={ isEditDisabled }
                >
                    Отредактировать
                </Button>
                <Button
                    type="button"
                    className={ styles.revertBtn }
                    variant="control"
                    onClick={ handleRevert }
                    disabled={ isRevertDisabled }
                    aria-label="Вернуть как было"
                    title="Вернуть как было"
                >
                    <RotateCcw />
                </Button>
            </div>

            <button
                type="button"
                className={ styles.deleteAllBtn }
                onClick={ handleDeleteAll }
                disabled={ isApplying || transitions.length === 0 }
            >
                Удалить все ({transitions.length})
            </button>
        </Modal>
    );
}
