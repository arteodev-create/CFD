import React from 'react';
import { X } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';

interface CreatePostHeaderProps {
    onClose: () => void;
    loading: boolean;
    title?: string;
}

const CreatePostHeader: React.FC<CreatePostHeaderProps> = ({ onClose, loading, title }) => {
    const { t } = useTranslation();

    const getLabel = (key: string, fallback: string) => {
        const val = t(key);
        return val === key ? fallback : val;
    };

    return (
        <div className="relative flex h-[64px] shrink-0 items-center justify-between border-b border-[#eff3f4] bg-white px-5">
            <button
                onClick={onClose}
                disabled={loading}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#0f1419] transition-colors hover:bg-[#eff3f4] disabled:opacity-40"
                aria-label={getLabel('common.close', 'Close')}
            >
                <X size={20} weight="bold" />
            </button>

            <span className="absolute left-1/2 -translate-x-1/2 text-[18px] font-black tracking-tight text-[#0f1419]">
                {title || getLabel('post.create.title', 'New post')}
            </span>

            <div className="w-9" />
        </div>
    );
};

export default CreatePostHeader;
