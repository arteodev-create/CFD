import React, { useState, useEffect, useCallback } from 'react';
import { Post } from '@entities/post/model';
import { postApi } from '../api';
import { useAuth } from '@entities/session/model';
import ContentEditor, { ContentEditorData } from './ContentEditor';
import { Avatar, FeedSkeleton } from '@shared/ui';
import { socialToast } from '@shared/ui';
import PostCard from './PostCard';
import { Virtuoso } from 'react-virtuoso';
import { useTranslation } from 'react-i18next';
import { getPostErrorMessage } from '../lib/postErrorMessage';

import { useModal } from '../../../contexts/ModalContext';
import { MODAL_IDS } from '../../../constants/modalIds';
import { useAuthRequiredModal } from '@features/auth';

interface CommentSectionProps {
    postId: string;
    pinnedReplyId?: string | null;
    canPin?: boolean;
    onCommentAdded?: () => void;
    onPin?: (replyUuid: string) => Promise<void>;
}

interface ThreadNode {
    id: string;
    type: 'comment' | 'input';
    data?: Post;
    parentId?: string;
    isThreadParent: boolean;
    isThreadChild: boolean;
    isThreadEnd: boolean;
}

const CommentSection: React.FC<CommentSectionProps> = ({ postId, pinnedReplyId, canPin, onCommentAdded, onPin }) => {
    const { t } = useTranslation();
    const { user } = useAuth();
    const [comments, setComments] = useState<Post[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [replyingToId, setReplyingToId] = useState<string | null>(null);
    const { openModal } = useModal();
    const openAuthRequiredModal = useAuthRequiredModal();

    const fetchComments = useCallback(async (nextPage = 1, append = false) => {
        if (append) setIsLoadingMore(true);
        else setLoading(true);
        try {
            const { success, data } = await postApi.getComments(postId, { page: nextPage, limit: 20 });
            if (success && data) {
                const nextComments = Array.isArray(data.comments) ? data.comments : [];
                setComments(prev => append ? [...prev, ...nextComments] : nextComments);
                const pagination = data.pagination;
                const currentPage = Number(pagination?.page || nextPage);
                const totalPages = Math.ceil(Number(pagination?.total || 0) / Number(pagination?.limit || 20));
                setPage(currentPage);
                setHasMore(currentPage < totalPages);
            } else {
                if (!append) setComments([]);
                setHasMore(false);
            }
        } catch (error) {
            console.error('Failed to fetch comments:', error);
        } finally {
            setLoading(false);
            setIsLoadingMore(false);
        }
    }, [postId]);

    useEffect(() => {
        fetchComments(1, false);
    }, [fetchComments]);

    // Flatten all threads into a single array for Virtuoso
    const flattenedNodes = React.useMemo(() => {
        const roots: Post[] = [];
        const byParentId: Record<string, Post[]> = {};

        // Ensure comments exists and is an array before iterating
        const commentList = Array.isArray(comments) ? comments : [];

        const byCreatedAt = (a: Post, b: Post) => {
            const aTime = new Date(a.createdAt || 0).getTime();
            const bTime = new Date(b.createdAt || 0).getTime();
            return aTime - bTime;
        };

        let sortedComments = [...commentList].sort(byCreatedAt);
        if (pinnedReplyId) {
            const pinnedIndex = sortedComments.findIndex(c => c.uuid === pinnedReplyId);
            if (pinnedIndex > -1) {
                const [pinned] = sortedComments.splice(pinnedIndex, 1);
                sortedComments.unshift(pinned);
            }
        }

        sortedComments.forEach(c => {
            const isReply = c.parentId && c.parentId !== postId;
            if (isReply) {
                const pid = c.parentId!;
                if (!byParentId[pid]) byParentId[pid] = [];
                byParentId[pid].push(c);
            } else {
                roots.push(c);
            }
        });

        const allNodes: ThreadNode[] = [];

        roots.forEach(root => {
            const threadNodes: Array<{ type: 'comment' | 'input'; data?: Post; parentId?: string }> = [];

            threadNodes.push({ type: 'comment', data: root });
            if (replyingToId === root.uuid) {
                threadNodes.push({ type: 'input', parentId: root.uuid });
            }
            const replies = (byParentId[root.uuid] || []).sort(byCreatedAt);
            replies.forEach(reply => {
                threadNodes.push({ type: 'comment', data: reply });
                if (replyingToId === reply.uuid) {
                    threadNodes.push({ type: 'input', parentId: reply.uuid });
                }
            });

            // Convert thread-specific nodes to global nodes with context
            threadNodes.forEach((node, index) => {
                const isFirst = index === 0;
                const isLast = index === threadNodes.length - 1;
                const hasUpper = !isFirst;
                const hasLower = !isLast;

                allNodes.push({
                    id: node.type === 'comment' ? `comment-${node.data!.uuid}` : `input-${node.parentId}`,
                    type: node.type,
                    data: node.data,
                    parentId: node.parentId,
                    isThreadParent: hasLower,
                    isThreadChild: hasUpper,
                    isThreadEnd: !hasLower && hasUpper
                });
            });
        });

        return allNodes;
    }, [comments, replyingToId, postId, pinnedReplyId]);

    const handleCreateComment = async (editorData: ContentEditorData, parentUuid?: string) => {
        const content = editorData.content;
        if (!content.trim() && editorData.media.length === 0 && !editorData.gif && !editorData.poll) return;

        const optimisticId = `optimistic-${Date.now()}`;
        const optimisticComment = {
            uuid: optimisticId,
            userId: user?.uuid || '',
            type: 'comment',
            content,
            visibility: 'public',
            isEphemeral: false,
            isEdited: false,
            createdAt: new Date().toISOString(),
            parentId: parentUuid || postId,
            stats: { likeCount: 0, repostCount: 0, quoteCount: 0, replyCount: 0, bookmarkCount: 0, reactionCount: 0, viewCount: 0 },
            media: [],
            user
        } as Post;

        setComments(prev => [...(Array.isArray(prev) ? prev : []), optimisticComment]);

        try {
            const { success, data } = await postApi.createComment(postId, content, parentUuid, editorData.media, editorData.gif, editorData.poll, editorData.link_preview);
            if (success && data) {
                const newComment = data.comment;
                setComments(prev => {
                    const current = Array.isArray(prev) ? prev : [];
                    return current.map(comment => comment.uuid === optimisticId ? newComment : comment);
                });
                if (onCommentAdded) onCommentAdded();
                setReplyingToId(null);
            }
        } catch (error: any) {
            setComments(prev => (Array.isArray(prev) ? prev : []).filter(comment => comment.uuid !== optimisticId));
            console.error('Failed to post comment:', error);
            const errorMessage = getPostErrorMessage(error, t('post.comment_error') || 'Unable to send reply. Your draft is still here.');
            socialToast.error(errorMessage);
            throw error;
        }
    };

    const handleDeleteComment = (commentUuid: string) => {
        setComments(prev => {
            const current = Array.isArray(prev) ? prev : [];
            return current.filter(c => c.uuid !== commentUuid);
        });
        if (onCommentAdded) onCommentAdded();
    };

    return (
        <div className="pt-0">

            {loading ? (
                <FeedSkeleton count={2} mediaEvery={0} />
            ) : (
                <div className="space-y-0">
                    {flattenedNodes.length === 0 ? (
                        <div className="py-12 px-6 flex flex-col items-start border-b border-black">
                            <h3 className="text-[var(--text-primary)] font-black mb-1 text-[15px]">{t('post.no_comments')}</h3>
                            <p className="text-[var(--text-muted)] font-bold text-[13px]">{t('post.no_comments_desc')}</p>
                        </div>
                    ) : (
                        <Virtuoso
                            useWindowScroll
                            data={flattenedNodes}
                            increaseViewportBy={900}
                            itemContent={(index, node) => {
                                if (node.type === 'comment' && node.data) {
                                    return (
                                        <div key={node.id} className="relative">
                                            <PostCard
                                                post={node.data}
                                                isThreadParent={node.isThreadParent}
                                                isThreadChild={node.isThreadChild}
                                                isThreadEnd={node.isThreadEnd}
                                                onDelete={handleDeleteComment}
                                                onQuote={() => {
                                                    if (!user) {
                                                        openAuthRequiredModal();
                                                        return;
                                                    }
                                                    openModal(MODAL_IDS.CREATE_POST, { quotedPost: node.data });
                                                }}
                                                onReply={() => {
                                                    if (!user) {
                                                        openAuthRequiredModal();
                                                        return;
                                                    }
                                                    setReplyingToId(node.data!.uuid);
                                                }}
                                                // Pin Props
                                                isPinned={node.data.uuid === pinnedReplyId}
                                                canPin={canPin && node.data.parentId === postId} // Only allow pinning top-level comments
                                                onPin={onPin ? () => onPin(node.data!.uuid) : undefined}
                                            />
                                        </div>
                                    );
                                } else if (node.type === 'input') {
                                    const targetComment = comments.find(c => c.uuid === node.parentId);
                                    const initialReplyValue = targetComment ? `@${targetComment.author?.username || 'user'} ` : '';

                                    return (
                                        <div key={node.id} className="relative group">
                                            <div className="flex gap-3 px-4 pt-4 pb-4 duration-200 relative border-b border-black">
                                                <div className="flex flex-col items-center flex-shrink-0 self-stretch relative">
                                                    {node.isThreadChild && (
                                                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-5 bg-black"></div>
                                                    )}
                                                    {node.isThreadParent && (
                                                        <div className="absolute top-5 -bottom-4 left-1/2 -translate-x-1/2 w-px bg-black"></div>
                                                    )}
                                                    <Avatar 
                                                        src={user?.avatar} 
                                                        username={user?.username} 
                                                        seed={user?.uuid}
                                                        size="md"
                                                        shape="circle"
                                                        className="z-10 border border-black"
                                                    />
                                                </div>

                                                <div className="flex-1 min-w-0 relative z-10">
                                                    <ContentEditor
                                                        onSubmit={(data: ContentEditorData) => handleCreateComment(data, node.parentId)}
                                                        placeholder={t('post.reply_placeholder', { username: targetComment?.author?.username || '' })}
                                                        initialValue={initialReplyValue}
                                                        autoFocus={true}
                                                        onCancel={() => setReplyingToId(null)}
                                                        submitButtonLabel={t('post.reply_submit')}
                                                        minHeight="60px"
                                                        className="!px-0"
                                                        showAvatar={false}
                                                        draftKey={`arteo:comment-draft:${postId}:${node.parentId}`}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                }
                                return null;
                            }}
                        />
                    )}
                    {hasMore && (
                        <div className="border-b border-[#eff3f4] px-6 py-4">
                            <button
                                type="button"
                                onClick={() => fetchComments(page + 1, true)}
                                disabled={isLoadingMore}
                                className="h-10 rounded-full border border-[#cfd9de] px-5 text-[14px] font-bold text-[#0f1419] hover:bg-[#f7f9f9] disabled:opacity-60"
                            >
                                {isLoadingMore ? 'Loading...' : 'Load more replies'}
                            </button>
                        </div>
                    )}
                </div>
            )}

        </div>
    );
};

export default CommentSection;
