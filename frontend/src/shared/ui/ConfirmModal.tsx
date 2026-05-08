import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@shared/lib';

export interface ConfirmAction {
    label: string;
    onClick: () => void;
    variant?: 'primary' | 'danger' | 'cancel';
}

interface ConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    description?: string;
    actions: ConfirmAction[];
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ 
    isOpen, 
    onClose, 
    title, 
    description, 
    actions 
}) => {
    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center px-1.5">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-black/35"
                    />

                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 10 }}
                        className="relative w-full max-w-[360px] overflow-hidden rounded-[6px] border border-[#d1d9e0] bg-white shadow-2xl"
                    >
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
                            {actions.map((action, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => {
                                        action.onClick();
                                        onClose();
                                    }}
                                    className={cn(
                                        "flex min-h-[54px] w-full items-center border-b border-[#eff3f4] px-5 text-left text-[15px] transition-colors hover:bg-[#f7f9f9] active:bg-[#eff3f4]",
                                        action.variant === 'danger' ? 'font-bold text-[#ff375f]' :
                                        action.variant === 'primary' ? 'font-bold text-[#0f1419]' :
                                        'font-bold text-[#536471]'
                                    )}
                                >
                                    {action.label}
                                </button>
                            ))}

                            <button
                                onClick={onClose}
                                className="flex min-h-[54px] w-full items-center px-5 text-left text-[15px] font-bold text-[#536471] transition-colors hover:bg-[#f7f9f9] active:bg-[#eff3f4]"
                            >Cancel</button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default ConfirmModal;
