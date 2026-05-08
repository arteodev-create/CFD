import React, { useState, useEffect } from 'react';
import { Poll } from '@entities/post/model';
import { formatDistanceToNow } from 'date-fns';
import { enUS } from 'date-fns/locale';
import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface PollDisplayProps {
    poll: Poll;
    onVote?: (optionUuid: string) => Promise<void> | void;
}

const PollDisplay: React.FC<PollDisplayProps> = ({ poll, onVote }) => {
    const { t } = useTranslation();
    const [voted, setVoted] = useState(!!poll.userVoteOptionId);
    const [selectedOptionId, setSelectedOptionId] = useState<string | undefined>(poll.userVoteOptionId);
    const [pendingOptionId, setPendingOptionId] = useState<string | null>(null);
    const [optimisticCounts, setOptimisticCounts] = useState<Record<string, number>>({});

    const getOptionVotes = (optionUuid: string, fallback = 0) => optimisticCounts[optionUuid] ?? fallback;
    const totalVotes = poll.options.reduce((sum, opt) => sum + getOptionVotes(opt.uuid, opt.voteCount || 0), 0);
    const isExpired = new Date(poll.expiresAt) < new Date();

    useEffect(() => {
        setVoted(!!poll.userVoteOptionId);
        setSelectedOptionId(poll.userVoteOptionId);
        setOptimisticCounts({});
    }, [poll.userVoteOptionId]);

    const handleVote = async (optionUuid: string) => {
        if (isExpired || pendingOptionId || selectedOptionId === optionUuid) return;
        const previousSelected = selectedOptionId;
        const previousVoted = voted;
        const previousCounts = optimisticCounts;

        setVoted(true);
        setSelectedOptionId(optionUuid);
        setPendingOptionId(optionUuid);
        setOptimisticCounts((counts) => {
            const nextCounts = { ...counts };
            if (previousSelected) {
                const previousBase = getOptionVotes(previousSelected, poll.options.find((option) => option.uuid === previousSelected)?.voteCount || 0);
                nextCounts[previousSelected] = Math.max(0, previousBase - 1);
            }
            const currentBase = getOptionVotes(optionUuid, poll.options.find((option) => option.uuid === optionUuid)?.voteCount || 0);
            nextCounts[optionUuid] = currentBase + 1;
            return nextCounts;
        });

        try {
            await onVote?.(optionUuid);
        } catch {
            setSelectedOptionId(previousSelected);
            setVoted(previousVoted);
            setOptimisticCounts(previousCounts);
        } finally {
            setPendingOptionId(null);
        }
    };

    return (
        <div className="my-4 space-y-2.5">
            {poll.options.map((option) => {
                const optionVotes = getOptionVotes(option.uuid, option.voteCount || 0);
                const percentage = totalVotes > 0 ? Math.round((optionVotes / totalVotes) * 100) : 0;
                const isUserChoice = selectedOptionId === option.uuid;

                return (
                    <button
                        key={option.uuid}
                        disabled={isExpired || Boolean(pendingOptionId) || isUserChoice}
                        onClick={() => handleVote(option.uuid)}
                        className={`relative w-full group overflow-hidden rounded-[8px] border transition-all duration-300 ${isUserChoice
                            ? 'border-[var(--text-primary)] bg-[var(--bg-primary)]'
                            : 'border-[var(--border-primary)] hover:border-[var(--text-muted)] bg-[var(--bg-secondary)]'
                            }`}
                    >
                        {(voted || isExpired) && (
                            <div
                                className={`absolute inset-y-0 left-0 transition-all duration-1000 ease-out ${isUserChoice
                                    ? 'bg-[var(--text-primary)]/20'
                                    : 'bg-[var(--text-primary)]/10'
                                    }`}
                                style={{ width: `${percentage}%` }}
                            />
                        )}

                        <div className="relative px-4 py-3.5 flex items-center justify-between text-[15px]">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span className={`font-bold truncate ${isUserChoice ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                                    {option.optionText}
                                </span>
                                {isUserChoice && (
                                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                                )}
                            </div>
                            {(voted || isExpired) && (
                                <span className={`font-bold tabular-nums transition-all tracking-tight ${isUserChoice ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>
                                    {percentage}%
                                </span>
                            )}
                        </div>
                    </button>
                );
            })}

            <div className="flex items-center gap-2 text-[14px] text-zinc-400 px-1 font-bold transition-colors tracking-tight">
                <span>{totalVotes.toLocaleString()} {t('poll.votes')}</span>
                <span className="text-zinc-600">/</span>
                <span className={isExpired ? 'text-zinc-500' : 'text-blue-400/80'}>
                    {isExpired
                        ? t('poll.finished')
                        : `${t('poll.left')} ${formatDistanceToNow(new Date(poll.expiresAt), { locale: enUS })}`}
                </span>
            </div>
        </div>
    );
};

export default PollDisplay;
