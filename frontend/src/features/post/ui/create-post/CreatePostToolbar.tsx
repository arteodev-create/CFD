import * as Icons from "@phosphor-icons/react";
import { AddThreadIcon } from '@shared/ui';
import { LoadingSpinner } from '@shared/ui';

interface CreatePostToolbarProps {
    onImageClick: () => void;
    onGifClick: () => void;
    onPollClick: () => void;
    onEmojiClick: () => void;
    onLocationClick: () => void;
    onSelfDestructClick: () => void;
    isSelfDestruct: boolean;
    showAddThread: boolean;
    onAddThread: () => void;
    onSubmit: () => void;
    loading: boolean;
    canSubmit: boolean;
    submitLabel?: string;
}

const CreatePostToolbar: React.FC<CreatePostToolbarProps> = ({
    onImageClick,
    onGifClick,
    onPollClick,
    onEmojiClick,
    onLocationClick,
    onSelfDestructClick,
    isSelfDestruct,
    showAddThread,
    onAddThread,
    onSubmit,
    loading,
    canSubmit,
    submitLabel = 'Post'
}) => {
    return (
        <div className="mt-auto flex h-[72px] shrink-0 items-center justify-between border-t border-[#eff3f4] bg-white px-5">
            <div className="flex items-center gap-1 text-[#0f1419]">
                <button disabled={loading} onClick={onImageClick} className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-[#eff3f4] disabled:opacity-40">
                    <Icons.Image size={22} weight="bold" />
                </button>
                <button disabled={loading} onClick={onGifClick} className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-[#eff3f4] disabled:opacity-40">
                    <Icons.Gif size={26} weight="bold" />
                </button>
                <button disabled={loading} onClick={onPollClick} className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-[#eff3f4] disabled:opacity-40">
                    <Icons.ListBullets size={22} weight="bold" />
                </button>
                <button disabled={loading} onClick={onEmojiClick} className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-[#eff3f4] disabled:opacity-40">
                    <Icons.Smiley size={22} weight="bold" />
                </button>
                <button disabled={loading} onClick={onLocationClick} className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-[#eff3f4] disabled:opacity-40">
                    <Icons.MapPin size={22} weight="bold" />
                </button>
                <button disabled={loading} onClick={onSelfDestructClick} className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors disabled:opacity-40 ${isSelfDestruct ? 'bg-[#0f1419] text-white' : 'hover:bg-[#eff3f4]'}`}>
                    <Icons.Clock size={22} weight="bold" />
                </button>

                {showAddThread && (
                    <button disabled={loading} onClick={onAddThread} className="ml-3 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0f1419] transition-colors hover:bg-[#eff3f4] disabled:opacity-40">
                        <AddThreadIcon size={18} />
                    </button>
                )}
            </div>

            <button
                onClick={onSubmit}
                disabled={loading || !canSubmit}
                className={`px-8 h-[40px] rounded-full text-[15px] font-bold flex items-center justify-center min-w-[100px] transition-colors
                    ${loading || !canSubmit
                        ? 'bg-[#0f1419]/25 text-white cursor-not-allowed'
                        : 'bg-[#0f1419] text-white hover:bg-[#272c30]'
                    }`}
            >
                {loading ? <LoadingSpinner size="sm" /> : submitLabel}
            </button>
        </div>
    );
};

export default CreatePostToolbar;
