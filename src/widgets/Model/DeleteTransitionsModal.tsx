import { Modal } from "@/components/Modal/Modal.tsx";
import { TransitionModel } from "@/types/Automaton.ts";
import styles from "./DeleteTransitionsModal.module.scss";
import Cancel from "@/assets/svg/Cancel.svg?react";

interface DeleteTransitionsModalProps {
    isOpen: boolean;
    transitions: TransitionModel[];
    onClose: () => void;
    onDeleteOne: (id: number) => void;
    onDeleteAll: (ids: number[]) => void;
}

export function DeleteTransitionsModal({
    isOpen,
    transitions,
    onClose,
    onDeleteOne,
    onDeleteAll,
}: DeleteTransitionsModalProps) {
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
                {transitions.map((t) => {
                    const label = "output" in t ? `${t.symbol} / ${t.output}` : t.symbol;
                    return (
                        <div key={ t.id } className={ styles.item }>
                            <div className={ styles.symbol }>{label}</div>
                            <button
                                type="button"
                                className={ styles.deleteBtn }
                                onClick={ () => handleDeleteOne(t.id) }
                            >
                                <Cancel />
                            </button>
                        </div>
                    );
                })}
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