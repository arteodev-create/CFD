import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button, ConfirmModal, Icons, LoadingSpinner, SEO } from '@shared/ui';
import { pluginApi } from '@features/plugin/api';
import { queryKeys } from '@shared/lib';
import type { Plugin } from '@features/plugin/model';
import { useAuthStore } from '@entities/session/model';

const isPlugin = (value: unknown): value is Plugin => Boolean(value && typeof value === 'object' && 'uuid' in value);

const unwrapPlugin = (response: unknown): Plugin | null => {
  const payload = response as { data?: unknown; plugin?: unknown } | undefined;
  const responseData = payload?.data;
  const nestedPlugin = responseData && typeof responseData === 'object' && 'plugin' in responseData
    ? (responseData as { plugin?: unknown }).plugin
    : undefined;
  const data = nestedPlugin || responseData || payload?.plugin || response;
  return isPlugin(data) ? data : null;
};

const getPluginBlockItems = (plugin: Plugin) => {
  const metadata = plugin.blocksMetadata || plugin.blocks_metadata || [];
  if (Array.isArray(metadata) && metadata.length > 0) {
    return metadata.map((block: any, index) => ({
      id: String(block?.id || `block_${index + 1}`),
      name: String(block?.name || block?.id || `Block ${index + 1}`),
      description: block?.description ? String(block.description) : '',
    }));
  }

  const matches = Array.from((plugin.code || '').matchAll(/\n\s*block\s+"([^"]+)"/g));
  return matches.map((match, index) => ({
    id: `block_${index + 1}`,
    name: match[1],
    description: '',
  }));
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

const PluginDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const hasAccessToken = Boolean(token);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = React.useState(false);

  const { data: response, isLoading, error } = useQuery({
    queryKey: queryKeys.plugin(id),
    queryFn: () => pluginApi.getPluginById(id!),
    enabled: !!id,
  });

  const plugin = unwrapPlugin(response);
  const sourcePluginId = plugin?.installedFromId || plugin?.installed_from_id;
  const attachedSourcePlugin = plugin?.sourcePlugin || plugin?.source_plugin;
  const { data: sourceResponse } = useQuery({
    queryKey: queryKeys.plugin(sourcePluginId ? `source:${sourcePluginId}` : undefined),
    queryFn: () => pluginApi.getPluginById(sourcePluginId!),
    enabled: Boolean(sourcePluginId && !attachedSourcePlugin),
    retry: false,
  });

  const sourcePlugin = attachedSourcePlugin || unwrapPlugin(sourceResponse);
  const author = sourcePlugin?.author || plugin?.author;
  const authorName = author?.username || 'arteo';
  const isVerified = Boolean(author?.isVerified || author?.is_verified);
  const tags = plugin && Array.isArray(plugin.tags) ? plugin.tags : [];
  const blockItems = plugin ? getPluginBlockItems(plugin) : [];
  const blockCount = blockItems.length;
  const sourceKind = plugin?.code?.trim().startsWith('plugin ') ? 'Re-Code DSL' : 'Source code';
  const isDownloadedCopy = Boolean(plugin?.installedFromId || plugin?.installed_from_id);
  const accessLabel = isDownloadedCopy ? 'Library Copy' : (plugin?.isPublic || plugin?.is_public) ? 'Public' : 'Private';
  const isOwner = Boolean(plugin && !isDownloadedCopy && currentUser?.uuid && (plugin.author?.uuid === currentUser.uuid || plugin.authorId === currentUser.uuid || plugin.author_id === currentUser.uuid));

  const { data: myResponse } = useQuery({
    queryKey: queryKeys.pluginsMy,
    queryFn: () => pluginApi.getMyPlugins(),
    enabled: hasAccessToken,
    retry: false,
  });

  const myPlugins = React.useMemo(() => {
    const payload = myResponse as { data?: unknown; plugins?: Plugin[] } | undefined;
    if (!payload) return [];
    if (Array.isArray(payload.data)) return payload.data;
    if (payload.data && typeof payload.data === 'object' && 'plugins' in payload.data) {
      return (payload.data as { plugins?: Plugin[] }).plugins || [];
    }
    return payload.plugins || [];
  }, [myResponse]);

  const installedRecord = plugin ? myPlugins.find((item) =>
    item.uuid === plugin.uuid ||
    item.installedFromId === plugin.uuid ||
    item.installed_from_id === plugin.uuid ||
    item.name === plugin.name ||
    (!!item.code && !!plugin.code && item.code === plugin.code)
  ) : undefined;
  const isInstalled = Boolean(installedRecord);

  React.useEffect(() => {
    if (!plugin?.slug || !id || id === plugin.slug) return;
    navigate(`/plugins/${plugin.slug}`, { replace: true });
  }, [id, navigate, plugin?.slug]);

  const refreshLibrary = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.plugins }),
      queryClient.invalidateQueries({ queryKey: queryKeys.pluginsMy }),
      queryClient.invalidateQueries({ queryKey: queryKeys.pluginsPublic }),
    ]);
  };

  const handleInstallToggle = async () => {
    if (!plugin || isProcessing) return;
    setIsProcessing(true);
    try {
      if (isInstalled) {
        await pluginApi.uninstallPlugin(installedRecord?.uuid || plugin.uuid);
        toast.success('Plugin removed from your Library');
      } else {
        await pluginApi.installPlugin(plugin.uuid);
        toast.success('Downloaded to your Library');
      }
      await refreshLibrary();
    } catch {
      toast.error(isInstalled ? 'Unable to remove plugin' : 'Unable to download plugin');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!plugin) return;
    setIsProcessing(true);
    try {
      await pluginApi.deletePlugin(plugin.uuid);
      await refreshLibrary();
      toast.success('Plugin deleted');
      navigate('/plugins');
    } catch {
      toast.error('Unable to delete plugin');
    } finally {
      setIsProcessing(false);
      setIsDeleteModalOpen(false);
    }
  };

  const handleExport = async () => {
    if (!plugin) return;
    try {
      await pluginApi.downloadPlugin(plugin.uuid);
      toast.success('Source export started');
    } catch {
      toast.error('Unable to export plugin source');
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Plugin link copied');
    } catch {
      toast.error('Unable to copy link');
    }
  };

  if (isLoading) return <DetailLoadingState />;

  if (error || !plugin) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
          <Icons.Books size={28} weight="light" className="text-[var(--text-muted)]" />
        </div>
        <h1 className="text-[26px] font-black text-[var(--text-primary)]">Plugin not found</h1>
        <p className="mt-3 max-w-md text-[14px] font-medium leading-relaxed text-[var(--text-muted)]">
          This Library item may have been removed, made private, or is temporarily unavailable.
        </p>
        <Button className="mt-7" onClick={() => navigate('/plugins')}>
          Back to Plugin Library
        </Button>
      </div>
    );
  }

  return (
    <>
      <SEO
        title={plugin.name}
        description={plugin.description || `${plugin.name} plugin in the Arteo Library.`}
        keywords={['Arteo plugin', 'Plugin Library', plugin.category, plugin.name, ...(plugin.tags || [])].filter(Boolean).join(', ')}
        type="article"
        noIndex
      />

      <article className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8">
        <button
          onClick={() => navigate('/plugins')}
          className="flex w-fit items-center gap-2 rounded-[8px] px-1 py-2 text-[14px] font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <Icons.Arrow size={18} weight="bold" />
          Plugin Library
        </button>

        <section className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-primary)] p-6 md:p-8">
          <div className="grid gap-8 md:grid-cols-[1fr_280px]">
            <div className="min-w-0">
              <div className="mb-6 flex items-start gap-5">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)]">
                  <Icons.Bird size={38} className="text-[var(--text-primary)]" />
                </div>
                <div className="min-w-0">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-1 text-[11px] font-black uppercase text-[var(--text-muted)]">
                      {plugin.category || 'General'}
                    </span>
                    <span className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-1 text-[11px] font-black uppercase text-[var(--text-muted)]">
                      v{plugin.version || '1.0.0'}
                    </span>
                    <span className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-1 text-[11px] font-black uppercase text-[var(--text-muted)]">
                      {accessLabel}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <h1 className="min-w-0 break-words text-[34px] font-black leading-tight tracking-tight text-[var(--text-primary)] md:text-[46px]">
                      {plugin.name}
                    </h1>
                    {isVerified && <Icons.SealCheck size={24} weight="fill" className="shrink-0 text-[var(--text-primary)]" />}
                  </div>
                  <div className="mt-3 text-[13px] font-bold text-[var(--text-muted)]">
                    By @{authorName}
                  </div>
                  {plugin.slug && (
                    <div className="mt-2 text-[12px] font-bold text-[var(--text-muted)]">
                      /plugins/{plugin.slug}
                    </div>
                  )}
                </div>
              </div>

              <p className="max-w-3xl text-[16px] font-medium leading-7 text-[var(--text-muted)]">
                {plugin.description || 'No description has been added for this plugin yet.'}
              </p>

              {tags.length > 0 && (
                <div className="mt-7 flex flex-wrap gap-2">
                  {tags.map((tag) => (
                    <span key={tag} className="rounded-[8px] bg-[var(--bg-secondary)] px-3 py-1.5 text-[12px] font-bold text-[var(--text-muted)]">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <aside className="flex flex-col gap-3 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-4">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[8px] bg-[var(--bg-primary)] p-3">
                  <div className="text-[11px] font-black uppercase text-[var(--text-muted)]">Blocks</div>
                  <div className="mt-1 text-[22px] font-black text-[var(--text-primary)]">{blockCount}</div>
                </div>
                <div className="rounded-[8px] bg-[var(--bg-primary)] p-3">
                  <div className="text-[11px] font-black uppercase text-[var(--text-muted)]">Source</div>
                  <div className="mt-1 text-[13px] font-black text-[var(--text-primary)]">{sourceKind}</div>
                </div>
              </div>
              {!isOwner && (
                <Button variant={isInstalled ? 'secondary' : 'primary'} onClick={handleInstallToggle} disabled={isProcessing} className="w-full">
                  {isProcessing ? <LoadingSpinner size="sm" /> : isInstalled ? <Icons.Trash size={16} weight="bold" /> : <Icons.Arrow size={16} weight="bold" />}
                  {isProcessing ? 'Working...' : isInstalled ? 'Remove from Library' : 'Download to Library'}
                </Button>
              )}
              <Button variant="secondary" onClick={handleShare} className="w-full">
                <Icons.ShareNetwork size={16} weight="bold" />
                Copy link
              </Button>
              <Button variant="secondary" onClick={handleExport} className="w-full">
                <Icons.FileText size={16} weight="bold" />
                Export source
              </Button>
              {isOwner && (
                <>
                  <Button variant="secondary" onClick={() => navigate(`/plugins/studio/${plugin.uuid}`)} className="w-full">
                    <Icons.Edit size={16} weight="bold" />
                    Settings
                  </Button>
                  <Button variant="danger" onClick={() => setIsDeleteModalOpen(true)} disabled={isProcessing} className="w-full">
                    <Icons.Trash size={16} weight="bold" />
                    Delete
                  </Button>
                </>
              )}
            </aside>
          </div>
        </section>

        <section className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-primary)] p-5">
          <div className="mb-4 flex items-center gap-2 text-[13px] font-black text-[var(--text-primary)]">
            <Icons.Books size={16} weight="bold" />
            Plugin blocks
          </div>
          {blockItems.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {blockItems.map((block) => (
                <div key={block.id} className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-3">
                  <div className="text-[13px] font-black text-[var(--text-primary)]">{block.name}</div>
                  <code className="mt-1 block break-words text-[11px] font-bold text-[var(--text-muted)]">{block.id}</code>
                  {block.description && (
                    <p className="mt-2 text-[12px] font-medium leading-relaxed text-[var(--text-muted)]">{block.description}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[14px] font-medium text-[var(--text-muted)]">
              This plugin has no published blocks yet.
            </p>
          )}
        </section>

        {plugin.code && (
          <section className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-primary)] p-5">
            <div className="mb-4 flex items-center gap-2 text-[13px] font-black text-[var(--text-primary)]">
              <Icons.FileText size={16} weight="bold" />
              Plugin source preview
            </div>
            <pre className="max-h-[420px] overflow-auto rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-5 text-[12px] leading-6 text-[var(--text-muted)]">
              <code>{plugin.code}</code>
            </pre>
          </section>
        )}
      </article>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        title="Delete plugin?"
        description="This permanently deletes the source plugin from your Library."
        actions={[
          { label: 'Delete', variant: 'danger', onClick: handleDelete },
          { label: 'Cancel', variant: 'cancel', onClick: () => setIsDeleteModalOpen(false) },
        ]}
      />
    </>
  );
};

export default PluginDetail;
