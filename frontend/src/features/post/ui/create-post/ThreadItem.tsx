import React, { useCallback, useEffect, useMemo, useState, memo } from 'react';
import { Link as LinkIcon, MapPin, X } from "@phosphor-icons/react";
import { Avatar } from '@shared/ui';
import MediaGallery from '../MediaGallery';
import { useTranslation } from 'react-i18next';
import { createEditor, Descendant, Editor, Range, Transforms } from 'slate';
import { Editable, ReactEditor, RenderLeafProps, Slate, withReact } from 'slate-react';
import { withHistory } from 'slate-history';
import { searchApi } from '@features/search/api';
import { User } from '@entities/user/model';

interface ThreadItemProps {
    item: any;
    index: number;
    user: any;
    isActive: boolean;
    showPollCreator: boolean;
    onContentChange: (index: number, content: string) => void;
    onRemoveMedia: (index: number) => void;
    onRemoveGif: () => void;
    onPollOptionChange: (idx: number, val: string) => void;
    onClick: (idx: number) => void;
    textareaRef?: (el: HTMLTextAreaElement | null) => void;
    onPasteMedia?: (files: File[]) => void;
    isSelfDestruct?: boolean;
    fetchingLinkPreview?: boolean;
    onRemoveLinkPreview?: () => void;
    placeholder?: string;
    threadPlaceholder?: string;
}

type MentionLeaf = {
    text: string;
    mention?: boolean;
};

const ThreadItem: React.FC<ThreadItemProps> = ({
    item,
    index,
    user,
    isActive,
    showPollCreator,
    onContentChange,
    onRemoveMedia,
    onRemoveGif,
    onPollOptionChange,
    onClick,
    textareaRef,
    onPasteMedia,
    isSelfDestruct = false,
    fetchingLinkPreview = false,
    onRemoveLinkPreview,
    placeholder,
    threadPlaceholder
}) => {
    const { t } = useTranslation();
    const editor = useMemo(() => withHistory(withReact(createEditor())), []);
    const [mentionTarget, setMentionTarget] = useState<Range | null>(null);
    const [mentionQuery, setMentionQuery] = useState('');
    const [suggestions, setSuggestions] = useState<User[]>([]);
    const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0);
    const [isSearchingMentions, setIsSearchingMentions] = useState(false);
    const [editorValue, setEditorValue] = useState<Descendant[]>(() => [
        { type: 'paragraph', children: [{ text: item.content || '' }] } as any
    ]);

    useEffect(() => {
        const current = Editor.string(editor, []);
        if ((item.content || '') !== current) {
            const nextValue = [{ type: 'paragraph', children: [{ text: item.content || '' }] } as any];
            setEditorValue(nextValue);
        }
    }, [editor, item.content]);

    useEffect(() => {
        if (!isActive) return;
        const timer = window.setTimeout(() => {
            try {
                ReactEditor.focus(editor);
                Transforms.select(editor, Editor.end(editor, []));
            } catch {
                // Slate can throw if the editor has not mounted yet.
            }
        }, 80);

        return () => window.clearTimeout(timer);
    }, [editor, isActive]);

    useEffect(() => {
        if (!mentionQuery.trim()) {
            setSuggestions([]);
            return;
        }

        const timer = setTimeout(async () => {
            setIsSearchingMentions(true);
            try {
                const response = await searchApi.searchUsers(mentionQuery.trim());
                const users = (response as any)?.data?.users;
                setSuggestions(Array.isArray(users) ? users.slice(0, 6) : []);
                setSelectedSuggestionIndex(0);
            } catch {
                setSuggestions([]);
            } finally {
                setIsSearchingMentions(false);
            }
        }, 120);

        return () => clearTimeout(timer);
    }, [mentionQuery]);

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
        if (e.clipboardData.files.length > 0 && onPasteMedia) {
            e.preventDefault();
            const files = Array.from(e.clipboardData.files);
            const validFiles = files.filter(file => file.type.startsWith('image/') || file.type.startsWith('video/'));
            if (validFiles.length > 0) onPasteMedia(validFiles);
        }
    };

    const handleRootClick = (e: React.MouseEvent) => {
        if ((e.target as HTMLElement).closest('button, input')) return;
        ReactEditor.focus(editor);
        onClick(index);
    };

    const editorPlaceholder = index === 0
        ? (placeholder || (t('post.create.placeholder') === 'post.create.placeholder' ? 'What is happening?' : t('post.create.placeholder')))
        : (threadPlaceholder || 'Add another post...');

    const legacyPlaceholder = index === 0
        ? (t('post.create.placeholder') === 'post.create.placeholder' ? 'What are you thinking?' : t('post.create.placeholder'))
        : 'Add to this thread...';

    const getPreviewHost = (url?: string) => {
        try {
            return url ? new URL(url).hostname : '';
        } catch {
            return url || '';
        }
    };

    const decorate = useCallback(([node, path]: any) => {
        const ranges: Array<Range & MentionLeaf> = [];
        if (!('text' in node)) return ranges;

        const mentionRegex = /@[\w.]+(?:@[\w.-]+)?/g;
        const text = node.text as string;
        let match;
        while ((match = mentionRegex.exec(text)) !== null) {
            ranges.push({
                anchor: { path, offset: match.index },
                focus: { path, offset: match.index + match[0].length },
                mention: true
            } as Range & MentionLeaf);
        }
        return ranges;
    }, []);

    const renderLeaf = useCallback(({ attributes, children, leaf }: RenderLeafProps & { leaf: MentionLeaf }) => {
        if (leaf.mention) {
            return (
                <span {...attributes} className="font-bold text-[#1d9bf0]">
                    {children}
                </span>
            );
        }
        return <span {...attributes}>{children}</span>;
    }, []);

    const updateMentionTarget = useCallback(() => {
        const { selection } = editor;
        if (!selection || !Range.isCollapsed(selection)) {
            setMentionTarget(null);
            setMentionQuery('');
            return;
        }

        const anchor = selection.anchor;
        const blockStart = Editor.start(editor, anchor.path);
        const beforeRange = Editor.range(editor, blockStart, anchor);
        const beforeText = Editor.string(editor, beforeRange);
        const match = /(?:^|\s)@([\w.]*)$/.exec(beforeText);

        if (match && beforeRange) {
            const mentionStart = anchor.offset - match[1].length - 1;
            setMentionTarget({
                anchor: { path: anchor.path, offset: Math.max(0, mentionStart) },
                focus: anchor
            });
            setMentionQuery(match[1]);
        } else {
            setMentionTarget(null);
            setMentionQuery('');
        }
    }, [editor]);

    const insertMention = useCallback((targetUser: User) => {
        if (!mentionTarget) return;
        Transforms.select(editor, mentionTarget);
        Transforms.insertText(editor, `@${targetUser.username} `);
        setMentionTarget(null);
        setMentionQuery('');
        setSuggestions([]);
        ReactEditor.focus(editor);
    }, [editor, mentionTarget]);

    return (
        <div
            className={`mb-6 flex gap-4 border-b border-[#eff3f4] bg-transparent last:mb-0 last:border-b-0 ${mentionTarget ? 'pb-40' : 'pb-6'}`}
            onClick={handleRootClick}
            style={{ WebkitTapHighlightColor: 'transparent' }}
        >
            <div className="flex flex-col items-center flex-shrink-0 w-[48px]">
                <Avatar
                    src={user?.avatar}
                    username={user?.username}
                    seed={user?.uuid}
                    size="lg"
                    className="rounded-full bg-[#eff3f4]"
                />
                <div className="my-2 w-px flex-1 bg-[#eff3f4]"></div>
            </div>

            <div className="flex-1 flex flex-col pt-1">
                <div className="flex items-center gap-1.5 mb-1.5">
                    <span className="text-[15px] font-bold leading-tight text-[#0f1419]">
                        {user?.fullName || user?.username}
                    </span>
                    <span className="text-[14px] font-medium leading-tight text-[#536471]">
                        @{user?.username}
                    </span>
                </div>

                <div className={`relative ${isSelfDestruct ? 'rounded-[8px] border border-dashed border-[#cfd9de] bg-[#f7f9f9] p-4' : ''}`}>
                    <Slate
                        editor={editor}
                        initialValue={editorValue}
                        onChange={(value) => {
                            setEditorValue(value);
                            onContentChange(index, Editor.string(editor, []));
                            updateMentionTarget();
                        }}
                    >
                        <Editable
                            decorate={decorate}
                            renderLeaf={renderLeaf}
                            onPaste={handlePaste}
                            onFocus={() => onClick(index)}
                            placeholder={editorPlaceholder || legacyPlaceholder}
                            className="min-h-[60px] w-full whitespace-pre-wrap break-words border-none bg-transparent p-0 text-[15px] font-normal leading-relaxed text-[#0f1419] outline-none placeholder:text-[#536471] focus:shadow-none focus:ring-0"
                            style={{ boxShadow: 'none', WebkitTapHighlightColor: 'transparent' }}
                            onKeyDown={(event) => {
                                if (mentionTarget && suggestions.length > 0) {
                                    if (event.key === 'ArrowDown') {
                                        event.preventDefault();
                                        setSelectedSuggestionIndex(prev => (prev + 1) % suggestions.length);
                                    }
                                    if (event.key === 'ArrowUp') {
                                        event.preventDefault();
                                        setSelectedSuggestionIndex(prev => (prev - 1 + suggestions.length) % suggestions.length);
                                    }
                                    if (event.key === 'Enter' || event.key === 'Tab') {
                                        event.preventDefault();
                                        insertMention(suggestions[selectedSuggestionIndex]);
                                    }
                                    if (event.key === 'Escape') {
                                        event.preventDefault();
                                        setMentionTarget(null);
                                        setSuggestions([]);
                                    }
                                }
                            }}
                        />
                    </Slate>

                    {mentionTarget && (isSearchingMentions || suggestions.length > 0 || mentionQuery.trim()) && (
                        <div className="absolute left-0 top-[calc(100%+8px)] z-[10020] max-h-40 w-72 overflow-y-auto rounded-[8px] border border-[#cfd9de] bg-white shadow-[0_16px_40px_rgba(15,20,25,0.16)]">
                            {isSearchingMentions && suggestions.length === 0 && (
                                <div className="px-3 py-3 text-[13px] font-bold text-[#536471]">
                                    Searching...
                                </div>
                            )}
                            {!isSearchingMentions && suggestions.length === 0 && mentionQuery.trim() && (
                                <div className="px-3 py-3 text-[13px] font-bold text-[#536471]">
                                    No users found
                                </div>
                            )}
                            {suggestions.map((suggestion, suggestionIndex) => (
                                <button
                                    key={suggestion.uuid}
                                    type="button"
                                    onMouseDown={(event) => {
                                        event.preventDefault();
                                        insertMention(suggestion);
                                    }}
                                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors ${
                                        suggestionIndex === selectedSuggestionIndex ? 'bg-[#f7f9f9]' : 'hover:bg-[#f7f9f9]'
                                    }`}
                                >
                                    <Avatar src={suggestion.avatar} username={suggestion.username} seed={suggestion.uuid} size="sm" />
                                    <div className="min-w-0">
                                        <div className="truncate text-[14px] font-bold text-[#0f1419]">
                                            {suggestion.fullName || suggestion.username}
                                        </div>
                                        <div className="truncate text-[13px] font-bold text-[#536471]">@{suggestion.username}</div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}

                    {item.location && (
                        <div className="mt-2 flex animate-in items-center gap-1.5 text-[#0f1419] fade-in slide-in-from-left-2 duration-300">
                            <span className="flex items-center gap-1.5 rounded-full bg-[#eff3f4] px-2.5 py-1 text-[13px] font-bold">
                                <MapPin size={14} weight="bold" />
                                {item.location}
                            </span>
                        </div>
                    )}

                    {item.previews?.length > 0 && (
                        <div className="mt-4">
                            <MediaGallery mediaUrls={item.previews} onRemove={onRemoveMedia} preview />
                        </div>
                    )}

                    {item.gif && (
                        <div className="mt-4">
                            <MediaGallery gifUrl={item.gif} onRemove={onRemoveGif} preview />
                        </div>
                    )}

                    {fetchingLinkPreview && !item.linkPreview && (
                        <div className="mt-4 overflow-hidden rounded-[8px] border border-[#cfd9de] bg-white">
                            <div className="aspect-[1.91/1] animate-pulse bg-[#eff3f4]" />
                            <div className="space-y-2 p-3">
                                <div className="h-3 w-24 animate-pulse rounded-full bg-[#eff3f4]" />
                                <div className="h-4 w-4/5 animate-pulse rounded-full bg-[#eff3f4]" />
                                <div className="h-3 w-full animate-pulse rounded-full bg-[#eff3f4]" />
                            </div>
                        </div>
                    )}

                    {item.linkPreview && (
                        <div className="mt-4 overflow-hidden rounded-[8px] border border-[#cfd9de] bg-white">
                            {item.linkPreview.image && (
                                <div className="aspect-[1.91/1] w-full overflow-hidden bg-[#eff3f4]">
                                    <img
                                        src={item.linkPreview.image}
                                        alt=""
                                        className="h-full w-full object-cover"
                                    />
                                </div>
                            )}
                            <div className="relative p-3 pr-11">
                                <div className="mb-1 flex items-center gap-1.5 text-[12px] font-bold uppercase text-[#536471]">
                                    <LinkIcon size={14} weight="bold" />
                                    <span className="truncate">{item.linkPreview.siteName || getPreviewHost(item.linkPreview.url)}</span>
                                </div>
                                {item.linkPreview.title && (
                                    <div className="line-clamp-2 text-[15px] font-bold leading-snug text-[#0f1419]">
                                        {item.linkPreview.title}
                                    </div>
                                )}
                                {item.linkPreview.description && (
                                    <div className="mt-1 line-clamp-2 text-[13px] font-medium leading-snug text-[#536471]">
                                        {item.linkPreview.description}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        onRemoveLinkPreview?.();
                                    }}
                                    className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#0f1419]/80 text-white hover:bg-[#0f1419]"
                                    aria-label="Remove link preview"
                                >
                                    <X size={16} weight="bold" />
                                </button>
                            </div>
                        </div>
                    )}

                    {showPollCreator && isActive && item.poll && (
                        <div className="mt-4 rounded-[8px] border border-[#eff3f4] bg-[#f7f9f9] p-4">
                            {item.poll.options.map((opt: string, idx: number) => (
                                <input
                                    key={idx}
                                    value={opt}
                                    onChange={(e) => onPollOptionChange(idx, e.target.value)}
                                    className="mb-2 w-full rounded-[8px] border border-[#cfd9de] bg-white px-4 py-3 text-[15px] font-medium text-[#0f1419] outline-none transition-colors placeholder:text-[#536471] focus:border-[#0f1419]"
                                    placeholder={`Option ${idx + 1}`}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default memo(ThreadItem);
