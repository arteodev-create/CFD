import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    CaretLeft,
    CheckCircle,
    Clock,
    CloudArrowDown,
    Gear,
    SealCheck,
    ShareNetwork,
    Tag,
    UserCircle,
} from '@phosphor-icons/react';
import { toast } from 'sonner';
import { Button, ConfirmModal, Icons, LoadingSpinner, SEO } from '@shared/ui';
import { algorithmApi } from '@features/algorithm/api';
import { useAuth } from '@entities/session/model';
import { useAlgorithms } from '@features/algorithm/model/AlgorithmContext';
import { queryKeys } from '@shared/lib';

const parseWeights = (weights: unknown) => {
    if (!weights) return {};
    if (typeof weights === 'string') {
        try {
            return JSON.parse(weights);
        } catch {
            return {};
        }
    }
    return typeof weights === 'object' ? weights as Record<string, any> : {};
};

const getPluginDependencies = (weights: Record<string, any>) => {
    const dependencies = Array.isArray(weights.pluginDependencies) ? weights.pluginDependencies : [];
    return dependencies
        .map((dependency: any) => {
            if (typeof dependency === 'string') return { pluginId: dependency };
            return dependency;
        })
        .filter(Boolean);
};

const getDependencyLabel = (dependency: any) => {
    const id = dependency.sourcePluginId || dependency.localPluginId || dependency.pluginId || dependency.uuid;
    return dependency.name || (id ? `${String(id).slice(0, 8)}...` : 'Plugin');
};

const DetailLoadingState = () => (
    <div className="px-6 py-8">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
            <div className="h-9 w-36 rounded-[8px] bg-[var(--bg-secondary)]" />
            <div className="rounded-[8px] border border-[var(--border-primary)] p-6">
                <div className="flex gap-5">
                    <div className="h-20 w-20 shrink-0 rounded-[8px] bg-[var(--bg-secondary)]" />
                    <div className="min-w-0 flex-1 space-y-3">
                        <div className="h-7 w-2/3 rounded-[8px] bg-[var(--bg-secondary)]" />
                        <div className="h-4 w-1/2 rounded-[8px] bg-[var(--bg-secondary)]" />
                        <div className="h-12 w-56 rounded-[8px] bg-[var(--bg-secondary)]" />
                    </div>
                </div>
            </div>
        </div>
    </div>
);

const AlgorithmDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { user } = useAuth();
    const { activeAlgoUuid, algorithms, refreshAlgorithms } = useAlgorithms();
    const [isProcessing, setIsProcessing] = useState(false);
    const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);

    const { data: response, isLoading, error } = useQuery({
        queryKey: queryKeys.algorithm(id),
        queryFn: () => algorithmApi.getAlgorithmById(id!),
        enabled: !!id,
    });

    const algo = response?.data || response;
    const canonicalUuid = algo?.uuid || id;
    const owner = algo?.user || algo?.owner;
    const isDownloadedCopy = Boolean(algo?.installedFromId || algo?.installed_from_id);
    const isOwner = algo?.userId === user?.uuid && !isDownloadedCopy;
    const tags = Array.isArray(algo?.tags) ? algo.tags.filter(Boolean) : [];
    const weights = parseWeights(algo?.weights);
    const pluginDependencies = getPluginDependencies(weights);
    const pipeline = algo?.pipeline;
    const pipelineSource = typeof pipeline === 'string'
        ? pipeline
        : Array.isArray(pipeline)
            ? JSON.stringify(pipeline, null, 2)
            : '';
    const ruleLines = pipelineSource
        .split('\n')
        .map((line: string) => line.trim())
        .filter((line: string) => line && !['{', '}'].includes(line));
    const visibleRules = ruleLines.slice(0, 10);
    const updatedLabel = algo?.updatedAt && !Number.isNaN(new Date(algo.updatedAt).getTime())
        ? new Date(algo.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : 'Not recorded';

    React.useEffect(() => {
        if (!algo?.slug || !id || id === algo.slug) return;
        navigate(`/algorithms/${algo.slug}`, { replace: true });
    }, [algo?.slug, id, navigate]);

    const personalRecord = algorithms.find((a: any) =>
        a.uuid === canonicalUuid || a.installedFromId === canonicalUuid || a.name === algo?.name
    );
    const isInstalled = !!personalRecord;
    const isActive = activeAlgoUuid === personalRecord?.uuid || activeAlgoUuid === canonicalUuid;

    const notifyDownloadResult = (downloadResponse: any) => {
        const downloadedDependencies = downloadResponse?.meta?.downloadedDependencies || [];
        const dependencySummary = downloadResponse?.meta?.dependencySummary;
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

    const refreshLibraryState = async () => {
        await Promise.all([
            refreshAlgorithms(),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithms }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithmsMy }),
            queryClient.invalidateQueries({ queryKey: queryKeys.algorithmsPublic }),
            queryClient.invalidateQueries({ queryKey: queryKeys.plugins }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pluginsMy }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pluginsPublic }),
            queryClient.invalidateQueries({ queryKey: queryKeys.feed }),
        ]);
    };

    const handlePrimaryAction = async () => {
        if (!canonicalUuid || isActive) return;
        setIsProcessing(true);
        try {
            if (isInstalled && personalRecord?.uuid) {
                await algorithmApi.setActiveAlgorithm(personalRecord.uuid);
                toast.success('Feed activated');
            } else {
                const downloadResponse = await algorithmApi.installAlgorithm(canonicalUuid);
                notifyDownloadResult(downloadResponse);
            }
            await refreshLibraryState();
        } catch {
            toast.error(isInstalled ? 'Unable to activate feed' : 'Unable to download feed');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleRemoveFromLibrary = async () => {
        if (!personalRecord) return;
        try {
            await algorithmApi.deleteAlgorithm(personalRecord.uuid);
            toast.success('Feed removed from your Library');
            await refreshLibraryState();
            setIsRemoveModalOpen(false);
        } catch {
            toast.error('Unable to remove feed');
        }
    };

    const handleShare = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            toast.success('Feed link copied');
        } catch {
            toast.error('Unable to copy link');
        }
    };

    if (isLoading) return <DetailLoadingState />;

    if (error || !algo) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
                <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
                    <Icons.Search size={28} weight="light" className="text-[var(--text-muted)]" />
                </div>
                <h1 className="text-[26px] font-black text-[var(--text-primary)]">Feed not found</h1>
                <p className="mt-3 max-w-md text-[14px] font-medium leading-relaxed text-[var(--text-muted)]">
                    This feed may have been removed or you may not have access.
                </p>
                <Button className="mt-7" onClick={() => navigate('/algorithms')}>
                    Back to Feed Library
                </Button>
            </div>
        );
    }

    return (
        <>
            <SEO
                title={algo.name}
                description={algo.description || `${algo.name} feed on Arteo.`}
                keywords={['Arteo', 'feed', 'algorithm', ...tags].join(', ')}
                type="article"
                noIndex
            />

            <article className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8">
                <button
                    onClick={() => navigate('/algorithms')}
                    className="flex w-fit items-center gap-2 rounded-[8px] px-1 py-2 text-[14px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                    <CaretLeft size={18} weight="bold" />
                    Feed Library
                </button>

                <section className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-primary)] p-6 md:p-8">
                    <div className="grid gap-8 md:grid-cols-[1fr_280px]">
                        <div className="min-w-0">
                            <div className="mb-6 flex items-start gap-5">
                                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
                                    <Icons.Butterfly size={38} weight="light" className="text-[var(--text-primary)]" />
                                </div>
                                <div className="min-w-0">
                                    <div className="mb-3 flex flex-wrap items-center gap-2">
                                        <span className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-1 text-[11px] font-black uppercase text-[var(--text-muted)]">
                                            v{algo.version || '1.0.0'}
                                        </span>
                                        <span className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-1 text-[11px] font-black uppercase text-[var(--text-muted)]">
                                            {algo.isPublic || algo.is_public ? 'Public' : 'Private'}
                                        </span>
                                        {isActive && (
                                            <span className="rounded-[8px] border border-green-500/20 bg-green-500/10 px-3 py-1 text-[11px] font-black uppercase text-green-600">
                                                Active Home feed
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                                        <h1 className="min-w-0 break-words text-[34px] font-black leading-tight tracking-tight text-[var(--text-primary)] md:text-[46px]">
                                            {algo.name}
                                        </h1>
                                        {(owner?.isVerified || owner?.is_verified) && (
                                            <SealCheck size={24} weight="fill" className="shrink-0 text-[var(--text-primary)]" />
                                        )}
                                    </div>
                                    <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-bold text-[var(--text-muted)]">
                                        <span className="flex items-center gap-2">
                                            <UserCircle size={18} weight="light" />
                                            By {owner?.username || 'Arteo'}
                                        </span>
                                        <span className="flex items-center gap-2">
                                            <Clock size={18} weight="light" />
                                            Updated {updatedLabel}
                                        </span>
                                    </div>
                                    {algo.slug && (
                                        <div className="mt-2 text-[12px] font-bold text-[var(--text-muted)]">
                                            /algorithms/{algo.slug}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <p className="max-w-3xl text-[16px] font-medium leading-7 text-[var(--text-muted)]">
                                {algo.description || 'No description has been added for this feed yet.'}
                            </p>
                        </div>

                        <aside className="flex flex-col gap-3 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-4">
                            <div className="grid grid-cols-2 gap-2">
                                <div className="rounded-[8px] bg-[var(--bg-primary)] p-3">
                                    <div className="text-[11px] font-black uppercase text-[var(--text-muted)]">Rules</div>
                                    <div className="mt-1 text-[22px] font-black text-[var(--text-primary)]">{visibleRules.length}</div>
                                </div>
                                <div className="rounded-[8px] bg-[var(--bg-primary)] p-3">
                                    <div className="text-[11px] font-black uppercase text-[var(--text-muted)]">Plugins</div>
                                    <div className="mt-1 text-[22px] font-black text-[var(--text-primary)]">{pluginDependencies.length}</div>
                                </div>
                            </div>
                            <Button
                                onClick={handlePrimaryAction}
                                disabled={isProcessing || isActive}
                                className="w-full"
                            >
                                {isProcessing ? <LoadingSpinner size="sm" /> : isActive ? <CheckCircle size={18} weight="fill" /> : <CloudArrowDown size={18} weight="bold" />}
                                {isProcessing ? (isInstalled ? 'Activating...' : 'Downloading...') : isActive ? 'Current feed' : isInstalled ? 'Activate on Home' : 'Download feed'}
                            </Button>
                            {isInstalled && !isOwner && (
                                <Button variant="secondary" onClick={() => setIsRemoveModalOpen(true)} className="w-full">
                                    <Icons.Trash size={16} weight="bold" />
                                    Remove from Library
                                </Button>
                            )}
                            {isOwner && (
                                <Button variant="secondary" onClick={() => navigate(`/algorithms/studio/${canonicalUuid}`)} className="w-full">
                                    <Gear size={18} weight="bold" />
                                    Settings
                                </Button>
                            )}
                            <Button variant="secondary" onClick={handleShare} className="w-full">
                                <ShareNetwork size={18} weight="bold" />
                                Copy link
                            </Button>
                        </aside>
                    </div>
                </section>

                <div className="grid gap-6 md:grid-cols-[1fr_280px]">
                    <section className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-primary)] p-5">
                        <div className="mb-4 flex items-center gap-2 text-[13px] font-black text-[var(--text-primary)]">
                            <Icons.Sliders size={16} weight="bold" />
                            Saved rules
                        </div>
                        {visibleRules.length > 0 ? (
                            <div className="flex flex-col gap-2">
                                {visibleRules.map((rule: string, index: number) => (
                                    <code key={`${rule}-${index}`} className="overflow-x-auto rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-2 text-[12px] font-bold leading-5 text-[var(--text-muted)]">
                                        {rule}
                                    </code>
                                ))}
                            </div>
                        ) : (
                            <p className="text-[14px] font-medium text-[var(--text-muted)]">
                                This feed has no saved rules yet.
                            </p>
                        )}
                    </section>

                    <section className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-primary)] p-5">
                        <div className="mb-4 flex items-center gap-2 text-[13px] font-black text-[var(--text-primary)]">
                            <Tag size={16} weight="bold" />
                            Details
                        </div>
                        <div className="space-y-3">
                            <div className="flex justify-between gap-3 text-[13px]">
                                <span className="font-bold text-[var(--text-muted)]">Status</span>
                                <span className="font-black text-[var(--text-primary)]">{isActive ? 'Active' : isInstalled ? 'Downloaded' : 'Available'}</span>
                            </div>
                            <div className="flex justify-between gap-3 text-[13px]">
                                <span className="font-bold text-[var(--text-muted)]">Pinned</span>
                                <span className="font-black text-[var(--text-primary)]">{personalRecord?.isPinned ? `#${personalRecord.pinOrder || 1}` : 'No'}</span>
                            </div>
                            <div className="flex justify-between gap-3 text-[13px]">
                                <span className="font-bold text-[var(--text-muted)]">Copy</span>
                                <span className="font-black text-[var(--text-primary)]">{isDownloadedCopy ? 'Library' : 'Source'}</span>
                            </div>
                        </div>
                        {tags.length > 0 && (
                            <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--border-primary)] pt-5">
                                {tags.map((tag: string) => (
                                    <span key={tag} className="rounded-[8px] bg-[var(--bg-secondary)] px-3 py-1 text-[11px] font-bold text-[var(--text-muted)]">
                                        #{tag}
                                    </span>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                {pluginDependencies.length > 0 && (
                    <section className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-primary)] p-5">
                        <div className="mb-2 flex items-center gap-2 text-[13px] font-black text-[var(--text-primary)]">
                            <Icons.Books size={16} weight="bold" />
                            Required plugins
                        </div>
                        <p className="mb-4 text-[13px] font-medium leading-relaxed text-[var(--text-muted)]">
                            Downloading this feed also downloads missing plugin blocks to your Library.
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {pluginDependencies.map((dependency: any, index: number) => (
                                <div key={`${dependency.sourcePluginId || dependency.localPluginId || dependency.pluginId || index}`} className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-3">
                                    <div className="text-[13px] font-black text-[var(--text-primary)]">{getDependencyLabel(dependency)}</div>
                                    <div className="mt-1 text-[11px] font-bold text-[var(--text-muted)]">
                                        v{dependency.version || '1.0.0'}
                                        {typeof dependency.blockCount === 'number' ? ` - ${dependency.blockCount} blocks` : ''}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </article>

            <ConfirmModal
                isOpen={isRemoveModalOpen}
                onClose={() => setIsRemoveModalOpen(false)}
                title="Remove feed?"
                description="This removes the downloaded feed from your Library."
                actions={[
                    { label: 'Remove', variant: 'danger', onClick: handleRemoveFromLibrary },
                    { label: 'Cancel', variant: 'cancel', onClick: () => setIsRemoveModalOpen(false) },
                ]}
            />
        </>
    );
};

export default AlgorithmDetail;
