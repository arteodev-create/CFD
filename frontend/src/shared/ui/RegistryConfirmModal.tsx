import React from 'react';
import { useModal } from '../../contexts/ModalContext';
import { cn } from '@shared/lib';

interface ConfirmAction {
    label: string;
    onClick: (e?: React.MouseEvent) => void;
    variant?: 'danger' | 'primary' | 'cancel';
}

interface ConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    zIndex?: number;
    title: string;
    description?: string;
    confirmText?: string;
    cancelText?: string;
    onConfirm?: () => void;
    onCancel?: () => void;
    variant?: 'danger' | 'primary' | 'success';
    actions?: ConfirmAction[];
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
    isOpen,
    onClose,
    zIndex = 2000,
    title,
    description = '',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    onConfirm,
    onCancel,
    variant = 'primary',
    actions
}) => {
    const { closeModal } = useModal();

    if (!isOpen) return null;

    const handleConfirm = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        if (onConfirm) onConfirm();
        closeModal();
    };

    const handleCancel = (e?: React.MouseEvent) => {
        e?.stopPropagation();
        if (onCancel) onCancel();
        closeModal();
    };

    const modalActions: ConfirmAction[] = actions || [
        { label: confirmText, onClick: handleConfirm, variant: variant === 'danger' ? 'danger' : 'primary' },
        { label: cancelText, onClick: handleCancel, variant: 'cancel' }
    ];

    return (
        <div
            className="fixed inset-0 flex items-center justify-center px-1.5 pointer-events-auto"
            style={{ zIndex }}
        >
            <div
                onClick={onClose}
                className="absolute inset-0 bg-black/35"
            />

            <div className="relative w-full max-w-[360px] overflow-hidden rounded-[6px] border border-[#d1d9e0] bg-white shadow-2xl">
                <div className="flex flex-col items-start border-b border-[#eff3f4] px-6 py-6 text-left">
                    <h2 className="text-[18px] font-black leading-tight tracking-tight text-[#0f1419]">
                        {title}
                    </h2>
                    {description && (
                        <p className="mt-2 max-w-[300px] text-[14px] font-bold leading-relaxed text-[#536471]">
                            {description}
                        </p>
                    )}
                </div>

                <div className="flex flex-col">
                    {modalActions.map((action, idx) => (
                        <button
                            key={idx}
                            onClick={(e) => {
                                e.stopPropagation();
                                action.onClick(e);
                                onClose();
                            }}
                            className={cn(
                                "flex min-h-[54px] w-full items-center border-b border-[#eff3f4] px-5 text-left text-[15px] transition-colors hover:bg-[#f7f9f9] active:bg-[#eff3f4]",
                                action.variant === 'danger' ? 'text-rose-500 font-bold' :
                                action.variant === 'primary' ? 'text-[#0f1419] font-bold' :
                                'text-[#536471] font-bold'
                            )}
                        >
                            {action.label}
                        </button>
                    ))}
                    <button
                        onClick={handleCancel}
                        className="flex min-h-[54px] w-full items-center px-5 text-left text-[15px] font-bold text-[#536471] transition-colors hover:bg-[#f7f9f9] active:bg-[#eff3f4]"
                    >
                        {cancelText}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ConfirmModal;
