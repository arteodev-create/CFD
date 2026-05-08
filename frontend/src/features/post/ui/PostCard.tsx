import { Link, useNavigate } from 'react-router-dom';
import { Post } from '@entities/post/model';
import { VerificationBadge } from '@entities/verification';
import MediaGallery from './MediaGallery';
import { format } from 'date-fns';
import { enUS } from 'date-fns/locale';
import PostMenu from './PostMenu';
import { Avatar } from '@shared/ui';
import { Icons } from '@shared/ui';
import { RelativeTime } from '@shared/ui';
import { Text } from '@shared/ui';
import { useAuth } from '@entities/session/model';
import { useModal } from '../../../contexts/ModalContext';
import { useEffect, useMemo, useState } from 'react';
import { cn, formatIdentityHandle, getPostRouteId } from '@shared/lib';
import { TooltipProvider } from '@shared/ui';
import PollDisplay from './PollDisplay';
import PostPreview from './PostPreview';
import { InteractionBar } from './InteractionBar';
import { UserHoverCard } from '@entities/user';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MODAL_IDS } from '../../../constants/modalIds';
import { hasCapability } from '@entities/session/model/accessControl';
import { postApi } from '../api';
import { queryKeys } from '@shared/lib';
import { civicApi } from '@features/civic/api';
import { socialToast } from '@shared/ui';

interface PostCardProps {
    post: Post;
    isThreadParent?: boolean;
    isThreadChild?: boolean;
    isThreadEnd?: boolean;
    hideThreadLine?: boolean;
    isActiveDetail?: boolean;
    onDelete?: (commentId: string) => void;
    onReply?: () => void;
    onQuote?: () => void;
    isPinned?: boolean;
    canPin?: boolean;
    onPin?: () => Promise<any>;
    hideAuthor?: boolean;
    autoOpenMediaIndex?: number;
    onFeedbackHidden?: (postId: string) => void;
    onFeedbackUndo?: (postId: string) => void;
}

const PostCard: React.FC<PostCardProps> = ({
    post,
    isThreadParent,
    isThreadChild,
    isThreadEnd,
    hideThreadLine,
    isActiveDetail,
    onDelete,
    autoOpenMediaIndex,
    onFeedbackHidden,
    onFeedbackUndo
}) => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { openModal, openLightbox } = useModal();
    const queryClient = useQueryClient();
    const author = post.user;
    const [displayContent, setDisplayContent] = useState(post.content || '');
    const [editDraft, setEditDraft] = useState(post.content || '');
    const [isEditing, setIsEditing] = useState(false);
    const [isSavingEdit, setIsSavingEdit] = useState(false);
    const [showEditHistory, setShowEditHistory] = useState(false);
    const [editHistory, setEditHistory] = useState<Array<{ uuid: string; previousContent: string; nextContent: string; createdAt: string }>>([]);
    const [isLoadingEditHistory, setIsLoadingEditHistory] = useState(false);
    const [isHiddenByFeedback, setIsHiddenByFeedback] = useState(false);

    const { t } = useTranslation();
    const canDeleteAnyPost = hasCapability(user, 'post:delete:any');
    const canReportPost = Boolean(user) && user?.uuid !== author?.uuid;
    const canBlockUser = Boolean(user) && user?.uuid !== author?.uuid;
    const canMuteUser = Boolean(user) && user?.uuid !== author?.uuid;
    const isFeedDebugEnabled = useMemo(() => {
        if (!(user as any)?.isAdmin) return false;
        if (typeof window === 'undefined') return false;
        return window.location.search.includes('debugFeed=1') || localStorage.getItem('arteo_feed_debug') === '1';
    }, [user]);


    const getDateLocale = () => enUS;

    useEffect(() => {
        setDisplayContent(post.content || '');
        setEditDraft(post.content || '');
    }, [post.content]);

    const openEditPost = () => {
        setEditDraft(displayContent);
        setIsEditing(true);
    };

    const saveEditPost = async () => {
        const nextContent = editDraft.trim();
        if (!nextContent || nextContent === displayContent) {
            setIsEditing(false);
            return;
        }

        const previousContent = displayContent;
        setDisplayContent(nextContent);
        setIsSavingEdit(true);
        try {
            const response = await postApi.updatePost(post.uuid, { content: nextContent });
            const updatedPost = (response as any)?.data?.post;
            if (updatedPost?.content) setDisplayContent(updatedPost.content);
            queryClient.invalidateQueries({ queryKey: queryKeys.feed });
            queryClient.invalidateQueries({ queryKey: queryKeys.post(post.uuid) });
            queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
            socialToast.postUpdated();
            setIsEditing(false);
        } catch (error) {
            setDisplayContent(previousContent);
            socialToast.error(t('common.error') || 'Failed to update post');
        } finally {
            setIsSavingEdit(false);
        }
    };

    const openEditHistory = async (event: React.MouseEvent) => {
        event.stopPropagation();
        setShowEditHistory(true);
        setIsLoadingEditHistory(true);
        try {
            const response = await postApi.getEditHistory(post.uuid);
            setEditHistory((response as any)?.data?.history || []);
        } catch {
            setEditHistory([]);
        } finally {
            setIsLoadingEditHistory(false);
        }
    };

    const handleCardClick = () => {
        const selection = window.getSelection();
        if (selection && selection.toString().length > 0) return;
        const identifier = getPostRouteId(post.uuid, post.routeId, post.shortId);
        if (!isActiveDetail && identifier && author?.username) {
            navigate(`/${author.username}/status/${identifier}`);
        }
    };

    const hidePostFromSurface = () => {
        setIsHiddenByFeedback(true);
        onFeedbackHidden?.(post.uuid);
        queryClient.invalidateQueries({ queryKey: queryKeys.feed });
        queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
    };

    const restorePostToSurface = () => {
        setIsHiddenByFeedback(false);
        onFeedbackUndo?.(post.uuid);
        queryClient.invalidateQueries({ queryKey: queryKeys.feed });
        queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
    };

    const showFeedbackUndoToast = (message: 'hidden' | 'feedback') => {
        const undo = async () => {
            try {
                await civicApi.undoPostFeedback(post.uuid);
                restorePostToSurface();
            } catch {
                socialToast.error(t('common.error') || 'Unable to undo feedback');
            }
        };
        message === 'hidden' ? socialToast.hidden(undo) : socialToast.feedbackSaved(undo);
    };

    const handleHidePost = async () => {
        hidePostFromSurface();
        try {
            await civicApi.hidePost(post.uuid);
            showFeedbackUndoToast('hidden');
        } catch {
            restorePostToSurface();
            socialToast.error(t('common.error') || 'Unable to hide post');
        }
    };

    const handleNotInterested = async () => {
        hidePostFromSurface();
        try {
            await civicApi.notInterested(post.uuid);
            showFeedbackUndoToast('feedback');
        } catch {
            restorePostToSurface();
            socialToast.error(t('common.error') || 'Unable to save feedback');
        }
    };

    const handleMuteAuthor = async () => {
        if (!author?.uuid) return;
        hidePostFromSurface();
        try {
            await civicApi.muteUser(author.uuid);
            queryClient.invalidateQueries({ queryKey: queryKeys.feed });
            queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
            socialToast.muted();
        } catch (error) {
            restorePostToSurface();
            socialToast.error(t('common.error') || 'Failed to mute account');
        }
    };

    const openWhyThisPost = () => {
        openModal(MODAL_IDS.WHY_THIS_POST, {
            post,
            onHide: handleHidePost,
            onNotInterested: handleNotInterested,
            onMute: canMuteUser ? handleMuteAuthor : undefined
        });
    };

    useEffect(() => {
        if (autoOpenMediaIndex === undefined || autoOpenMediaIndex < 0) return;
        const mediaUrls = (post.media || []).map((m: any) => m.url);
        const allMediaUrls = post.gifUrl ? [...mediaUrls, post.gifUrl] : mediaUrls;
        if (allMediaUrls.length === 0) return;
        const identifier = getPostRouteId(post.uuid, post.routeId, post.shortId);
        if (author?.username && identifier) {
            navigate(`/${author.username}/status/${identifier}/photo/${autoOpenMediaIndex + 1}`, { replace: true });
            return;
        }
        openLightbox(allMediaUrls, autoOpenMediaIndex);
    }, [autoOpenMediaIndex, post, author?.username, navigate, openLightbox]);

    // Group reactions for display
    const groupedReactions = useMemo(() => {
        if (!post.reactions) return {};
        return post.reactions.reduce((acc, r) => {
            acc[r.emoji] = (acc[r.emoji] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);
    }, [post.reactions]);

    if (isHiddenByFeedback) return null;

    return (
        <TooltipProvider>
            <div
                onClick={handleCardClick}
                className={`flex flex-col cursor-pointer relative z-10 
                    bg-white border-b border-[#eff3f4] outline-none hover:bg-[#f7f9f9]
                    ${isActiveDetail ? 'py-6 px-6 md:px-8 hover:bg-white' : 'px-4 py-3'}`}
            >
                {post.repostUser && (
                    <div 
                        className={cn(
                            "flex items-center gap-3 mb-2",
                            isActiveDetail ? "px-0" : "ml-[56px]"
                        )}
                        onClick={(e) => {
                            e.stopPropagation();
                            if (post.repostUser?.username) navigate(`/${post.repostUser.username}`);
                        }}
                    >
                        <Icons.Repost size={14} weight="bold" className="text-[var(--text-muted)] group-hover:text-emerald-500 transition-colors" />
                        <span className="text-[13px] font-bold text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors tracking-tight">
                            {user?.username === post.repostUser.username ? t('post.you_reposted') : (post.repostUser.fullName || post.repostUser.username) + ' ' + t('post.reposted')}
                        </span>
                    </div>
                )}
                <div className={cn("flex gap-4", isActiveDetail && "flex-col gap-5")}>
                    {/* Left: Avatar Column (Horizontal in Feed, Top in Detail) */}
                    <div className={cn("flex flex-col items-center flex-shrink-0 self-stretch relative", isActiveDetail && "flex-row self-start w-full")}>
                        {isThreadChild && !isActiveDetail && !hideThreadLine && (
                            <div className="absolute top-[-30px] bottom-[calc(100%-0px)] w-px bg-black left-1/2 -translate-x-1/2 z-0" />
                        )}
                        <UserHoverCard username={author?.username || ''} user={author}>
                            <div className="relative z-20" onClick={(e) => { e.stopPropagation(); navigate(`/${author?.username}`); }}>
                                <Avatar 
                                    src={author?.avatar} 
                                    seed={author?.uuid}
                                    fallback={(author && (author.fullName || author.username)) || 'User'}
                                    size={isActiveDetail ? "lg" : "md"}
                                    className="rounded-full"
                                />
                            </div>
                        </UserHoverCard>
                        {((isThreadParent || isThreadChild) && !isThreadEnd) && !hideThreadLine && !isActiveDetail && (
                            <div className="absolute top-[40px] bottom-[-30px] w-px bg-black z-0 left-1/2 -translate-x-1/2" />
                        )}
                        {isActiveDetail && (
                            <div className="ml-4 flex flex-col justify-center min-w-0">
                                <div className="flex items-center gap-1.5">
                                    <UserHoverCard username={author?.username || ''} user={author}>
                                        <Text variant="h2" className="truncate cursor-pointer hover:underline" onClick={(e) => { e.stopPropagation(); navigate(`/${author?.username}`); }}>
                                            {author?.fullName || author?.username}
                                        </Text>
                                    </UserHoverCard>
                                    <VerificationBadge
                                        isVerified={author?.isVerified}
                                        verificationType={author?.verificationType}
                                        size={18}
                                    />
                                </div>
                                <Text variant="caption" color="muted" className="truncate font-bold">
                                    {formatIdentityHandle(author)}
                                    
                                </Text>
                            </div>
                        )}

                        {isActiveDetail && (
                            <div className="ml-auto" onClick={(e) => e.stopPropagation()}>
                                <PostMenu 
                                    postId={post.uuid} 
                                    isOwner={user?.uuid === author?.uuid} 
                                    canDelete={user?.uuid === author?.uuid || canDeleteAnyPost}
                                    canReport={canReportPost}
                                    canBlock={canBlockUser && user?.uuid !== author?.uuid}
                                    canMute={canMuteUser}
                                    canGiveFeedback={Boolean(user)}
                                    onHide={handleHidePost}
                                    onNotInterested={handleNotInterested}
                                    onWhyThisPost={openWhyThisPost}
                                    onDelete={async () => {
                                        openModal(MODAL_IDS.CONFIRM, {
                                            title: t('post.delete_confirm_title'),
                                            description: t('post.delete_confirm_desc'),
                                            confirmText: t('common.delete'),
                                            variant: 'danger',
                                            onConfirm: async () => {
                                                try {
                                                    await postApi.deletePost(post.uuid);
                                                    if (onDelete) onDelete(post.uuid);
                                                    else {
                                                        queryClient.invalidateQueries({ queryKey: queryKeys.feed });
                                                        queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
                                                        navigate('/');
                                                    }
                                                } catch (error) {
                                                    console.error('Failed to delete:', error);
                                                }
                                            }
                                        });
                                    }}
                                    onEdit={openEditPost}
                                    onReport={async () => {
                                        try {
                                            await civicApi.reportPost(post.uuid);
                                            hidePostFromSurface();
                                            queryClient.invalidateQueries({ queryKey: queryKeys.feed });
                                            queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
                                            socialToast.reported();
                                        } catch (error) {
                                            socialToast.error(t('common.error') || 'Failed to submit report');
                                        }
                                    }}
                                    onBlock={async () => {
                                        if (!author?.uuid) return;
                                        openModal(MODAL_IDS.CONFIRM, {
                                            title: t('common.block') || 'Block account?',
                                            description: t('post.block_confirm_desc') || 'You will no longer see content from this account in your main feed.',
                                            confirmText: t('common.block') || 'Block',
                                            cancelText: t('common.cancel') || 'Cancel',
                                            variant: 'danger',
                                            onConfirm: async () => {
                                                try {
                                                    await civicApi.blockUser(author.uuid);
                                                    hidePostFromSurface();
                                                    queryClient.invalidateQueries({ queryKey: queryKeys.feed });
                                                    queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
                                                    queryClient.invalidateQueries({ queryKey: queryKeys.suggestedUsers });
                                                    socialToast.blocked();
                                                } catch (error) {
                                                    socialToast.error(t('common.error') || 'Failed to block account');
                                                }
                                            }
                                        });
                                    }}
                                    onMute={handleMuteAuthor}
                                />
                            </div>
                        )}
                    </div>

                    <div className="flex-1 flex flex-col min-w-0 relative z-10 pt-0.5">
                        {!isActiveDetail && (
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <div className="flex flex-col min-w-0">
                                        <div className="flex items-center gap-1">
                                            <UserHoverCard username={author?.username || ''} user={author}>
                                                <Text variant={isActiveDetail ? 'h2' : 'h3'} className="truncate cursor-pointer" onClick={(e) => { e.stopPropagation(); navigate(`/${author?.username}`); }}>
                                                    {(author && (author.fullName || author.username)) || 'User'}
                                                </Text>
                                            </UserHoverCard>
                                            <VerificationBadge
                                                isVerified={author?.isVerified}
                                                verificationType={author?.verificationType}
                                                size={isActiveDetail ? 20 : 16}
                                                className="shrink-0 drop-shadow-sm mt-[-2px]"
                                            />

                                            {(post.threadTotal || 1) > 1 && (
                                                <div className={`ml-1.5 ${isActiveDetail ? 'px-2 py-1' : 'px-1.5 py-0.5'} bg-white border border-[#eff3f4] rounded-full flex items-center justify-center self-center shrink-0`}>
                                                    <span className={`text-[var(--text-muted)] ${isActiveDetail ? 'text-[11px]' : 'text-[10px]'} font-bold tracking-tight leading-none pt-[0.5px]`}>
                                                        {post.threadIndex}/{post.threadTotal}
                                                    </span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1 min-w-0">
                                            <UserHoverCard username={author?.username || ''} user={author}>
                                                <Text variant="caption" color="muted" className="truncate cursor-pointer font-bold" onClick={(e) => { e.stopPropagation(); navigate(`/${author?.username}`); }}>
                                                    {formatIdentityHandle(author)}
                                                </Text>
                                            </UserHoverCard>
                                            {!isActiveDetail && (
                                                <>
                                                    <Text variant="caption" color="muted" className="shrink-0 font-bold">·</Text>
                                                    <RelativeTime date={post.createdAt} className="shrink-0 font-bold text-[var(--text-muted)]" />
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div onClick={(e) => e.stopPropagation()}>
                                    <PostMenu
                                        postId={post.uuid}
                                        isOwner={user?.uuid === author?.uuid}
                                        canDelete={user?.uuid === author?.uuid || canDeleteAnyPost}
                                        canReport={canReportPost}
                                        canBlock={canBlockUser && user?.uuid !== author?.uuid}
                                        canMute={canMuteUser}
                                        canGiveFeedback={Boolean(user)}
                                        onHide={handleHidePost}
                                        onNotInterested={handleNotInterested}
                                        onWhyThisPost={openWhyThisPost}
                                        onDelete={async () => {
                                            openModal(MODAL_IDS.CONFIRM, {
                                                title: t('post.delete_confirm_title'),
                                                description: t('post.delete_confirm_desc'),
                                                confirmText: t('common.delete'),
                                                variant: 'danger',
                                                onConfirm: async () => {
                                                    try {
                                                        await postApi.deletePost(post.uuid);
                                                        if (onDelete) onDelete(post.uuid);
                                                        else {
                                                            queryClient.invalidateQueries({ queryKey: queryKeys.feed });
                                                            queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
                                                        }
                                                    } catch (error) {
                                                        console.error('Failed to delete:', error);
                                                    }
                                                }
                                            });
                                        }}
                                        onEdit={openEditPost}
                                        onReport={async () => {
                                            try {
                                                await civicApi.reportPost(post.uuid);
                                                hidePostFromSurface();
                                                queryClient.invalidateQueries({ queryKey: queryKeys.feed });
                                                queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
                                                socialToast.reported();
                                            } catch (error) {
                                                socialToast.error(t('common.error') || 'Failed to submit report');
                                            }
                                        }}
                                        onBlock={async () => {
                                            if (!author?.uuid) return;
                                            openModal(MODAL_IDS.CONFIRM, {
                                                title: t('common.block') || 'Block account?',
                                                description: t('post.block_confirm_desc') || 'You will no longer see content from this account in your main feed.',
                                                confirmText: t('common.block') || 'Block',
                                                cancelText: t('common.cancel') || 'Cancel',
                                                variant: 'danger',
                                                onConfirm: async () => {
                                                    try {
                                                        await civicApi.blockUser(author.uuid);
                                                        hidePostFromSurface();
                                                        queryClient.invalidateQueries({ queryKey: queryKeys.feed });
                                                        queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
                                                        queryClient.invalidateQueries({ queryKey: queryKeys.suggestedUsers });
                                                        socialToast.blocked();
                                                    } catch (error) {
                                                        socialToast.error(t('common.error') || 'Failed to block account');
                                                    }
                                                }
                                            });
                                        }}
                                        onMute={handleMuteAuthor}
                                    />
                                </div>
                            </div>
                        )}

                        <div className={cn(
                            "relative flex flex-col gap-2.5 transition-all",
                            post.isEphemeral 
                                ? "p-4 border border-dashed border-[#cfd9de] bg-[#f7f9f9] rounded-2xl" 
                                : "p-0",
                            isActiveDetail && "p-0 mt-4"
                        )}>
                            {/* The Message Bubble Tail - Only for ephemeral posts */}
                            {post.isEphemeral && (
                                <div className="absolute left-[-1px] top-[-1px] h-3 w-3 border-l border-t border-[#cfd9de] bg-[#f7f9f9]" />
                            )}

                            <div className="whitespace-pre-wrap break-words antialiased select-text">
                                <Text variant={isActiveDetail ? "h2" : "body"} className={cn("font-normal leading-relaxed", isActiveDetail ? "text-[22px]" : "text-[15px]")} color={isActiveDetail ? "primary" : "primary"}>
                                    {(((displayContent || '')).split(/(@[\w.]+(?:@[\w.-]+)?)/g) || []).map((part: any, i: any) => {
                                        if (part && part.startsWith('@')) {
                                            const username = part.slice(1).split('@')[0];
                                            return (
                                                <UserHoverCard key={i} username={username}>
                                                    <Link to={`/${username}`} onClick={(e) => e.stopPropagation()} className="font-bold text-[var(--text-primary)] hover:underline">
                                                        {part}
                                                    </Link>
                                                </UserHoverCard>
                                            );
                                        }
                                        return part;
                                    })}
                                </Text>

                                {/* REACTION DISPLAY */}
                                {Object.entries(groupedReactions).length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 mt-3">
                                        {Object.entries(groupedReactions).map(([emoji, count]) => (
                                            <div 
                                                key={emoji} 
                                                className={cn(
                                                    "flex items-center gap-1.5 px-2.5 py-1 border text-[13px] transition-colors",
                                                    post.myReaction === emoji 
                                                        ? "bg-[#0f1419] text-white border-[#0f1419]" 
                                                        : "bg-white text-[#0f1419] border-[#cfd9de]"
                                                )}
                                            >
                                                <span>{emoji}</span>
                                                {count > 1 && <span className="font-black text-[11px]">{count}</span>}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {(post.media?.length || 0) > 0 || post.gifUrl ? (
                                <div className="mt-1" onClick={(e) => e.stopPropagation()}>
                                    <MediaGallery
                                        mediaUrls={post.media?.map(m => m.url) || []}
                                        gifUrl={post.gifUrl}
                                        maxHeight={isActiveDetail ? "800px" : "500px"}
                                        onMediaClick={(index: number) => {
                                            const mediaUrls = post.media?.map((m: any) => m.url) || [];
                                            const allMediaUrls = post.gifUrl ? [...mediaUrls, post.gifUrl] : mediaUrls;
                                            openLightbox(allMediaUrls, index);
                                        }}
                                    />
                                </div>
                            ) : null}

                            {post.poll && (
                                <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                                    <PollDisplay
                                        poll={post.poll}
                                        onVote={async (optionId: string) => {
                                            try {
                                                const response = await postApi.votePoll(post.uuid, optionId);
                                                if (response.success) {
                                                    queryClient.invalidateQueries({ queryKey: queryKeys.feed });
                                                    queryClient.invalidateQueries({ queryKey: queryKeys.post(post.uuid) });
                                                    queryClient.invalidateQueries({ queryKey: queryKeys.userPosts });
                                                }
                                            } catch (err) {
                                                socialToast.error((err as any)?.response?.data?.message || 'Unable to record vote');
                                                throw err;
                                            }
                                        }}
                                    />
                                </div>
                            )}

                            {(post.type?.toLowerCase() === 'quote' || post.originalPost) && (
                                post.originalPost ? (
                                    <div className="mt-2">
                                        <PostPreview 
                                            post={post.originalPost} 
                                            type="quote" 
                                            onClick={() => {
                                                if (post.originalPost?.user?.username) {
                                                    navigate(`/${post.originalPost.user.username}/status/${getPostRouteId(post.originalPost.uuid, post.originalPost.routeId, post.originalPost.shortId)}`);
                                                }
                                            }} 
                                        />
                                    </div>
                                ) : post.type?.toLowerCase() === 'quote' && (
                                    <div className="mt-2 p-4 border border-[#cfd9de] border-dashed bg-[#f7f9f9] rounded-2xl text-[var(--text-muted)] text-[13px] font-bold">
                                        {t('post.original_content_unavailable')}
                                    </div>
                                )
                            )}
                        </div>

                        {isActiveDetail && post.createdAt && (
                            <div className="py-4 border-b border-[#eff3f4] mb-2 px-2">
                                <span className="text-[var(--text-muted)] text-[15px] font-bold">
                                    {format(new Date(post.createdAt), 'HH:mm · dd/MM/yyyy', { locale: getDateLocale() })}
                                </span>
                                {post.isEdited && (
                                    <button
                                        type="button"
                                        onClick={openEditHistory}
                                        className="ml-2 text-[15px] font-bold text-[var(--text-muted)] hover:underline"
                                    >
                                        Edited
                                    </button>
                                )}
                            </div>
                        )}

                        {!isActiveDetail && post.isEdited && (
                            <button
                                type="button"
                                onClick={openEditHistory}
                                className="mt-1 w-fit px-1 text-[12px] font-bold text-[#536471] hover:underline"
                            >
                                Edited
                            </button>
                        )}

                        <div className="px-1 mt-1">
                            <InteractionBar post={post} isActiveDetail={isActiveDetail} />
                        </div>
                        {isFeedDebugEnabled && <FeedDebugPanel post={post} />}
                    </div>
                </div>
            </div>
            {isEditing && (
                <div
                    className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/40 p-4"
                    onClick={(e) => {
                        e.stopPropagation();
                        if (!isSavingEdit) setIsEditing(false);
                    }}
                >
                    <div
                        className="w-full max-w-lg overflow-hidden rounded-[8px] bg-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-6 py-5">
                            <h3 className="text-[20px] font-black text-[var(--text-primary)]">Edit post</h3>
                            <p className="mt-1 text-[13px] font-bold text-[var(--text-muted)]">Changes update the feed immediately.</p>
                        </div>
                        <textarea
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            autoFocus
                            rows={7}
                            className="block w-full resize-none border-y border-[#eff3f4] px-6 py-4 text-[15px] outline-none focus:bg-[#f7f9f9]"
                        />
                        <div className="grid grid-cols-2 border-t border-[#eff3f4]">
                            <button
                                type="button"
                                disabled={isSavingEdit}
                                onClick={() => setIsEditing(false)}
                                className="h-14 border-r border-[#eff3f4] text-[15px] font-bold text-[var(--text-secondary)] hover:bg-[#f7f9f9] disabled:opacity-60"
                            >
                                {t('common.cancel') || 'Cancel'}
                            </button>
                            <button
                                type="button"
                                disabled={isSavingEdit || !editDraft.trim()}
                                onClick={saveEditPost}
                                className="h-14 text-[15px] font-black text-[#ff375f] hover:bg-[#fff1f4] disabled:opacity-60"
                            >
                                {isSavingEdit ? 'Saving...' : 'Save'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {showEditHistory && (
                <div
                    className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/40 p-4"
                    onClick={(e) => {
                        e.stopPropagation();
                        setShowEditHistory(false);
                    }}
                >
                    <div
                        className="w-full max-w-lg overflow-hidden rounded-[8px] bg-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="border-b border-[#eff3f4] px-6 py-5">
                            <h3 className="text-[20px] font-black text-[#0f1419]">Edit history</h3>
                            <p className="mt-1 text-[13px] font-bold text-[#536471]">Recent content changes for this post.</p>
                        </div>
                        <div className="max-h-[420px] overflow-y-auto">
                            {isLoadingEditHistory ? (
                                <div className="p-6 text-[14px] font-bold text-[#536471]">Loading...</div>
                            ) : editHistory.length === 0 ? (
                                <div className="p-6 text-[14px] font-bold text-[#536471]">No edit history found.</div>
                            ) : editHistory.map(item => (
                                <div key={item.uuid} className="border-b border-[#eff3f4] p-5 last:border-b-0">
                                    <div className="mb-3 text-[12px] font-bold text-[#536471]">
                                        {format(new Date(item.createdAt), 'HH:mm dd/MM/yyyy', { locale: getDateLocale() })}
                                    </div>
                                    <div className="rounded-[8px] bg-[#f7f9f9] p-3 text-[13px] leading-relaxed text-[#536471] line-through">
                                        {item.previousContent}
                                    </div>
                                    <div className="mt-2 rounded-[8px] bg-white p-3 text-[14px] leading-relaxed text-[#0f1419] ring-1 ring-[#eff3f4]">
                                        {item.nextContent}
                                    </div>
                                </div>
                            ))}
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowEditHistory(false)}
                            className="h-14 w-full border-t border-[#eff3f4] text-[15px] font-bold text-[#0f1419] hover:bg-[#f7f9f9]"
                        >
                            Close
                        </button>
                    </div>
                </div>
            )}
        </TooltipProvider>
    );
};

const FeedDebugPanel: React.FC<{ post: Post }> = ({ post }) => {
    const explanation = post._whiteBoxExplanation;
    const path = explanation && Array.isArray(explanation.path) ? explanation.path : [];
    if (!path.length && explanation?.totalScore === undefined) return null;

    const tracked = path.filter(item => {
        const kind = String(item.kind || '').toLowerCase();
        return item.scoreDelta !== undefined || ['author_penalty', 'topic_penalty', 'diversity_cap', 'random_boost'].includes(kind);
    });
    const visible = tracked.length ? tracked : path.slice(0, 5);

    const formatDelta = (value?: number) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) return '0.00';
        return `${value > 0 ? '+' : ''}${value.toFixed(2)}`;
    };

    return (
        <details className="mt-3 rounded-[8px] border border-dashed border-[#cfd9de] bg-[#f7f9f9] px-3 py-2 text-[12px]" onClick={(event) => event.stopPropagation()}>
            <summary className="cursor-pointer select-none font-black text-[#0f1419]">
                Feed debug
                {explanation?.totalScore !== undefined && (
                    <span className="ml-2 font-bold text-[#536471]">score {explanation.totalScore}</span>
                )}
            </summary>
            <div className="mt-2 grid gap-1.5">
                {visible.map((item, index) => (
                    <div key={`${item.step || item.kind || 'rule'}-${index}`} className="flex items-start justify-between gap-3 rounded-[6px] bg-white px-2 py-1.5">
                        <div className="min-w-0">
                            <div className="font-black text-[#0f1419]">{item.step || item.kind || 'Rule'}</div>
                            {item.reasoning && <div className="mt-0.5 leading-snug text-[#536471]">{item.reasoning}</div>}
                            {item.count !== undefined && <div className="mt-0.5 text-[11px] font-bold text-[#536471]">feedback count {item.count}</div>}
                        </div>
                        <span className={cn(
                            'shrink-0 font-black',
                            Number(item.scoreDelta || 0) < 0 ? 'text-[#f4212e]' : 'text-[#00ba7c]'
                        )}>
                            {formatDelta(item.scoreDelta)}
                        </span>
                    </div>
                ))}
            </div>
        </details>
    );
};

export default PostCard;
