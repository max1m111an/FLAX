import { ReactNode, useEffect } from "react";
import styles from "./Modal.module.scss";
import { createPortal } from "react-dom";

interface ModalProps {
    children: ReactNode;
    isOpen: boolean;
    onClose: () => void;
}

export const Modal = ({ children, isOpen, onClose }: ModalProps) => {
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                onClose();
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [ isOpen, onClose ]);

    if (!isOpen) return null;

    return createPortal(
        <div
            className={ styles.modal }
            onMouseDown={ (e) => {
                if (e.target === e.currentTarget) {
                    onClose();
                }
            } }
        >
            <div className={ styles.modal__content }>
                {children}
            </div>
        </div>,
        document.body,
    );
};