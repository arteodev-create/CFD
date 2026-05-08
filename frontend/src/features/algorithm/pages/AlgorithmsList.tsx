import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { MagnifyingGlass, SealCheck } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Button, ConfirmModal, Icons } from '@shared/ui';
import { algorithmApi } from '@features/algorithm/api';
import { queryKeys } from '@shared/lib';
import { useAuthStore, useSocket } from '@entities/session/model';

interface AlgorithmsListHeaderOptions {
    title: React.ReactNode;
    showBackButton?: boolean;
}

const AlgorithmsList: React.FC<{
    renderHeader?: (options: AlgorithmsListHeaderOptions) => React.ReactNode;
}> = ({ renderHeader }) => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const socket = useSocket();
    const token = useAuthStore((state) => state.token);
    const hasAccessToken = Boolean(token);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTab, setActiveTab] = useState('all');
    const [processingId, setProcessingId] = useState<string | null>(null);
    const [isLimitModalOpen, setIsLimitModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [algoToDelete, setAlgoToDelete] = useState<any>(null);
    const [pendingAlgo, setPendingAlgo] = useState<any>(null);
    const realtimeTimerRef = useRef<number | null>(null);

    const { data: publicResponse, isLoading: isPublicLoading, isFetching: isPublicFetching } = useQuery({
        queryKey: queryKeys.algorithmsPublic,
        queryFn: () => algorithmApi.getPublicAlgorithms(),
        staleTime: 1000 * 60 * 10,
        placeholderData: keepPreviousData,
    });

    const { data: myResponse, isFetched: hasLoadedMyAlgos, isLoading: isMyLoading, isFetching: isMyFetching } = useQuery({
        queryKey: queryKeys.algorithmsMy,
        queryFn: () => algorithmApi.getAllAlgorithms(),
        enabled: hasAccessToken,
        staleTime: 1000 * 60 * 5,
        placeholderData: keepPreviousData,
    });

    const { data: activeResponse, isLoading: isActiveLoading, isFetching: isActiveFetching } = useQuery({
        queryKey: queryKeys.algorithmActive,
        queryFn: () => algorithmApi.getActiveAlgorithm(),
        enabled: hasAccessToken,
        retry: false,
        staleTime: 1000 * 60 * 5,
        placeholderData: keepPreviousData,
    });

    const extractAlgos = (response: any) => {
        if (!response) return [];
        return response.data?.algorithms || response.algorithms || (Array.isArray(response.data) ? response.data : []);
    };

    const extractAlgo = (response: any) => {
        if (!response) return null;
        return response.data?.algorithm || response.algorithm || response.data || null;
    };

    const publicAlgos = extractAlgos(publicResponse);
    const myAlgos = hasAccessToken ? extractAlgos(myResponse) : [];
    const activeFallbackAlgo = hasAccessToken ? extractAlgo(activeResponse) : null;
    const getCanonicalAlgorithmKey = (algo: any) => String(algo.installedFromId || algo.name || algo.uuid || '').toLowerCase();
    const shouldPreferAlgorithm = (candidate: any, current: any) => {
        if (!current) return true;
        if (Boolean(candidate.isActive) !== Boolean(current.isActive)) return Boolean(candidate.isActive);
        if (Boolean(candidate.isPinned) !== Boolean(current.isPinned)) return Boolean(candidate.isPinned);
        return new Date(candidate.updatedAt || candidate.createdAt || 0).getTime() >
            new Date(current.updatedAt || current.createdAt || 0).getTime();
    };
    const myUniqueAlgos = Array.from(
        myAlgos.reduce((map: Map<string, any>, algo: any) => {
            const key = getCanonicalAlgorithmKey(algo);
            const current = map.get(key);
            if (shouldPreferAlgorithm(algo, current)) map.set(key, algo);
            return map;
        }, new Map<string, any>()).values()
    );
    const currentPins = myUniqueAlgos.filter((a: any) => a.isPinned).sort((a: any, b: any) => a.pinOrder - b.pinOrder);
    const isDownloadedAlgorithm = (algo: any) => Boolean(algo?.installedFromId || algo?.installed_from_id);
    const findInstalledRecord = (algo: any) => myUniqueAlgos.find((mine: any) =>
        mine.installedFromId === algo.uuid || mine.uuid === algo.uuid || mine.name === algo.name
    );
    const isInstalled = (algo: any) => Boolean(findInstalledRecord(algo));
    const isAlgoActive = (algo: any) => Boolean(algo?.isActive || algo?.is_active);
    const isAlgoPinned = (algo: any) => Boolean(algo?.isPinned || algo?.is_pinned);
    const canResolveInstalledAlgos = !hasAccessToken || hasLoadedMyAlgos;
    const publicUninstalledAlgos = canResolveInstalledAlgos
        ? publicAlgos.filter((algo: any) => !isInstalled(algo))
        : [];
    const activeAlgos = myUniqueAlgos.filter((algo: any) => isAlgoActive(algo));
    const activeDisplayAlgos = activeAlgos.length > 0
        ? activeAlgos
        : activeFallbackAlgo
            ? [activeFallbackAlgo]
            : [];
    const getAlgorithmPath = (algo: any) => {
        const fallbackSlug = String(algo.name || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '');
        return `/algorithms/${algo.slug || fallbackSlug || algo.uuid}`;
    };

    const algorithms = activeTab === 'all'
        ? publicUninstalledAlgos
        : activeTab === 'active'
            ? activeDisplayAlgos
            : myUniqueAlgos;
    const hasSearch = searchQuery.trim().length > 0;
    const feedStats = [
        { label: 'Available', value: publicUninstalledAlgos.length },
        { label: 'Downloaded', value: myUniqueAlgos.length },
        { label: 'Pinned Home', value: currentPins.length },
    ];

    const filteredAlgorithms = algorithms.filter((algo: any) =>
        algo.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        algo.category?.toLowerCase().includes(searchQuery.toLowerCase())
    );
    const isResolvingFeeds = isPublicLoading || isPublicFetching || (hasAccessToken && (
        !hasLoadedMyAlgos ||
        isMyLoading ||
        isMyFetching ||
        isActiveLoading ||
        isActiveFetching
    ));
    const shouldShowLoadingState = isResolvingFeeds && filteredAlgorithms.length === 0 && !hasSearch;

    const updateAlgorithmListCache = useCallback((updater: (algos: any[]) => any[]) => {
        queryClient.setQueryData(queryKeys.algorithmsMy, (old: any) => {
            if (!old) return old;
            if (Array.isArray(old.data)) return { ...old, data: updater(old.data) };
            if (Array.isArray(old.data?.algorithms)) {
                return { ...old, data: { ...old.data, algorithms: updater(old.data.algorithms) } };
            }
            if (Array.isArray(old.algorithms)) return { ...old, algorithms: updater(old.algorithms) };
            return old;
        });
    }, [queryClient]);

    const markAlgorithmActiveNow = useCallback((algo: any) => {
        updateAlgorithmListCache((list) => list.map((item: any) => ({
            ...item,
            isActive: item.uuid === algo.uuid,
            is_active: item.uuid === algo.uuid
        })));
        queryClient.setQueryData(queryKeys.algorithmActive, (old: any) => {
            if (!old) return { success: true, data: algo };
            return old.data?.algorithm
                ? { ...old, data: { ...old.data, algorithm: { ...algo, isActive: true, is_active: true } } }
                : { ...old, data: { ...(old.data || {}), ...algo, isActive: true, is_active: true } };
        });
    }, [queryClient, updateAlgorithmListCache]);

    const markAlgorithmPinnedNow = useCallback((algo: any, pinned: boolean) => {
        const nextPinOrder = pinned ? Math.max(1, currentPins.length + 1) : 0;
        updateAlgorithmListCache((list) => list.map((item: any) => (
            item.uuid === algo.uuid
                ? { ...item, isPinned: pinned, is_pinned: pinned, pinOrder: nextPinOrder, pin_order: nextPinOrder }
                : item
        )));
    }, [currentPins.length, updateAlgorithmListCache]);

    const invalidateAlgorithms = useCallback(async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithms }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithmsMy }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithmsPublic }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithmActive }),
            queryClient.invalidateQueries({ queryKey: queryKeys.plugins }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pluginsMy }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pluginsPublic }),
        ]);
    }, [queryClient]);

    useEffect(() => {
        if (!socket) return;

        const handleRealtimeUpdate = () => {
            if (realtimeTimerRef.current) {
                window.clearTimeout(realtimeTimerRef.current);
            }
            realtimeTimerRef.current = window.setTimeout(() => {
                invalidateAlgorithms();
                realtimeTimerRef.current = null;
            }, 300);
        };

        socket.on('FEED_UPDATED', handleRealtimeUpdate);
        socket.on('ALGORITHM_UPDATED', handleRealtimeUpdate);
        socket.on('ALGO_ACTIVATED', handleRealtimeUpdate);
        socket.on('PLUGIN_UPDATED', handleRealtimeUpdate);

        return () => {
            socket.off('FEED_UPDATED', handleRealtimeUpdate);
            socket.off('ALGORITHM_UPDATED', handleRealtimeUpdate);
            socket.off('ALGO_ACTIVATED', handleRealtimeUpdate);
            socket.off('PLUGIN_UPDATED', handleRealtimeUpdate);
            if (realtimeTimerRef.current) {
                window.clearTimeout(realtimeTimerRef.current);
                realtimeTimerRef.current = null;
            }
        };
    }, [invalidateAlgorithms, socket]);

    const notifyDownloadResult = (response: any) => {
        const downloadedDependencies = response?.meta?.downloadedDependencies || [];
        const dependencySummary = response?.meta?.dependencySummary;
        if (downloadedDependencies.length > 0) {
            const names = downloadedDependencies.map((dependency: any) => dependency.name).filter(Boolean).join(', ');
            toast.success(`Downloaded feed with required plugin${downloadedDependencies.length > 1 ? 's' : ''}: ${names}`);
            return;
        }
        if (dependencySummary?.total > 0) {
            toast.success('Downloaded feed. Required plugins were already in your Library.');
            return;
        }
        toast.success('Downloaded feed to your Library.');
    };

    const handleDeleteConfirm = async () => {
        if (!algoToDelete) return;
        setProcessingId(algoToDelete.uuid);
        try {
            await algorithmApi.deleteAlgorithm(algoToDelete.uuid);
            await invalidateAlgorithms();
        } finally {
            setProcessingId(null);
            setAlgoToDelete(null);
        }
    };

    const handlePin = async (algo: any) => {
        if (currentPins.length >= 3 && !isAlgoPinned(algo)) {
            setPendingAlgo(algo);
            setIsLimitModalOpen(true);
            return;
        }
        const previousMy = queryClient.getQueryData(queryKeys.algorithmsMy);
        markAlgorithmPinnedNow(algo, true);
        setProcessingId(algo.uuid);
        try {
            await algorithmApi.pinAlgorithm(algo.uuid);
            void invalidateAlgorithms();
        } catch (err: any) {
            queryClient.setQueryData(queryKeys.algorithmsMy, previousMy);
            const errorData = err.response?.data;
            const msg = typeof errorData === 'string'
                ? errorData
                : (errorData?.error || errorData?.message || err.message || '');
            const errorString = typeof msg === 'object' ? JSON.stringify(msg) : String(msg);
            if (errorString.includes('maximum 3')) {
                setPendingAlgo(algo);
                setIsLimitModalOpen(true);
            }
        } finally {
            setProcessingId(null);
        }
    };

    const handleUnpin = async (uuid: string) => {
        const previousMy = queryClient.getQueryData(queryKeys.algorithmsMy);
        updateAlgorithmListCache((list) => list.map((item: any) => (
            item.uuid === uuid
                ? { ...item, isPinned: false, is_pinned: false, pinOrder: 0, pin_order: 0 }
                : item
        )));
        setProcessingId(uuid);
        try {
            await algorithmApi.unpinAlgorithm(uuid);
            void invalidateAlgorithms();
        } catch {
            queryClient.setQueryData(queryKeys.algorithmsMy, previousMy);
        } finally {
            setProcessingId(null);
        }
    };

    const handleActivate = async (algo: any) => {
        const previousMy = queryClient.getQueryData(queryKeys.algorithmsMy);
        const previousActive = queryClient.getQueryData(queryKeys.algorithmActive);
        markAlgorithmActiveNow(algo);
        setProcessingId(algo.uuid);
        try {
            await algorithmApi.setActiveAlgorithm(algo.uuid);
            void invalidateAlgorithms();
            void queryClient.invalidateQueries({ queryKey: queryKeys.feed });
        } catch {
            queryClient.setQueryData(queryKeys.algorithmsMy, previousMy);
            queryClient.setQueryData(queryKeys.algorithmActive, previousActive);
            toast.error('Unable to switch feed.');
        } finally {
            setProcessingId(null);
        }
    };

    const handleDownload = async (algo: any) => {
        setProcessingId(algo.uuid);
        try {
            const response = await algorithmApi.installAlgorithm(algo.uuid);
            notifyDownloadResult(response);
            await invalidateAlgorithms();
        } catch {
            toast.error('Unable to download feed.');
        } finally {
            setProcessingId(null);
        }
    };

    const handleReplacePin = async (oldAlgoId: string) => {
        if (!pendingAlgo) return;
        setProcessingId(pendingAlgo.uuid);
        setIsLimitModalOpen(false);
        try {
            await algorithmApi.unpinAlgorithm(oldAlgoId);
            await algorithmApi.pinAlgorithm(pendingAlgo.uuid);
            await invalidateAlgorithms();
        } finally {
            setProcessingId(null);
            setPendingAlgo(null);
        }
    };

    return (
        <>
            <div className="min-h-full bg-white text-[#0f1419]">
                {renderHeader?.({ title: 'Feeds', showBackButton: false })}

                <section className="border-b border-[#eff3f4] px-4 py-5">
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <h2 className="text-[28px] font-black leading-tight">Feed Library</h2>
                            <p className="mt-2 max-w-[520px] text-[15px] font-medium leading-relaxed text-[#536471]">
                                Download public feeds, choose the one Home uses, and pin up to three shortcuts for fast switching.
                            </p>
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:min-w-[330px]">
                            {feedStats.map((stat) => (
                                <div key={stat.label} className="rounded-[8px] border border-[#eff3f4] bg-[#f7f9f9] px-3 py-2">
                                    <div className="text-[18px] font-black leading-tight text-[#0f1419]">{stat.value}</div>
                                    <div className="mt-0.5 truncate text-[11px] font-black uppercase text-[#536471]">{stat.label}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                <div className="sticky top-[60px] z-30 border-b border-[#eff3f4] bg-white/90 px-4 py-3 backdrop-blur-md">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="relative min-w-0 flex-1">
                            <MagnifyingGlass size={18} weight="bold" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#536471]" />
                            <input
                                type="text"
                                placeholder="Search feeds"
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                className="h-11 w-full rounded-full bg-[#eff3f4] pl-11 pr-4 text-[15px] font-medium text-[#0f1419] outline-none placeholder:text-[#536471] focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                            />
                        </div>
                        <div className="grid h-11 shrink-0 grid-cols-3 rounded-full bg-[#eff3f4] p-1">
                            {[
                                { id: 'all', label: 'Public' },
                                { id: 'my', label: 'Downloaded' },
                                { id: 'active', label: 'Using' }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`rounded-full px-5 text-[14px] font-bold transition-colors ${activeTab === tab.id ? 'bg-white text-[#0f1419] shadow-sm' : 'text-[#536471] hover:text-[#0f1419]'}`}
                                >
                                    <span className="truncate">{tab.label}</span>
                                </button>
                            ))}
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate('/algorithms/studio')}
                            className="h-11 rounded-full bg-[#0f1419] px-5 text-[14px] font-bold text-white hover:bg-[#272c30]"
                        >
                            Create feed
                        </button>
                    </div>
                </div>

                <div className="min-h-[500px] px-4 py-4">
                    <AnimatePresence mode="wait">
                        {shouldShowLoadingState ? (
                            <div className="flex flex-col gap-3">
                                {Array.from({ length: 3 }).map((_, index) => (
                                    <div key={index} className="flex animate-pulse gap-4 rounded-[8px] border border-[#eff3f4] bg-white p-4">
                                        <div className="h-12 w-12 shrink-0 rounded-full bg-[#eff3f4]" />
                                        <div className="min-w-0 flex-1 space-y-3 py-1">
                                            <div className="h-4 w-44 rounded-full bg-[#eff3f4]" />
                                            <div className="h-3 w-32 rounded-full bg-[#eff3f4]" />
                                            <div className="h-3 w-full max-w-[420px] rounded-full bg-[#eff3f4]" />
                                        </div>
                                        <div className="hidden h-9 w-32 rounded-full bg-[#eff3f4] sm:block" />
                                    </div>
                                ))}
                            </div>
                        ) : filteredAlgorithms.length === 0 ? (
                            <div className="flex min-h-[420px] flex-col items-center justify-center px-8 text-center">
                                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
                                    <Icons.Search size={30} weight="bold" />
                                </div>
                                <h3 className="mt-5 text-[24px] font-black">
                                    {hasSearch
                                        ? 'No matching feeds'
                                        : activeTab === 'all'
                                            ? 'No public feeds available'
                                            : activeTab === 'active'
                                                ? 'No feed is being used'
                                                : 'No downloaded feeds'}
                                </h3>
                                <p className="mt-2 max-w-[330px] text-[15px] font-medium leading-relaxed text-[#536471]">
                                    {hasSearch
                                        ? 'Clear search or try another feed name, category, or creator.'
                                        : activeTab === 'all'
                                            ? 'You have downloaded everything available here. Check Downloaded to manage your feeds.'
                                            : activeTab === 'active'
                                        ? 'Choose a downloaded feed and press Use now.'
                                            : 'Download a public feed or create your first custom feed in Studio.'}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => hasSearch ? setSearchQuery('') : navigate('/algorithms/studio')}
                                    className="mt-6 h-10 rounded-full bg-[#0f1419] px-5 text-[14px] font-bold text-white"
                                >
                                    {hasSearch ? 'Clear search' : 'Create feed'}
                                </button>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-3">
                                {filteredAlgorithms.map((algo: any) => {
                                    const installedRecord = findInstalledRecord(algo);
                                    const displayRecord = activeTab === 'all' ? installedRecord : algo;
                                    const isDisplayInstalled = Boolean(installedRecord);
                                    const isDisplayActive = Boolean(displayRecord && isAlgoActive(displayRecord));
                                    const isDisplayPinned = Boolean(displayRecord && isAlgoPinned(displayRecord));

                                    return (
                                    <motion.div
                                        key={algo.uuid}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.98 }}
                                        className="group relative flex cursor-pointer flex-col gap-4 rounded-[8px] border border-[#eff3f4] bg-white p-4 transition-colors hover:bg-[#f7f9f9] active:scale-[0.995] sm:flex-row sm:items-start"
                                        onClick={() => navigate(getAlgorithmPath(algo))}
                                    >
                                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0f1419] text-white">
                                            <Icons.Butterfly size={24} weight="bold" />
                                        </div>

                                        <div className="min-w-0 flex-1 py-0.5">
                                            <div className="mb-0.5 flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 overflow-hidden">
                                                    <h3 className="truncate text-[17px] font-black">{algo.name}</h3>
                                                    {(algo.user?.is_verified || algo.owner?.is_verified || algo.owner?.isVerified) && <SealCheck size={14} weight="fill" className="shrink-0" />}
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    {isDisplayActive && <span className="text-[12px] font-black text-[#0f1419]">Current</span>}
                                                    {isDisplayPinned && <span className="text-[12px] font-black text-[#536471]">Pinned</span>}
                                                    <Icons.CaretRight size={14} weight="bold" className="text-[#536471] transition-transform group-hover:translate-x-1" />
                                                </div>
                                            </div>

                                            <div className="mb-2 flex items-center gap-2">
                                                <span className="text-[13px] font-medium text-[#536471]">By @{algo.user?.username || algo.owner?.username || 'arteo'}</span>
                                                <span className="h-1 w-1 rounded-full bg-[#cfd9de]" />
                                                <span className="text-[13px] font-medium text-[#536471]">v{algo.version || '1.0.0'}</span>
                                            </div>

                                            {algo.description && (
                                                <p className="line-clamp-2 text-[14px] font-medium leading-relaxed text-[#536471]">
                                                    {algo.description}
                                                </p>
                                            )}
                                        </div>

                                        {activeTab === 'all' ? (
                                            <div className="flex shrink-0 items-center gap-2 self-end sm:ml-2 sm:self-start" onClick={(event) => event.stopPropagation()}>
                                                {isDisplayInstalled ? (
                                                    <button
                                                        type="button"
                                                        disabled
                                                        className="inline-flex h-9 items-center justify-center rounded-full bg-[#eff3f4] px-4 text-[11px] font-black text-[#536471]"
                                                    >
                                                        Downloaded
                                                    </button>
                                                ) : (
                                                    <Button
                                                        onClick={() => handleDownload(algo)}
                                                        disabled={processingId === algo.uuid}
                                                        className="h-9 rounded-full bg-[#0f1419] px-4 text-[11px] font-bold text-white"
                                                    >
                                                        Download
                                                    </Button>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:ml-2 sm:self-start">
                                                <button
                                                    type="button"
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        if (!isDisplayActive) handleActivate(algo);
                                                    }}
                                                    disabled={isDisplayActive || processingId === algo.uuid}
                                                    className={`inline-flex h-9 min-w-[74px] items-center justify-center rounded-full px-4 text-[11px] font-black transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                                                        isDisplayActive
                                                            ? 'border border-[#cfd9de] bg-white text-[#536471]'
                                                            : 'border border-[#0f1419] bg-[#0f1419] text-white hover:bg-[#272c30]'
                                                    }`}
                                                >
                                                    {isDisplayActive ? 'Current' : 'Use'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        isDisplayPinned ? handleUnpin(algo.uuid) : handlePin(algo);
                                                    }}
                                                    disabled={processingId === algo.uuid}
                                                    className={`inline-flex h-9 min-w-[58px] items-center justify-center rounded-full px-4 text-[11px] font-black transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                                                        isDisplayPinned
                                                            ? 'border border-[#cfd9de] bg-white text-[#536471] hover:bg-[#f7f9f9]'
                                                            : 'border border-[#0f1419] bg-[#0f1419] text-white hover:bg-[#272c30]'
                                                    }`}
                                                >
                                                    {isDisplayPinned ? 'Pinned' : 'Pin'}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        setAlgoToDelete(algo);
                                                        setIsDeleteModalOpen(true);
                                                    }}
                                                    disabled={processingId === algo.uuid}
                                                    className="inline-flex h-9 items-center justify-center rounded-full border border-[#f4212e] bg-white px-4 text-[11px] font-black text-[#f4212e] transition-colors hover:bg-[#fff1f3] disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    {isDownloadedAlgorithm(algo) ? 'Remove' : 'Delete'}
                                                </button>
                                            </div>
                                        )}
                                    </motion.div>
                                    );
                                })}
                            </div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            <AnimatePresence>
                {isLimitModalOpen && (
                    <div className="fixed inset-0 z-[200] flex items-center justify-center px-4">
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsLimitModalOpen(false)} className="absolute inset-0 bg-black/60" />
                        <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }} className="relative w-full max-w-[400px] rounded-[16px] border border-[#eff3f4] bg-white p-6 shadow-xl">
                            <h3 className="text-[20px] font-black">Home pin limit reached</h3>
                            <p className="mt-2 text-[14px] font-medium text-[#536471]">You already pinned 3 feeds to Home. Choose one to replace.</p>
                            <div className="mt-5 space-y-2">
                                {currentPins.map((p: any) => (
                                    <button key={p.uuid} onClick={() => handleReplacePin(p.uuid)} className="flex w-full items-center justify-between rounded-[8px] bg-[#f7f9f9] p-4 text-left hover:bg-[#eff3f4]">
                                        <span>
                                            <span className="block text-[15px] font-bold">{p.name}</span>
                                            <span className="text-[13px] font-medium text-[#536471]">Home #{p.pinOrder}</span>
                                        </span>
                                        <Icons.Arrow size={16} className="text-[#536471]" />
                                    </button>
                                ))}
                            </div>
                            <Button onClick={() => setIsLimitModalOpen(false)} className="mt-5 h-11 w-full rounded-full bg-[#eff3f4] text-[13px] font-bold text-[#0f1419]">Cancel</Button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                title={isDownloadedAlgorithm(algoToDelete) ? 'Remove feed?' : 'Delete feed?'}
                description={isDownloadedAlgorithm(algoToDelete)
                    ? 'This removes the downloaded feed from your Library.'
                    : 'This permanently deletes this feed from your library.'}
                actions={[
                    { label: isDownloadedAlgorithm(algoToDelete) ? 'Remove' : 'Confirm delete', variant: 'danger', onClick: handleDeleteConfirm },
                    { label: 'Cancel', variant: 'cancel', onClick: () => setIsDeleteModalOpen(false) },
                ]}
            />
        </>
    );
};

export default AlgorithmsList;
