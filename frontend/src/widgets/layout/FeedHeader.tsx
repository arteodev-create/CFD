import React, { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Icons } from '@shared/ui';
import { useAlgorithms } from '@features/algorithm/model/AlgorithmContext';
import { cn } from '@shared/lib';
import { postApi } from '@features/post/api';
import { queryKeys } from '@shared/lib';

const FEED_RANKING_VERSION = 'rank-v8';

interface FeedHeaderProps {
    onAlgoChange?: (algoUuid?: string) => void;
}

const FeedHeader: React.FC<FeedHeaderProps> = ({ onAlgoChange }) => {
    const {
        algorithms,
        activeAlgoUuid,
        setActiveAlgoUuid
    } = useAlgorithms();

    const [isOpen, setIsOpen] = useState(false);
    const queryClient = useQueryClient();

    const isPinnedAlgo = (algo: any) => Boolean(algo?.isPinned || algo?.is_pinned);
    const getPinOrder = (algo: any) => Number(algo?.pinOrder || algo?.pin_order) || 999;

    const activeAlgo = algorithms.find((algo: any) => algo.uuid === activeAlgoUuid)
        || algorithms.find((algo: any) => algo.isActive || algo.is_active);

    const menuAlgorithms = useMemo(() => {
        const slots = new Map<number, any>();

        algorithms.filter((algo: any) => {
            const order = getPinOrder(algo);
            return isPinnedAlgo(algo) && order >= 1 && order <= 3;
        }).forEach((algo: any) => {
            const order = getPinOrder(algo);
            const current = slots.get(order);
            const isActive = algo.uuid === activeAlgoUuid || algo.isActive || algo.is_active;
            const currentIsActive = current?.uuid === activeAlgoUuid || current?.isActive || current?.is_active;
            const isLocalCopy = Boolean(algo.installedFromId || algo.installed_from_id) || algo.isPublic === false || algo.is_public === false;
            const currentIsLocalCopy = Boolean(current?.installedFromId || current?.installed_from_id) || current?.isPublic === false || current?.is_public === false;
            const updatedAt = new Date(algo.updatedAt || algo.updated_at || algo.createdAt || algo.created_at || 0).getTime();
            const currentUpdatedAt = new Date(current?.updatedAt || current?.updated_at || current?.createdAt || current?.created_at || 0).getTime();

            if (
                !current ||
                (isActive && !currentIsActive) ||
                (!currentIsActive && isLocalCopy && !currentIsLocalCopy) ||
                (!currentIsActive && isLocalCopy === currentIsLocalCopy && updatedAt > currentUpdatedAt)
            ) {
                slots.set(order, algo);
            }
        });

        const pinnedAlgorithms = Array.from(slots.values()).sort((a: any, b: any) => {
            const aOrder = getPinOrder(a);
            const bOrder = getPinOrder(b);
            if (aOrder !== bOrder) return aOrder - bOrder;
            return String(a.name || '').localeCompare(String(b.name || ''));
        });
        if (!activeAlgo?.uuid || pinnedAlgorithms.some((algo: any) => algo.uuid === activeAlgo.uuid)) {
            return pinnedAlgorithms;
        }
        return [activeAlgo, ...pinnedAlgorithms];
    }, [activeAlgo, activeAlgoUuid, algorithms]);

    useEffect(() => {
        menuAlgorithms.forEach((algo: any) => {
            if (!algo?.uuid || algo.uuid === activeAlgoUuid) return;
            queryClient.prefetchInfiniteQuery({
                queryKey: queryKeys.feedByAlgo(`${algo.uuid}:${FEED_RANKING_VERSION}`),
                queryFn: ({ pageParam = 1 }) => postApi.getFeed({
                    page: Number(pageParam) || 1,
                    limit: 90,
                    algorithmId: algo.uuid
                }),
                initialPageParam: 1,
                getNextPageParam: () => undefined,
                staleTime: 1000 * 30
            });
        });
    }, [activeAlgoUuid, menuAlgorithms, queryClient]);

    const getAlgoIcon = (algo: any, size = 20, isActive = false) => {
        if (!algo) return <Icons.Sparkles size={size} className="text-[#536471]" />;
        const name = String(algo.name || '').toLowerCase();
        const className = isActive ? 'text-white' : 'text-[#0f1419]';

        if (name.includes('speed')) {
            return <Icons.Lightning size={size} className={className} weight="bold" />;
        }
        if (name.includes('pulse') || name.includes('trend')) {
            return <Icons.Selection size={size} className={className} weight="bold" />;
        }
        return <Icons.Butterfly size={size} className={className} weight="bold" />;
    };

    const handleOpenChange = (nextState: boolean) => setIsOpen(nextState);

    const handleSwitch = (algo: any) => {
        if (algo.uuid === activeAlgoUuid) {
            setIsOpen(false);
            return;
        }

        setIsOpen(false);
        setActiveAlgoUuid(algo.uuid);
        onAlgoChange?.(algo.uuid);
    };

    return (
        <div className="sticky top-0 z-[100] w-full border-b border-[#eff3f4] bg-white/90 backdrop-blur-md">
            <div className="relative flex min-h-[56px] w-full items-center justify-between px-4">
                <div className="min-w-0">
                    <h1 className="text-[20px] font-black leading-none text-[#0f1419]">Home</h1>
                    <p className="mt-1 truncate text-[12px] font-semibold text-[#536471]">
                        {activeAlgo?.name || 'Latest posts'}
                    </p>
                </div>

                <DropdownMenu modal={false} open={isOpen} onOpenChange={handleOpenChange}>
                    <DropdownMenuTrigger asChild>
                        <button
                            type="button"
                            className="group flex h-9 items-center justify-center gap-1 rounded-full border border-[#eff3f4] bg-white px-4 text-[14px] font-bold text-[#0f1419] transition-colors hover:bg-[#f7f9f9]"
                        >
                            <span className="max-w-[140px] truncate leading-none">
                                {activeAlgo?.name || 'Feed'}
                            </span>
                            <Icons.CaretDown
                                size={16}
                                weight="bold"
                                className={cn('text-[#0f1419] transition-transform duration-200', isOpen ? 'rotate-180' : 'rotate-0')}
                            />
                        </button>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent
                        align="end"
                        sideOffset={8}
                        className="z-[1000] w-[300px] rounded-[16px] border-[#eff3f4] bg-white p-1 shadow-xl"
                    >
                        <div className="px-4 py-3">
                            <div className="text-[15px] font-black leading-tight text-[#0f1419]">Choose feed</div>
                            <div className="mt-0.5 text-[12px] font-bold text-[#536471]">Home uses the selected algorithm.</div>
                        </div>

                        <div className="no-scrollbar max-h-[320px] overflow-y-auto">
                            {menuAlgorithms.length === 0 ? (
                                <div className="px-3 py-6 text-center text-[13px] font-medium text-[#536471]">
                                    Pin feeds to show them here
                                </div>
                            ) : (
                                menuAlgorithms.map((algo: any) => {
                                    const isActive = algo.uuid === activeAlgo?.uuid;
                                    const pinOrder = getPinOrder(algo);
                                    return (
                                        <DropdownMenuItem
                                            key={algo.uuid || algo.name}
                                            onClick={() => handleSwitch(algo)}
                                            className={cn(
                                                'flex w-full cursor-pointer items-center rounded-[12px] px-3 py-3 transition-colors active:scale-[0.99] focus:bg-[#f7f9f9]',
                                                isActive ? 'bg-[#0f1419] text-white focus:bg-[#0f1419] focus:text-white' : 'text-[#0f1419]'
                                            )}
                                        >
                                            <div className={cn(
                                                'mr-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                                                isActive ? 'bg-white/20' : 'bg-[#eff3f4]'
                                            )}>
                                                {getAlgoIcon(algo, 16, isActive)}
                                            </div>
                                            <div className="min-w-0 flex-1 text-left">
                                                <div className={cn(
                                                    'truncate text-[14px] font-bold leading-tight',
                                                    isActive ? 'text-white' : 'text-[#0f1419]'
                                                )}>
                                                    {algo.name}
                                                </div>
                                                <div className={cn(
                                                    'mt-0.5 text-[11px] font-black leading-tight',
                                                    isActive ? 'text-white/70' : 'text-[#536471]'
                                                )}>
                                                    {pinOrder === 999 ? (isActive ? 'Current feed' : 'Feed') : `Home #${pinOrder}`}
                                                </div>
                                            </div>
                                            {isActive && (
                                                <Icons.Check size={14} weight="bold" className="ml-2 text-white" />
                                            )}
                                        </DropdownMenuItem>
                                    );
                                })
                            )}
                        </div>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </div>
    );
};

export default FeedHeader;
