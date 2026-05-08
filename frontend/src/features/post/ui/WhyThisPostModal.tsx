import React, { useMemo } from 'react';
import { Icons } from '@shared/ui';
import { cn } from '@shared/lib';
import type { Post } from '@entities/post/model';

interface WhyThisPostModalProps {
    isOpen: boolean;
    onClose: () => void;
    zIndex?: number;
    post: Post;
    onHide?: () => void | Promise<void>;
    onNotInterested?: () => void | Promise<void>;
    onMute?: () => void | Promise<void>;
}

type Reason = {
    title: string;
    detail: string;
    tone: 'positive' | 'negative' | 'neutral';
};

const reasonFromKind = (kind?: string, reasoning?: string): Reason | null => {
    const key = String(kind || '').toLowerCase();
    if (key === 'freshness') {
        return { title: 'Recent post', detail: 'This post is fresh enough to be considered for Home.', tone: 'positive' };
    }
    if (key === 'interactions') {
        return { title: 'Conversation signal', detail: 'People are replying, reposting, quoting, or liking it.', tone: 'positive' };
    }
    if (key === 'media') {
        return { title: 'Media signal', detail: 'Posts with useful media can get a small lift.', tone: 'positive' };
    }
    if (key === 'random_boost') {
        return { title: 'Exploration', detail: 'Arteo keeps a small amount of discovery so Home does not become fixed.', tone: 'neutral' };
    }
    if (key === 'author_penalty') {
        return { title: 'Author feedback', detail: 'Reduced because you hid similar posts.', tone: 'negative' };
    }
    if (key === 'topic_penalty') {
        return { title: 'Topic feedback', detail: 'Reduced because you show less interest in this topic.', tone: 'negative' };
    }
    if (key === 'diversity_cap' || key === 'author_diversity') {
        return { title: 'Feed diversity', detail: 'Reduced so one author or topic does not dominate your screen.', tone: 'neutral' };
    }
    if (reasoning) {
        return { title: 'Feed rule', detail: reasoning, tone: reasoning.toLowerCase().includes('reduced') ? 'negative' : 'neutral' };
    }
    return null;
};

const buildReasons = (post: Post): Reason[] => {
    const explanation = post._whiteBoxExplanation;
    const path = explanation && Array.isArray(explanation.path) ? explanation.path : [];
    const seen = new Set<string>();
    const reasons: Reason[] = [];

    for (const item of path) {
        const reason = reasonFromKind(item.kind, item.reasoning);
        if (!reason) continue;
        const key = `${reason.title}:${reason.detail}`;
        if (seen.has(key)) continue;
        seen.add(key);
        reasons.push(reason);
    }

    if (!reasons.some(reason => reason.title === 'Conversation signal')) {
        const stats = post.stats;
        const engagement = Number(stats?.replyCount || 0) + Number(stats?.repostCount || 0) + Number(stats?.quoteCount || 0) + Number(stats?.likeCount || 0);
        if (engagement > 0) {
            reasons.push({ title: 'Conversation signal', detail: 'This post has visible activity from other people.', tone: 'positive' });
        }
    }

    if (post.topic && !reasons.some(reason => reason.title === 'Topic signal')) {
        reasons.push({ title: 'Topic signal', detail: `This post is part of ${post.topic}.`, tone: 'neutral' });
    }

    if (!reasons.length) {
        reasons.push({ title: 'Home ranking', detail: 'Arteo ranked this post using freshness, activity, topic, media, and diversity signals.', tone: 'neutral' });
    }

    return reasons.slice(0, 5);
};

const WhyThisPostModal: React.FC<WhyThisPostModalProps> = ({
    isOpen,
    onClose,
    zIndex = 2000,
    post,
    onHide,
    onNotInterested,
    onMute
}) => {
    const reasons = useMemo(() => buildReasons(post), [post]);

    if (!isOpen) return null;

    const runAction = async (action?: () => void | Promise<void>) => {
        onClose();
        if (action) await action();
    };

    return (
        <div className="fixed inset-0 flex items-center justify-center px-3 pointer-events-auto" style={{ zIndex }}>
            <div onClick={onClose} className="absolute inset-0 bg-black/45" />
            <div className="relative w-full max-w-[440px] overflow-hidden rounded-[8px] border border-[#cfd9de] bg-white shadow-2xl">
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-[#536471] transition-colors hover:bg-[#eff3f4] hover:text-[#0f1419]"
                >
                    <Icons.Close size={18} weight="bold" />
                </button>

                <div className="px-6 pb-4 pt-6">
                    <h2 className="pr-10 text-[22px] font-black leading-tight text-[#0f1419]">Why this post?</h2>
                    <p className="mt-1 max-w-[330px] text-[14px] font-semibold leading-relaxed text-[#536471]">
                        Home ranked it from signals you can control.
                    </p>
                </div>

                <div className="max-h-[48vh] overflow-y-auto px-6 pb-5">
                    <div className="grid gap-1">
                        {reasons.map((reason, index) => (
                            <div key={`${reason.title}-${index}`} className="flex items-start gap-3 py-3">
                                <span className={cn(
                                    'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                                    reason.tone === 'negative' ? 'bg-[#fff1f4] text-[#f4212e]' :
                                    reason.tone === 'positive' ? 'bg-[#e7f9f2] text-[#00ba7c]' :
                                    'bg-[#eff3f4] text-[#536471]'
                                )}>
                                    {reason.tone === 'negative' ? <Icons.Sliders size={17} weight="bold" /> : <Icons.Sparkles size={17} weight="bold" />}
                                </span>
                                <div className="min-w-0 border-b border-[#eff3f4] pb-3 last:border-b-0">
                                    <div className="text-[15px] font-black leading-snug text-[#0f1419]">{reason.title}</div>
                                    <div className="mt-1 text-[14px] font-semibold leading-relaxed text-[#536471]">{reason.detail}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="grid gap-2 border-t border-[#eff3f4] bg-[#f7f9f9] px-4 py-4">
                    {onNotInterested && (
                        <button
                            type="button"
                            onClick={() => void runAction(onNotInterested)}
                            className="flex min-h-[46px] w-full items-center gap-3 rounded-[8px] bg-white px-4 text-left text-[15px] font-black text-[#0f1419] ring-1 ring-[#eff3f4] transition-colors hover:bg-[#eff3f4]"
                        >
                            <Icons.Sliders size={18} weight="bold" className="text-[#536471]" />
                            Show less like this
                        </button>
                    )}
                    {onHide && (
                        <button
                            type="button"
                            onClick={() => void runAction(onHide)}
                            className="flex min-h-[46px] w-full items-center gap-3 rounded-[8px] bg-white px-4 text-left text-[15px] font-black text-[#0f1419] ring-1 ring-[#eff3f4] transition-colors hover:bg-[#eff3f4]"
                        >
                            <Icons.Trash size={18} weight="bold" className="text-[#536471]" />
                            Hide post
                        </button>
                    )}
                    {onMute && (
                        <button
                            type="button"
                            onClick={() => void runAction(onMute)}
                            className="flex min-h-[46px] w-full items-center gap-3 rounded-[8px] bg-white px-4 text-left text-[15px] font-black text-[#0f1419] ring-1 ring-[#eff3f4] transition-colors hover:bg-[#eff3f4]"
                        >
                            <Icons.Mute size={18} weight="regular" className="text-[#536471]" />
                            Mute author
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default WhyThisPostModal;
