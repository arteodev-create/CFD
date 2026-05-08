import React from 'react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Icons } from '@shared/ui';
import { useTranslation } from 'react-i18next';

interface PostMenuProps {
    postId: string | number;
    isOwner: boolean;
    canDelete?: boolean;
    canReport?: boolean;
    canBlock?: boolean;
    canMute?: boolean;
    canGiveFeedback?: boolean;
    onDelete?: () => void;
    onEdit?: () => void;
    onReport?: () => void | Promise<void>;
    onBlock?: () => void | Promise<void>;
    onMute?: () => void | Promise<void>;
    onHide?: () => void | Promise<void>;
    onNotInterested?: () => void | Promise<void>;
    onWhyThisPost?: () => void;
}

const PostMenu: React.FC<PostMenuProps> = ({
    isOwner,
    canDelete = isOwner,
    canReport = true,
    canBlock = false,
    canMute = false,
    canGiveFeedback = false,
    onDelete,
    onEdit,
    onReport,
    onBlock,
    onMute,
    onHide,
    onNotInterested,
    onWhyThisPost
}) => {
    const { t } = useTranslation();

    const handleAction = (action: () => void | Promise<void>) => {
        void action();
    };

    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                <button
                    onClick={(e) => e.stopPropagation()}
                    className="cursor-pointer p-2 hover:bg-[var(--bg-secondary)] rounded-[8px] transition-colors text-zinc-400 hover:text-[var(--text-primary)]"
                >
                    <Icons.Selection size={18} weight="bold" />
                </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent
                align="end"
                sideOffset={6}
                className="z-[1000] w-48 animate-platinum-in"
                onClick={(e) => e.stopPropagation()}
            >
                {onWhyThisPost && (
                    <DropdownMenuItem
                        onClick={(e) => { e.stopPropagation(); handleAction(onWhyThisPost); }}
                        className="px-4 text-[14px] text-[var(--text-secondary)]"
                    >
                        <Icons.Sparkles size={18} weight="bold" className="text-zinc-400" />
                        <span>Why this post?</span>
                    </DropdownMenuItem>
                )}
                {isOwner || canDelete ? (
                    <>
                        {isOwner && onEdit && (
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); handleAction(onEdit); }}
                                className="px-4 text-[14px] text-[var(--text-secondary)]"
                            >
                                <Icons.Edit size={18} weight="bold" className="text-zinc-400" />
                                <span>{t('post.edit')}</span>
                            </DropdownMenuItem>
                        )}
                        {canDelete && onDelete && (
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); handleAction(onDelete); }}
                                className="px-4 text-[14px] text-red-500 focus:bg-red-500/10 focus:text-red-500"
                            >
                                <Icons.Trash size={18} weight="bold" className="text-red-400" />
                                <span>{t('post.delete')}</span>
                            </DropdownMenuItem>
                        )}
                    </>
                ) : (
                    <>
                        {canGiveFeedback && onHide && (
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); handleAction(onHide); }}
                                className="px-4 text-[14px] text-[var(--text-secondary)]"
                            >
                                <Icons.Trash size={18} weight="bold" className="text-zinc-400" />
                                <span>Hide post</span>
                            </DropdownMenuItem>
                        )}
                        {canGiveFeedback && onNotInterested && (
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); handleAction(onNotInterested); }}
                                className="px-4 text-[14px] text-[var(--text-secondary)]"
                            >
                                <Icons.NotInterested size={18} weight="regular" className="text-zinc-400" />
                                <span>Not interested</span>
                            </DropdownMenuItem>
                        )}
                        {canReport && onReport && (
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); handleAction(onReport); }}
                                className="px-4 text-[14px] text-[var(--text-secondary)]"
                            >
                                <Icons.Flag size={18} weight="bold" className="text-zinc-400" />
                                <span>{t('post.report')}</span>
                            </DropdownMenuItem>
                        )}
                        {canMute && onMute && (
                            <DropdownMenuItem
                                onClick={(e) => { e.stopPropagation(); handleAction(onMute); }}
                                className="px-4 text-[14px] text-[var(--text-secondary)]"
                            >
                                <Icons.Mute size={18} weight="regular" className="text-zinc-400" />
                                <span>Mute</span>
                            </DropdownMenuItem>
                        )}
                        {canBlock && onBlock && (
                            <>
                                <DropdownMenuItem
                                    onClick={(e) => { e.stopPropagation(); handleAction(onBlock); }}
                                    className="px-4 text-[14px] text-red-500 focus:bg-red-500/10 focus:text-red-500"
                                >
                                    <Icons.Trash size={18} weight="bold" className="text-red-400" />
                                    <span>{t('common.block') || 'Block'}</span>
                                </DropdownMenuItem>
                            </>
                        )}
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

export default PostMenu;
