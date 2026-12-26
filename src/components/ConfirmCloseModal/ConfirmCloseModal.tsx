import React from "react";
import styles from "./ConfirmCloseModal.module.scss";

interface ConfirmCloseModalProps {
    title: string;
    message: string;
    saveLabel?: string;
    discardLabel?: string;
    cancelLabel?: string;
    onSave: () => void;
    onDiscard: () => void;
    onCancel: () => void;
}

/**
 * Показывает модальное подтверждение закрытия вкладки с настраиваемыми подписями действий.
 * @param props Параметры модального окна: заголовок, сообщение, подписи кнопок и обработчики.
 * @returns JSX модального окна подтверждения.
 */
export const ConfirmCloseModal: React.FC<ConfirmCloseModalProps> = ({
    title,
    message,
    saveLabel = "Сохранить",
    discardLabel = "Не сохранять",
    cancelLabel = "Отмена",
    onSave,
    onDiscard,
    onCancel,
}) => {
    return (
        <div className={ styles.overlay } onClick={ onCancel }>
            <div
                className={ styles.modal }
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="confirm-close-title"
                onClick={ (e) => e.stopPropagation() }
            >
                <h2 id="confirm-close-title" className={ styles.title }>
                    {title}
                </h2>
                <p className={ styles.message }>{message}</p>
                <div className={ styles.actions }>
                    <button className={ styles.saveBtn } onClick={ onSave }>
                        {saveLabel}
                    </button>
                    <button className={ styles.discardBtn } onClick={ onDiscard }>
                        {discardLabel}
                    </button>
                    <button className={ styles.cancelBtn } onClick={ onCancel } autoFocus>
                        {cancelLabel}
                    </button>
                </div>
            </div>
        </div>
    );
};