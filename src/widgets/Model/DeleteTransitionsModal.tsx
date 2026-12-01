import { Modal } from "@/components/Modal/Modal.tsx";
import { TransitionModel } from "@/types/Automaton.ts";
import styles from "./DeleteTransitionsModal.module.scss";
import Cancel from "@/assets/svg/Cancel.svg?react";

interface DeleteTransitionsModalProps<T extends TransitionModel> {
    isOpen: boolean;
    transitions: T[];
    formatTransition: (transition: T) => string;
    onClose: () => void;
    onDeleteOne: (id: number) => void;
    onDeleteAll: (ids: number[]) => void;
}

export function DeleteTransitionsModal<T extends TransitionModel>({
    isOpen,
    transitions,
    formatTransition,
    onClose,
    onDeleteOne,
    onDeleteAll,
}: DeleteTransitionsModalProps<T>) {
    const handleDeleteOne = (id: number) => {
        onDeleteOne(id);
        if (transitions.length <= 1) {
            onClose();
        }
    };

    const handleDeleteAll = () => {
        onDeleteAll(transitions.map((t) => t.id));
        onClose();
    };

    return (
        <Modal isOpen={ isOpen } onClose={ onClose }>
            <h3 className={ styles.title }>Удаление переходов</h3>
            <div className={ styles.list }>
                {transitions.map((t) => (
                    <div key={ t.id } className={ styles.item }>
                        <div className={ styles.symbol }>{formatTransition(t)}</div>
                        <button
                            type="button"
                            className={ styles.deleteBtn }
                            onClick={ () => handleDeleteOne(t.id) }
                        >
                            <Cancel />
                        </button>
                    </div>
                ))}
            </div>
            <button
                type="button"
                className={ styles.deleteAllBtn }
                onClick={ handleDeleteAll }
            >
                Удалить все ({transitions.length})
            </button>
        </Modal>
    );
}