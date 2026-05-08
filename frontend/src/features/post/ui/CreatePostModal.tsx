import React, { useState, useRef, useEffect, Suspense } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { X, MapPin } from '@phosphor-icons/react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@entities/session/model';
import { postApi, utilApi } from '../api';
import { Post, CreatePostData } from '@entities/post/model';
import { Avatar, BaseModal, LoadingSpinner, socialToast, useDesignSystem } from '@shared/ui';
import { cn, formatIdentityHandle } from '@shared/lib';
import { VerificationBadge } from '@entities/verification';
import { MODAL_IDS } from '../../../constants/modalIds';
import { useModal } from '../../../contexts/ModalContext';
import { queryKeys } from '@shared/lib';
import { getPostRouteId } from '@shared/lib';
import { getPostErrorMessage } from '../lib/postErrorMessage';

// Modular Sub-components
import CreatePostHeader from './create-post/CreatePostHeader';
import ThreadItem from './create-post/ThreadItem';
import CreatePostToolbar from './create-post/CreatePostToolbar';
import QuotedPostPreview from './create-post/QuotedPostPreview';
import { EmojiClickData, Theme } from 'emoji-picker-react';
import { LocationPicker, type LocationResult } from '@shared/ui';
const EmojiPicker = React.lazy(() => import('emoji-picker-react'));
const GifPickerPanel = React.lazy(() => import('./create-post/GifPickerPanel'));

interface CreatePostModalProps {
    isOpen: boolean;
    onClose: () => void;
    onPostCreated?: (post: Post) => void;
    quotedPost?: Post | null;
    initialImage?: File | null;
    initialContent?: string;
    initialLinkPreview?: any;
    parentId?: string | number;
    parentPost?: Post | null;
    zIndex?: number;
    onSuccess?: (post: Post) => void;
}

interface ThreadItemData {
    id: string;
    content: string;
    media: File[];
    previews: string[];
    poll?: { question: string; options: string[]; durationHours: number };
    gif?: string;
    linkPreview?: any;
    location?: string;
}

export default function CreatePostModal({
    isOpen,
    onClose,
    onPostCreated,
    quotedPost,
    initialImage,
    initialContent = '',
    initialLinkPreview,
    parentId,
    parentPost,
    zIndex,
    onSuccess
}: CreatePostModalProps) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { user } = useAuth();
    const queryClient = useQueryClient();
    const { openModal } = useModal();
    const { modalSize } = useDesignSystem();
    const isFullSize = modalSize === 'full';
    const composeMode = parentPost || parentId ? 'reply' : quotedPost ? 'quote' : 'post';
    const composeCopy = React.useMemo(() => {
        const getLabel = (key: string, fallback: string) => {
            const val = t(key);
            return val === key ? fallback : val;
        };

        if (composeMode === 'reply') {
            return {
                title: getLabel('post.create.reply_title', 'Reply'),
                placeholder: getLabel('post.create.reply_placeholder', 'Post your reply'),
                submitLabel: getLabel('post.create.reply_submit', 'Reply')
            };
        }

        if (composeMode === 'quote') {
            return {
                title: getLabel('post.create.quote_title', 'Quote'),
                placeholder: getLabel('post.create.quote_placeholder', 'Add a comment'),
                submitLabel: getLabel('post.create.quote_submit', 'Quote')
            };
        }

        return {
            title: getLabel('post.create.title', 'New post'),
            placeholder: getLabel('post.create.placeholder', 'What is happening?'),
            submitLabel: getLabel('post.create.submit', 'Post')
        };
    }, [composeMode, t]);

    // Thread State
    const [threadItems, setThreadItems] = useState<ThreadItemData[]>([{
        id: Date.now().toString(),
        content: initialContent || '',
        media: [],
        previews: [],
        linkPreview: initialLinkPreview || null,
    }]);
    const [activeIndex, setActiveIndex] = useState(0);
    const activeItem = threadItems[activeIndex] || { content: '', media: [], previews: [] };

    const [loading, setLoading] = useState(false);
    const [showGifPicker, setShowGifPicker] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [showPollCreator, setShowPollCreator] = useState(false);
    const [showLocationPicker, setShowLocationPicker] = useState(false);
    const [locationResults, setLocationResults] = useState<LocationResult[]>([]);
    const [showLocationResults, setShowLocationResults] = useState(false);
    const [fetchingLinkPreview, setFetchingLinkPreview] = useState(false);

    const [replySettings] = useState<'everyone' | 'following' | 'mentioned'>('everyone');
    const [visibility] = useState<'public' | 'followers' | 'mentioned'>('public');

    const [isSelfDestruct, setIsSelfDestruct] = useState(false);
    const [topic] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const removedPreviewUrlsRef = useRef<Set<string>>(new Set());
    const attemptedPreviewUrlsRef = useRef<Set<string>>(new Set());
    const submitLockRef = useRef(false);
    const draftKey = React.useMemo(() => {
        const contextId = parentPost?.uuid || parentId || quotedPost?.uuid || 'new';
        return `arteo:create-post-draft:${contextId}`;
    }, [parentPost?.uuid, parentId, quotedPost?.uuid]);

    const updateActiveItem = React.useCallback((updates: Partial<ThreadItemData>) => {
        setThreadItems(prev => {
            const newItems = [...prev];
            newItems[activeIndex] = { ...newItems[activeIndex], ...updates };
            return newItems;
        });
    }, [activeIndex]);

    const updateItem = (index: number, updates: Partial<ThreadItemData>) => {
        setThreadItems(prev => {
            const newItems = [...prev];
            newItems[index] = { ...newItems[index], ...updates };
            return newItems;
        });
    };

    const persistDraftNow = React.useCallback(() => {
        localStorage.setItem(draftKey, JSON.stringify({
            threadItems: threadItems.map(item => ({ ...item, media: [], previews: [] })),
            activeIndex
        }));
    }, [activeIndex, draftKey, threadItems]);

    useEffect(() => {
        if (initialImage) {
            updateItem(0, {
                media: [initialImage],
                previews: [`${URL.createObjectURL(initialImage)}#${initialImage.type}`]
            });
        }
    }, [initialImage]);

    useEffect(() => {
        if (!isOpen) return;
        try {
            const saved = localStorage.getItem(draftKey);
            if (!saved) return;
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed.threadItems) && parsed.threadItems.length > 0) {
                setThreadItems(parsed.threadItems.map((item: ThreadItemData) => ({
                    ...item,
                    media: [],
                    previews: []
                })));
                setActiveIndex(Number(parsed.activeIndex) || 0);
            }
        } catch {
            localStorage.removeItem(draftKey);
        }
    }, [draftKey, isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        const hasDraft = threadItems.some(item => item.content.trim() || item.gif || item.poll || item.linkPreview || item.location);
        const timer = window.setTimeout(() => {
            if (!hasDraft) {
                localStorage.removeItem(draftKey);
                return;
            }
            const serializableItems = threadItems.map(item => ({
                ...item,
                media: [],
                previews: []
            }));
            localStorage.setItem(draftKey, JSON.stringify({ threadItems: serializableItems, activeIndex }));
        }, 300);

        return () => window.clearTimeout(timer);
    }, [activeIndex, draftKey, isOpen, threadItems]);

    const handleAddThreadItem = () => {
        const newItem: ThreadItemData = {
            id: Date.now().toString(),
            content: '',
            media: [],
            previews: [],
            linkPreview: null
        };
        const newIndex = threadItems.length;
        setThreadItems(prev => [...prev, newItem]);
        setActiveIndex(newIndex);
        
    };


    const handleContentChange = React.useCallback((index: number, newContent: string) => {
        updateItem(index, { content: newContent });
    }, []);

    useEffect(() => {
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        const urls = activeItem.content.match(urlRegex);
        const url = urls?.[0];

        if (!url) {
            if (activeItem.linkPreview) updateActiveItem({ linkPreview: null });
            return;
        }

        if (
            activeItem.linkPreview?.url === url ||
            removedPreviewUrlsRef.current.has(url) ||
            attemptedPreviewUrlsRef.current.has(url) ||
            activeItem.media.length > 0 ||
            activeItem.gif
        ) {
            return;
        }

        const timer = setTimeout(async () => {
            attemptedPreviewUrlsRef.current.add(url);
            setFetchingLinkPreview(true);
            try {
                const response = await utilApi.getLinkPreview(url);
                const preview = response?.data;
                if (preview?.url || preview?.title || preview?.image) {
                    updateActiveItem({ linkPreview: { ...preview, url: preview.url || url } });
                }
            } catch (error) {
                console.warn('Link preview unavailable:', error);
            } finally {
                setFetchingLinkPreview(false);
            }
        }, 350);

        return () => clearTimeout(timer);
    }, [activeIndex, activeItem.content, activeItem.gif, activeItem.linkPreview, activeItem.media.length, updateActiveItem]);

    const removeLinkPreview = React.useCallback(() => {
        const previewUrl = activeItem.linkPreview?.url;
        if (previewUrl) removedPreviewUrlsRef.current.add(previewUrl);
        updateActiveItem({ linkPreview: null });
    }, [activeItem.linkPreview?.url, updateActiveItem]);

    const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const files = Array.from(e.target.files);
            
            // Majestic Check: Limit to 100MB per file to match backend
            const MAX_SIZE = 100 * 1024 * 1024;
            const oversizedFile = files.find(f => f.size > MAX_SIZE);
            if (oversizedFile) {
                alert(`File "${oversizedFile.name}" is too large. Maximum size is 100MB.`);
                return;
            }

            if (activeItem.media.length + files.length > 4) return;

            const newMedia = [...activeItem.media, ...files];
            const newPreviews = files.map(file => `${URL.createObjectURL(file)}#${file.type}`);

            updateActiveItem({
                media: newMedia,
                previews: [...activeItem.previews, ...newPreviews]
            });
        }
    };

    const removeMedia = (index: number) => {
        const newMedia = [...activeItem.media];
        newMedia.splice(index, 1);
        const newPreviews = [...activeItem.previews];
        if (newPreviews[index]) URL.revokeObjectURL(newPreviews[index].split('#')[0]);
        newPreviews.splice(index, 1);
        updateActiveItem({ media: newMedia, previews: newPreviews });
    };

    const togglePollCreator = () => {
        setShowPollCreator(!showPollCreator);
        if (!showPollCreator) {
            updateActiveItem({
                poll: { question: activeItem.content, options: ['Option 1', 'Option 2'], durationHours: 24 },
                media: [], previews: [], gif: undefined
            });
        } else {
            updateActiveItem({ poll: undefined });
        }
    };

    const handleEmojiClick = (emojiData: EmojiClickData) => {
        const text = activeItem.content;
        const newContent = `${text}${emojiData.emoji}`;

        updateActiveItem({ content: newContent });
        setShowEmojiPicker(false);
    };

    const handleGifClick = (gif: any, e: any) => {
        e?.preventDefault();
        e?.stopPropagation();
        updateActiveItem({
            gif: gif.images.original.url,
            media: [], previews: [], poll: undefined
        });
        setShowGifPicker(false);
    };

    const handleLocationSelect = (res: LocationResult | null) => {
        updateActiveItem({ location: res ? res.shortName : undefined });
        setShowLocationResults(false);
        if (res) setShowLocationPicker(false);
    };

    const handleLocationResultsFetch = (results: LocationResult[]) => {
        setLocationResults(results);
        setShowLocationResults(results.length > 0);
    };

    const handleSubmit = async () => {
        if (loading || submitLockRef.current) return;
        const hasContent = threadItems.some(item => item.content.trim() || (item.media && item.media.length > 0) || item.gif || item.poll);
        if (!hasContent) return;
        const apiVisibility = visibility === 'mentioned' ? 'private' : visibility;
        const postingToastId = socialToast.posting();

        persistDraftNow();
        submitLockRef.current = true;
        setLoading(true);
        onClose();
        try {
            let previousPostUuid = quotedPost?.uuid;
            let lastCreatedPost: Post | null = null;

            for (let i = 0; i < threadItems.length; i++) {
                const item = threadItems[i];
                const postData: CreatePostData = {
                    content: item.content,
                    media: item.media,
                    poll: item.poll ? {
                        question: item.poll.question?.trim() || item.content.trim() || 'Poll',
                        options: item.poll.options.filter(o => o.trim()),
                        durationHours: Number(item.poll.durationHours)
                    } : undefined,
                    gifUrl: item.gif,
                    replySettings,
                    visibility: apiVisibility as CreatePostData['visibility'],
                    linkPreview: item.linkPreview,
                    originalPostId: (i === 0 && quotedPost) ? quotedPost.uuid : undefined,
                    parentId: (i === 0 && (parentPost?.uuid || parentId)) ? String(parentPost?.uuid || parentId) : ((i > 0) ? String(previousPostUuid) : undefined),
                    isEphemeral: isSelfDestruct,
                    location: item.location,
                    type: (i === 0) ? ((parentPost || parentId) ? 'reply' : (quotedPost ? 'quote' : (threadItems.length > 1 ? 'thread' : 'post'))) : 'reply',
                    topic: topic || undefined,
                    threadIndex: i + 1,
                    threadTotal: threadItems.length
                };

                const response = await postApi.createPost(postData);
                if (response.success && response.data) {
                    const newPost = (response.data as any).post || response.data;
                    lastCreatedPost = newPost;
                    previousPostUuid = newPost.uuid;
                }
            }

            if (onPostCreated && lastCreatedPost) onPostCreated(lastCreatedPost);
            queryClient.invalidateQueries({ queryKey: queryKeys.feed });
            queryClient.invalidateQueries({ queryKey: ['user-posts'] });
            queryClient.invalidateQueries({ queryKey: ['user-profile'] });
            localStorage.removeItem(draftKey);
            const createdPost = lastCreatedPost;
            socialToast.posted(postingToastId, createdPost?.user?.username ? () => {
                const routeId = getPostRouteId(createdPost.uuid, createdPost.routeId, createdPost.shortId);
                navigate(`/${createdPost.user?.username}/status/${routeId}`);
            } : undefined);
        } catch (error) {
            console.error('Post creation failed:', error);
            persistDraftNow();
            const message = getPostErrorMessage(error, 'Unable to send. Your draft is still saved.');
            socialToast.postFailed(message, () => {
                openModal(MODAL_IDS.CREATE_POST, {
                    quotedPost,
                    parentId,
                    parentPost,
                    onPostCreated,
                    onSuccess
                });
            }, postingToastId);
        } finally {
            submitLockRef.current = false;
            setLoading(false);
        }
    };

    const handleClose = React.useCallback(() => {
        const hasContent = threadItems.some(item =>
            item.content.trim().length > 0 || (item.media && item.media.length > 0) || item.poll !== undefined || item.gif !== undefined
        );

        if (hasContent) {
            openModal(MODAL_IDS.CONFIRM, {
                title: 'Save draft?',
                description: 'Do you want to keep this post draft for later?',
                actions: [
                    {
                        label: 'Save now',
                        variant: 'primary',
                        onClick: () => {
                            localStorage.setItem(draftKey, JSON.stringify({
                                threadItems: threadItems.map(item => ({ ...item, media: [], previews: [] })),
                                activeIndex
                            }));
                            onClose();
                        }
                    },
                    {
                        label: 'Discard',
                        variant: 'danger',
                        onClick: () => {
                            localStorage.removeItem(draftKey);
                            onClose();
                        }
                    },
                    {
                        label: 'Keep writing',
                        variant: 'cancel',
                        onClick: () => {
                            // Do nothing, will stay in editor
                        }
                    }
                ]
            });
        } else {
            onClose();
        }
    }, [activeIndex, draftKey, threadItems, onClose, openModal]);

    const handleThreadClick = React.useCallback((idx: number) => {
        setActiveIndex(prev => {
            if (prev !== idx) return idx;
            return prev;
        });
    }, []);

    const handlePollOptionChange = React.useCallback((idx: number, val: string) => {
        if (!activeItem.poll) return;
        const options = [...activeItem.poll.options];
        options[idx] = val;
        updateActiveItem({ poll: { ...activeItem.poll, options } });
    }, [activeItem.poll, updateActiveItem]);

    const canSubmit = threadItems.some(item => item.content.trim() || (item.media && item.media.length > 0) || item.gif || item.poll);
    const parentAuthor = parentPost?.user || parentPost?.author;
    const renderParentContent = (content?: string | null) => {
        if (!content) return null;
        return content.split(/(@[\w.]+(?:@[\w.-]+)?|#[\p{L}\p{N}_]+)/gu).map((part, index) => {
            if (part.startsWith('@')) {
                const username = part.slice(1).split('@')[0];
                return (
                    <Link key={`${part}-${index}`} to={`/${username}`} onClick={(event) => event.stopPropagation()} className="font-bold text-[#1d9bf0] hover:underline">
                        {part}
                    </Link>
                );
            }
            if (part.startsWith('#')) {
                return (
                    <Link key={`${part}-${index}`} to={`/search?q=${encodeURIComponent(part)}&tab=posts`} onClick={(event) => event.stopPropagation()} className="font-bold text-[#1d9bf0] hover:underline">
                        {part}
                    </Link>
                );
            }
            return part;
        });
    };

    return (
        <BaseModal
            isOpen={isOpen}
            onClose={handleClose}
            zIndex={zIndex}
            maxWidth={isFullSize ? 'none' : "620px"}
            closeOnOutsideClick={!loading}
            backdropStyle="dim"
            animationType="fadeScale"
            className={cn(
                "flex flex-col overflow-hidden rounded-[16px] bg-white text-[#0f1419]",
                isFullSize ? "h-full max-h-none" : "h-fit max-h-[90vh]"
            )}
        >

            <CreatePostHeader
                onClose={handleClose}
                loading={loading}
                title={composeCopy.title}
            />

            <div className="custom-scrollbar flex-1 overflow-y-auto bg-white px-5 py-5 md:px-6">
                {parentPost && (
                    <div className="relative mb-6 flex gap-4 border-b border-[#eff3f4] pb-6">
                        <div className="flex flex-col items-center w-[40px] flex-shrink-0">
                            <Avatar src={parentAuthor?.avatar} username={parentAuthor?.username} seed={parentAuthor?.uuid} size="md" />
                            <div className="my-2 w-px flex-1 bg-[#eff3f4]"></div>
                        </div>
                        <div className="min-w-0 flex-1 pb-2">
                            <div className="mb-1 flex min-w-0 items-center gap-1.5">
                                <span className="truncate text-[15px] font-bold leading-tight text-[#0f1419]">
                                    {parentAuthor?.fullName || parentAuthor?.username}
                                </span>
                                <VerificationBadge
                                    isVerified={parentAuthor?.isVerified}
                                    verificationType={parentAuthor?.verificationType}
                                    size={15}
                                    className="shrink-0"
                                />
                                <span className="truncate text-[14px] font-bold leading-tight text-[#536471]">
                                    {formatIdentityHandle(parentAuthor)}
                                </span>
                            </div>
                            <div className="max-h-[118px] overflow-hidden whitespace-pre-wrap break-words text-[15px] font-normal leading-relaxed text-[#0f1419]">
                                {renderParentContent(parentPost.content)}
                            </div>
                        </div>
                    </div>
                )}

                {threadItems.map((item, index) => (
                    <div key={item.id}>
                        <ThreadItem
                            item={item}
                            index={index}
                            user={user}
                            isActive={index === activeIndex}
                            showPollCreator={showPollCreator}
                            onContentChange={handleContentChange}
                            onRemoveMedia={removeMedia}
                            onRemoveGif={() => updateActiveItem({ gif: undefined })}
                            onPollOptionChange={handlePollOptionChange}
                            onClick={handleThreadClick}
                            fetchingLinkPreview={fetchingLinkPreview && index === activeIndex}
                            onRemoveLinkPreview={removeLinkPreview}
                            placeholder={composeCopy.placeholder}
                            threadPlaceholder="Add another post..."
                            onPasteMedia={(files) => {
                                if (activeItem.media.length + files.length > 4) {
                                    alert(t('post.create.media_limit_reached') || 'Maximum 4 media files.');
                                    return;
                                }
                                const newMedia = [...activeItem.media, ...files];
                                const newPreviews = files.map(file => `${URL.createObjectURL(file)}#${file.type}`);
                                updateActiveItem({
                                    media: newMedia,
                                    previews: [...activeItem.previews, ...newPreviews]
                                });
                            }}
                        />
                        {index === 0 && quotedPost && (
                            <div className="ml-14 mb-8">
                                <QuotedPostPreview post={quotedPost} />
                            </div>
                        )}
                    </div>
                ))}
            </div>

            <CreatePostToolbar
                onImageClick={() => fileInputRef.current?.click()}
                onGifClick={() => setShowGifPicker(true)}
                onPollClick={togglePollCreator}
                onEmojiClick={() => setShowEmojiPicker(true)}
                onLocationClick={() => setShowLocationPicker(!showLocationPicker)}
                onSelfDestructClick={() => setIsSelfDestruct(!isSelfDestruct)}
                isSelfDestruct={isSelfDestruct}
                showAddThread={activeIndex === threadItems.length - 1 && !!activeItem.content.trim()}
                onAddThread={handleAddThreadItem}
                onSubmit={handleSubmit}
                loading={loading}
                canSubmit={canSubmit}
                submitLabel={composeCopy.submitLabel}
            />

            {showLocationPicker && (
                <div className="bg-white px-5 pb-5 md:px-6">
                    <LocationPicker 
                        onChange={handleLocationSelect}
                        onResultsFetch={handleLocationResultsFetch}
                        variant="default"
                    />
                </div>
            )}

            <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                multiple
                accept="image/*,video/*"
                onChange={handleMediaChange}
            />

            <AnimatePresence>
                {showGifPicker && (
                    <div className="fixed inset-0 z-[10010] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-[var(--bg-primary)]/20" onClick={() => setShowGifPicker(false)} />
                        <Suspense fallback={<div className="relative flex h-[420px] w-full max-w-[340px] items-center justify-center rounded-[16px] border border-[#eff3f4] bg-white shadow-xl"><LoadingSpinner size="md" /></div>}>
                            <GifPickerPanel onClose={() => setShowGifPicker(false)} onGifClick={handleGifClick} />
                        </Suspense>
                    </div>
                )}
                {showEmojiPicker && (
                    <div className="fixed inset-0 z-[10010] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-black/20" onClick={() => setShowEmojiPicker(false)} />
                        <div className="relative z-10 overflow-hidden rounded-[16px] border border-[#eff3f4] bg-white shadow-xl animate-in fade-in zoom-in-95 duration-200">
                            <Suspense fallback={<div className="flex h-[450px] w-[350px] items-center justify-center bg-white"><LoadingSpinner size="md" /></div>}>
                                <EmojiPicker 
                                    onEmojiClick={handleEmojiClick} 
                                    theme={Theme.DARK} 
                                    width={350} 
                                    height={450}
                                    lazyLoadEmojis={true}
                                />
                            </Suspense>
                        </div>
                    </div>
                )}
                {showLocationResults && (
                    <div className="fixed inset-0 z-[10010] flex items-center justify-center p-4">
                        <div className="absolute inset-0 bg-black/20" onClick={() => setShowLocationResults(false)} />
                        <div className="relative flex w-full max-w-[340px] flex-col overflow-hidden rounded-[16px] border border-[#eff3f4] bg-white shadow-xl animate-in fade-in zoom-in-95 duration-200">
                            <div className="flex items-center justify-between border-b border-[#eff3f4] bg-white p-5">
                                <span className="font-black text-[#0f1419]">Choose location</span>
                                <button onClick={() => setShowLocationResults(false)} className="flex h-9 w-9 items-center justify-center rounded-full text-[#0f1419] hover:bg-[#eff3f4]"><X size={20} weight="bold" /></button>
                            </div>
                            <div className="max-h-[300px] overflow-y-auto">
                                {locationResults.map((result, i) => (
                                    <button
                                        key={result.placeId}
                                        onClick={() => handleLocationSelect(result)}
                                        className={`flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-[#f7f9f9] ${i !== locationResults.length - 1 ? 'border-b border-[#eff3f4]' : ''}`}
                                    >
                                        <MapPin size={20} className="text-[var(--text-muted)] shrink-0" weight="bold" />
                                        <div className="min-w-0">
                                            <p className="text-[14px] font-bold text-[var(--text-primary)] truncate">{result.shortName}</p>
                                            <p className="text-[11px] font-bold text-[var(--text-muted)] truncate">{result.displayName.split(',').slice(0, 4).join(',')}</p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </AnimatePresence>
        </BaseModal>
    );
}
