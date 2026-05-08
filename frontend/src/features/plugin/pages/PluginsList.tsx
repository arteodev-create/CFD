import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { DownloadSimple, MagnifyingGlass, SealCheck } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Button, ConfirmModal, Icons } from '@shared/ui';
import { pluginApi } from '@features/plugin/api';
import { queryKeys } from '@shared/lib';
import type { Plugin } from '@features/plugin/model';
import { useAuthStore, useSocket } from '@entities/session/model';

interface PluginsListHeaderOptions {
    title: React.ReactNode;
    showBackButton?: boolean;
}

const PluginsList: React.FC<{
    renderHeader?: (options: PluginsListHeaderOptions) => React.ReactNode;
}> = ({ renderHeader }) => {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const socket = useSocket();
    const token = useAuthStore((state) => state.token);
    const hasAccessToken = Boolean(token);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeTab, setActiveTab] = useState('all');
    const [processingId, setProcessingId] = useState<string | null>(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [pluginToDelete, setPluginToDelete] = useState<Plugin | null>(null);
    const realtimeTimerRef = useRef<number | null>(null);
    const getPluginStorePath = (plugin: Plugin) => {
        const fallbackSlug = plugin.name
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/[^a-z0-9\s-]/g, '')
            .trim()
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-');
        return `/plugins/${plugin.slug || fallbackSlug || plugin.uuid}`;
    };

    const { data: publicResponse, isLoading: isPublicLoading, isFetching: isPublicFetching } = useQuery({
        queryKey: queryKeys.pluginsPublic,
        queryFn: () => pluginApi.getPublicPlugins(),
        retry: false,
        staleTime: 1000 * 60 * 10,
        placeholderData: keepPreviousData,
    });

    const { data: myResponse, isFetched: hasLoadedMyPlugins, isLoading: isMyLoading, isFetching: isMyFetching } = useQuery({
        queryKey: queryKeys.pluginsMy,
        queryFn: () => pluginApi.getMyPlugins(),
        enabled: hasAccessToken,
        retry: false,
        staleTime: 1000 * 60 * 5,
        placeholderData: keepPreviousData,
    });

    const extractPlugins = (response?: unknown): Plugin[] => {
        const payload = response as { data?: unknown; plugins?: Plugin[] } | undefined;
        if (!payload) return [];
        if (Array.isArray(payload.data)) return payload.data;
        if (payload.data && typeof payload.data === 'object' && 'plugins' in payload.data) {
            return (payload.data as { plugins?: Plugin[] }).plugins || [];
        }
        return payload.plugins || [];
    };

    const publicPlugins = extractPlugins(publicResponse);
    const myPlugins = hasAccessToken ? extractPlugins(myResponse) : [];
    const getPluginSource = (plugin?: Plugin | null) => {
        if (!plugin) return undefined;
        const attachedSource = plugin.sourcePlugin || plugin.source_plugin;
        if (attachedSource) return attachedSource;
        return publicPlugins.find((publicPlugin) =>
            publicPlugin.uuid === plugin.installedFromId ||
            publicPlugin.uuid === plugin.installed_from_id ||
            publicPlugin.name === plugin.name ||
            (!!publicPlugin.code && !!plugin.code && publicPlugin.code === plugin.code)
        );
    };
    const isPluginInstalled = (plugin: Plugin) => myPlugins.some((mine) =>
        mine.installedFromId === plugin.uuid ||
        mine.installed_from_id === plugin.uuid ||
        mine.uuid === plugin.uuid ||
        mine.name === plugin.name ||
        (!!mine.code && !!plugin.code && mine.code === plugin.code)
    );
    const isDownloadedPlugin = (plugin?: Plugin | null) => Boolean(plugin?.installedFromId || plugin?.installed_from_id);
    const isInstalledClone = (plugin: Plugin) => isDownloadedPlugin(plugin);
    const myOwnedPlugins = myPlugins.filter((plugin) => !isInstalledClone(plugin));
    const installedPlugins = myPlugins.filter((plugin) => {
        const source = getPluginSource(plugin);
        return isInstalledClone(plugin) || Boolean(source);
    });
    const canResolveInstalledPlugins = !hasAccessToken || hasLoadedMyPlugins;
    const publicUninstalledPlugins = canResolveInstalledPlugins
        ? publicPlugins.filter((plugin) => !isPluginInstalled(plugin))
        : [];
    const displayPlugins = activeTab === 'all'
        ? publicUninstalledPlugins
        : activeTab === 'installed'
            ? installedPlugins
            : myOwnedPlugins;
    const hasSearch = searchQuery.trim().length > 0;
    const pluginStats = [
        { label: 'Available', value: publicUninstalledPlugins.length },
        { label: 'Downloaded', value: installedPlugins.length },
        { label: 'Created', value: myOwnedPlugins.length },
    ];
    const filteredPlugins = displayPlugins.filter((plugin) =>
        plugin.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        plugin.category?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        plugin.description?.toLowerCase().includes(searchQuery.toLowerCase())
    );
    const isResolvingPlugins = isPublicLoading || isPublicFetching || (hasAccessToken && (!hasLoadedMyPlugins || isMyLoading || isMyFetching));
    const shouldShowLoadingState = isResolvingPlugins && filteredPlugins.length === 0 && !hasSearch;

    const updatePluginListCache = useCallback((updater: (plugins: Plugin[]) => Plugin[]) => {
        queryClient.setQueryData(queryKeys.pluginsMy, (old: any) => {
            if (!old) return old;
            if (Array.isArray(old.data)) return { ...old, data: updater(old.data) };
            if (Array.isArray(old.data?.plugins)) {
                return { ...old, data: { ...old.data, plugins: updater(old.data.plugins) } };
            }
            if (Array.isArray(old.plugins)) return { ...old, plugins: updater(old.plugins) };
            return old;
        });
    }, [queryClient]);

    const addPluginToLibraryNow = useCallback((plugin: Plugin) => {
        updatePluginListCache((plugins) => {
            if (plugins.some((item) =>
                item.uuid === plugin.uuid ||
                item.installedFromId === plugin.uuid ||
                item.installed_from_id === plugin.uuid ||
                item.name === plugin.name
            )) {
                return plugins;
            }

            const optimisticPlugin = {
                ...plugin,
                uuid: `optimistic-${plugin.uuid}`,
                installedFromId: plugin.uuid,
                installed_from_id: plugin.uuid,
                isPublic: false,
                is_public: false,
                sourcePlugin: plugin,
                source_plugin: plugin
            };
            return [optimisticPlugin, ...plugins];
        });
    }, [updatePluginListCache]);

    const removePluginFromLibraryNow = useCallback((plugin: Plugin) => {
        updatePluginListCache((plugins) => plugins.filter((item) => item.uuid !== plugin.uuid));
    }, [updatePluginListCache]);

    const invalidatePlugins = useCallback(async () => {
        await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.plugins }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pluginsMy }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pluginsPublic }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithms }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithmsMy }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithmsPublic }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithmActive }),
        ]);
    }, [queryClient]);

    useEffect(() => {
        if (!socket) return;

        const handleRealtimeUpdate = () => {
            if (realtimeTimerRef.current) {
                window.clearTimeout(realtimeTimerRef.current);
            }
            realtimeTimerRef.current = window.setTimeout(() => {
                invalidatePlugins();
                realtimeTimerRef.current = null;
            }, 300);
        };

        socket.on('PLUGIN_UPDATED', handleRealtimeUpdate);
        socket.on('plugin_updated', handleRealtimeUpdate);
        socket.on('FEED_UPDATED', handleRealtimeUpdate);
        socket.on('ALGORITHM_UPDATED', handleRealtimeUpdate);

        return () => {
            socket.off('PLUGIN_UPDATED', handleRealtimeUpdate);
            socket.off('plugin_updated', handleRealtimeUpdate);
            socket.off('FEED_UPDATED', handleRealtimeUpdate);
            socket.off('ALGORITHM_UPDATED', handleRealtimeUpdate);
            if (realtimeTimerRef.current) {
                window.clearTimeout(realtimeTimerRef.current);
                realtimeTimerRef.current = null;
            }
        };
    }, [invalidatePlugins, socket]);

    const downloadToLibrary = async (plugin: Plugin) => {
        const previousMy = queryClient.getQueryData(queryKeys.pluginsMy);
        addPluginToLibraryNow(plugin);
        setProcessingId(plugin.uuid);
        try {
            await pluginApi.installPlugin(plugin.uuid);
            void invalidatePlugins();
            toast.success('Downloaded to your Library');
        } catch {
            queryClient.setQueryData(queryKeys.pluginsMy, previousMy);
            toast.error('Unable to download plugin');
        } finally {
            setProcessingId(null);
        }
    };

    const exportPluginSource = async (plugin: Plugin) => {
        setProcessingId(plugin.uuid);
        try {
            await pluginApi.downloadPlugin(plugin.uuid);
            toast.success('Source export started');
        } catch {
            toast.error('Unable to export plugin source');
        } finally {
            setProcessingId(null);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!pluginToDelete) return;
        const previousMy = queryClient.getQueryData(queryKeys.pluginsMy);
        removePluginFromLibraryNow(pluginToDelete);
        setIsDeleteModalOpen(false);
        setProcessingId(pluginToDelete.uuid);
        try {
            await pluginApi.deletePlugin(pluginToDelete.uuid);
            void invalidatePlugins();
            toast.success(isDownloadedPlugin(pluginToDelete) ? 'Removed from Library' : 'Plugin deleted');
        } catch {
            queryClient.setQueryData(queryKeys.pluginsMy, previousMy);
            toast.error('Unable to delete plugin');
        } finally {
            setProcessingId(null);
            setPluginToDelete(null);
        }
    };

    return (
        <>
            <div className="min-h-full bg-white text-[#0f1419]">
                {renderHeader?.({ title: 'Plugins', showBackButton: false })}

                <section className="border-b border-[#eff3f4] px-4 py-5">
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <h2 className="text-[28px] font-black leading-tight">Plugin Library</h2>
                            <p className="mt-2 max-w-[520px] text-[15px] font-medium leading-relaxed text-[#536471]">
                                Download reusable ranking blocks, inspect their source, and attach them to feeds in Studio.
                            </p>
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:min-w-[330px]">
                            {pluginStats.map((stat) => (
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
                                placeholder="Search plugin blocks"
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                className="h-11 w-full rounded-full bg-[#eff3f4] pl-11 pr-4 text-[15px] font-medium text-[#0f1419] outline-none placeholder:text-[#536471] focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                            />
                        </div>
                        <div className="grid h-11 shrink-0 grid-cols-3 rounded-full bg-[#eff3f4] p-1">
                            {[
                                { id: 'all', label: 'Library' },
                                { id: 'my', label: 'Created' },
                                { id: 'installed', label: 'Downloaded' }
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
                            onClick={() => navigate('/plugins/studio/new')}
                            className="h-11 rounded-full bg-[#0f1419] px-5 text-[14px] font-bold text-white hover:bg-[#272c30]"
                        >
                            Create plugin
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
                                        <div className="hidden h-9 w-36 rounded-full bg-[#eff3f4] sm:block" />
                                    </div>
                                ))}
                            </div>
                        ) : filteredPlugins.length === 0 ? (
                            <div className="flex min-h-[420px] flex-col items-center justify-center px-8 text-center">
                                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
                                    <Icons.Books size={30} weight="bold" />
                                </div>
                                <h3 className="mt-5 text-[24px] font-black">
                                    {hasSearch
                                        ? 'No matching plugins'
                                        : activeTab === 'installed'
                                        ? 'No downloaded plugins'
                                        : activeTab === 'my'
                                            ? 'No created plugins'
                                            : 'No public plugins available'}
                                </h3>
                                <p className="mt-2 max-w-[340px] text-[15px] font-medium leading-relaxed text-[#536471]">
                                    {hasSearch
                                        ? 'Clear search or try another plugin name, category, or description.'
                                        : activeTab === 'installed'
                                        ? 'Download plugins from the Library so their blocks appear in Feed Studio.'
                                        : activeTab === 'my'
                                            ? 'Create your first plugin in Studio, then publish it when it is ready.'
                                            : 'You have downloaded every public plugin here. Check Downloaded to manage your Library.'}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => hasSearch ? setSearchQuery('') : navigate('/plugins/studio/new')}
                                    className="mt-6 h-10 rounded-full bg-[#0f1419] px-5 text-[14px] font-bold text-white"
                                >
                                    {hasSearch ? 'Clear search' : 'Open Studio'}
                                </button>
                            </div>
                        ) : (
                            <div className="flex flex-col gap-3">
                                {filteredPlugins.map((plugin) => {
                                    const sourcePlugin = getPluginSource(plugin);
                                    const displayAuthor = sourcePlugin?.author || plugin.author;
                                    const displayAuthorName = displayAuthor?.username || 'arteo';
                                    const isDisplayDownloadedCopy = isDownloadedPlugin(plugin);
                                    const isDisplayVerified = Boolean(displayAuthor?.isVerified || displayAuthor?.is_verified);

                                    return (
                                    <motion.div
                                        key={plugin.uuid}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.98 }}
                                        className="group relative flex cursor-pointer flex-col gap-4 rounded-[8px] border border-[#eff3f4] bg-white p-4 transition-colors hover:bg-[#f7f9f9] active:scale-[0.995] sm:flex-row sm:items-start"
                                        onClick={() => navigate(getPluginStorePath(plugin))}
                                    >
                                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0f1419] text-white">
                                            <Icons.Books size={23} weight="bold" />
                                        </div>
                                        <div className="min-w-0 flex-1 py-0.5">
                                            <div className="mb-0.5 flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 overflow-hidden">
                                                    <h3 className="truncate text-[17px] font-black">{plugin.name}</h3>
                                                    {isDisplayVerified && <SealCheck size={14} weight="fill" className="shrink-0" />}
                                                </div>
                                                <Icons.CaretRight size={14} weight="bold" className="text-[#536471] transition-transform group-hover:translate-x-1" />
                                            </div>
                                            <div className="mb-2 flex items-center gap-2">
                                                <span className="text-[13px] font-medium text-[#536471]">By @{displayAuthorName}</span>
                                                <span className="h-1 w-1 rounded-full bg-[#cfd9de]" />
                                                <span className="text-[13px] font-medium text-[#536471]">v{plugin.version || '1.0.0'}</span>
                                            </div>
                                            <div className="mb-2 flex flex-wrap gap-2">
                                                <span className="rounded-full bg-[#eff3f4] px-2.5 py-1 text-[11px] font-bold text-[#536471]">
                                                    {isDisplayDownloadedCopy ? 'Downloaded copy' : (plugin.isPublic || plugin.is_public) ? 'Public' : 'Private'}
                                                </span>
                                                {isPluginInstalled(plugin) && (
                                                    <span className="rounded-full bg-[#eff3f4] px-2.5 py-1 text-[11px] font-bold text-[#536471]">
                                                        In Library
                                                    </span>
                                                )}
                                            </div>
                                            {plugin.description && (
                                                <p className="line-clamp-2 text-[14px] font-medium leading-relaxed text-[#536471]">
                                                    {plugin.description}
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:ml-2 sm:self-start" onClick={(event) => event.stopPropagation()}>
                                            <Button
                                                variant="secondary"
                                                onClick={() => exportPluginSource(plugin)}
                                                disabled={processingId === plugin.uuid}
                                                className="h-9 rounded-full px-3 text-[11px] font-bold"
                                            >
                                                <Icons.FileText size={14} weight="bold" />
                                                Export source
                                            </Button>
                                            {activeTab === 'all' ? (
                                                <Button
                                                    onClick={() => downloadToLibrary(plugin)}
                                                    disabled={processingId === plugin.uuid}
                                                    className="h-9 rounded-full bg-[#0f1419] px-3 text-[11px] font-bold text-white"
                                                >
                                                    <DownloadSimple size={14} weight="bold" />
                                                    Download to Library
                                                </Button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setPluginToDelete(plugin);
                                                        setIsDeleteModalOpen(true);
                                                    }}
                                                    disabled={processingId === plugin.uuid}
                                                    className="inline-flex h-9 items-center justify-center rounded-full border border-[#f4212e] bg-white px-3 text-[11px] font-black text-[#f4212e] transition-colors hover:bg-[#fff1f3] disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    {activeTab === 'installed' ? 'Remove' : 'Delete'}
                                                </button>
                                            )}
                                        </div>
                                    </motion.div>
                                    );
                                })}
                            </div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                title={isDownloadedPlugin(pluginToDelete) ? 'Remove plugin?' : 'Delete plugin?'}
                description={isDownloadedPlugin(pluginToDelete)
                    ? 'This removes the downloaded copy from your Library.'
                    : 'This permanently deletes your plugin.'}
                actions={[
                    { label: isDownloadedPlugin(pluginToDelete) ? 'Remove from Library' : 'Delete plugin', variant: 'danger', onClick: handleDeleteConfirm },
                    { label: 'Cancel', variant: 'cancel', onClick: () => setIsDeleteModalOpen(false) },
                ]}
            />
        </>
    );
};

export default PluginsList;
