import React, { useEffect, useMemo, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Helmet } from 'react-helmet-async';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ConfirmModal, Icons, PageLoader } from '@shared/ui';
import { queryKeys } from '@shared/lib';
import { algorithmApi } from '@features/algorithm/api';
import { useAlgorithms } from '@features/algorithm/model/AlgorithmContext';
import { pluginApi } from '@features/plugin/api';
import type { Plugin } from '@features/plugin/model';

const DEFAULT_CODE = `algorithm "Fresh First" {
  version "1.0.0"
  description "Prioritize recent posts and remove unsafe topics"

  pipeline "Home" {
    boost recent by 50
    filter_out nsfw
  }
}`;

const TEMPLATES = [
  {
    id: 'fresh',
    name: 'Fresh First',
    description: 'Prioritize the newest posts.',
    code: `algorithm "Fresh First" {
  version "1.0.0"
  description "Prioritize the newest posts"

  pipeline "Home" {
    boost recent by 60
  }
}`,
  },
  {
    id: 'popular',
    name: 'Popular Mix',
    description: 'Rank posts by interactions.',
    code: `algorithm "Popular Mix" {
  version "1.0.0"
  description "Rank posts by conversation and interaction"

  pipeline "Home" {
    boost popular by 35
    boost recent by 20
  }
}`,
  },
  {
    id: 'visual',
    name: 'Media Focus',
    description: 'Boost posts with images or video.',
    code: `algorithm "Media Focus" {
  version "1.0.0"
  description "Boost posts with visual media"

  pipeline "Home" {
    boost media by 25
    boost recent by 20
  }
}`,
  },
];

interface FeedStudioState {
  name: string;
  description: string;
  version: string;
  tags: string[];
  isPublic: boolean;
  isActive: boolean;
}

const initialState: FeedStudioState = {
  name: 'Fresh First',
  description: 'Prioritize recent posts and remove unsafe topics',
  version: '1.0.0',
  tags: ['fresh', 'home'],
  isPublic: false,
  isActive: false,
};

const unwrapAlgorithm = (response: any) => response?.data || response?.algorithm || response;

const extractPlugins = (response?: unknown): Plugin[] => {
  const payload = response as { data?: unknown; plugins?: Plugin[] } | undefined;
  if (!payload) return [];
  if (Array.isArray(payload.data)) return payload.data;
  if (payload.data && typeof payload.data === 'object' && 'plugins' in payload.data) {
    return (payload.data as { plugins?: Plugin[] }).plugins || [];
  }
  return payload.plugins || [];
};

const getPluginBlocks = (plugin: Plugin) => {
  const blocks = plugin.blocksMetadata || plugin.blocks_metadata || [];
  return Array.isArray(blocks) ? blocks : [];
};

const getBlockId = (block: unknown, index: number) => {
  if (block && typeof block === 'object' && 'id' in block) return String((block as { id?: unknown }).id || `block_${index + 1}`);
  return `block_${index + 1}`;
};

const getBlockName = (block: unknown, fallback: string) => {
  if (block && typeof block === 'object' && 'name' in block) return String((block as { name?: unknown }).name || fallback);
  return fallback;
};

const getSourcePluginId = (plugin: Plugin) => plugin.installedFromId || plugin.installed_from_id || plugin.uuid;

const extractPluginDependencyIds = (dsl: string, plugins: Plugin[]) => {
  const sourceByLocalId = new Map(
    plugins.map((plugin) => [plugin.uuid, getSourcePluginId(plugin)])
  );

  return Array.from(
    new Set(
      Array.from(dsl.matchAll(/use\s+([0-9a-f-]{36}):[\w-]+\(\)/gi))
        .map((match) => sourceByLocalId.get(match[1]) || match[1])
        .filter(Boolean)
    )
  );
};

const AlgorithmStudio: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { refreshAlgorithms, setActiveAlgoUuid } = useAlgorithms();
  const isNew = !id;
  const [metadata, setMetadata] = useState<FeedStudioState>(initialState);
  const [tagsInput, setTagsInput] = useState(initialState.tags.join(', '));
  const [code, setCode] = useState(DEFAULT_CODE);
  const [blockSearch, setBlockSearch] = useState('');
  const [isLoading, setIsLoading] = useState(Boolean(id));
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const detectedCommands = useMemo(() => {
    const commands: string[] = [];
    code.split('\n').forEach((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('boost ')) commands.push(trimmed);
      if (trimmed.startsWith('filter_out ')) commands.push(trimmed);
      if (trimmed.startsWith('use ')) commands.push(trimmed);
    });
    return commands;
  }, [code]);
  const studioChecks = [
    { label: 'Name', done: metadata.name.trim().length > 0 },
    { label: 'Description', done: metadata.description.trim().length > 0 },
    { label: 'Rules', done: detectedCommands.length > 0 },
    { label: 'Version', done: metadata.version.trim().length > 0 },
  ];

  const { data: pluginResponse, isLoading: isLoadingPlugins } = useQuery({
    queryKey: queryKeys.pluginsMy,
    queryFn: () => pluginApi.getMyPlugins(),
    retry: false,
  });

  const installedPlugins = useMemo(() => extractPlugins(pluginResponse), [pluginResponse]);
  const dependencyIds = useMemo(() => extractPluginDependencyIds(code, installedPlugins), [code, installedPlugins]);
  const pluginBlocks = useMemo(() => {
    const query = blockSearch.trim().toLowerCase();
    return installedPlugins.flatMap((plugin) =>
      getPluginBlocks(plugin).map((block, index) => {
        const id = getBlockId(block, index);
        const name = getBlockName(block, id);
        return {
          plugin,
          block,
          id,
          name,
          rule: `use ${getSourcePluginId(plugin)}:${id}()`,
          localRule: `use ${plugin.uuid}:${id}()`,
        };
      })
    ).filter((item) => {
      if (!query) return true;
      return [
        item.plugin.name,
        item.plugin.category,
        item.id,
        item.name,
        JSON.stringify(item.block),
      ].filter(Boolean).join(' ').toLowerCase().includes(query);
    }).slice(0, 80);
  }, [blockSearch, installedPlugins]);

  const pluginBlockGroups = useMemo(() => {
    const query = blockSearch.trim().toLowerCase();
    return installedPlugins.map((plugin) => {
      const blocks = getPluginBlocks(plugin).map((block, index) => {
        const id = getBlockId(block, index);
        const name = getBlockName(block, id);
        return {
          plugin,
          block,
          id,
          name,
          rule: `use ${getSourcePluginId(plugin)}:${id}()`,
          localRule: `use ${plugin.uuid}:${id}()`,
        };
      }).filter((item) => {
        if (!query) return true;
        return [
          plugin.name,
          plugin.category,
          item.id,
          item.name,
          JSON.stringify(item.block),
        ].filter(Boolean).join(' ').toLowerCase().includes(query);
      }).slice(0, 24);

      return { plugin, blocks };
    }).filter((group) => group.blocks.length > 0).slice(0, 12);
  }, [blockSearch, installedPlugins]);

  const refreshEverything = async () => {
    await Promise.all([
      refreshAlgorithms(),
      queryClient.invalidateQueries({ queryKey: queryKeys.algorithms }),
      queryClient.invalidateQueries({ queryKey: queryKeys.algorithmsMy }),
      queryClient.invalidateQueries({ queryKey: queryKeys.algorithmsPublic }),
      queryClient.invalidateQueries({ queryKey: queryKeys.feed }),
    ]);
  };

  useEffect(() => {
    if (!id) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    algorithmApi.getAlgorithmById(id)
      .then((response) => {
        if (!isMounted) return;
        const algo = unwrapAlgorithm(response);
        if (!algo?.uuid) {
          toast.error('Unable to load feed');
          navigate('/algorithms', { replace: true });
          return;
        }

        const nextTags = Array.isArray(algo.tags) ? algo.tags : [];
        setMetadata({
          name: algo.name || 'Untitled Feed',
          description: algo.description || '',
          version: algo.version || '1.0.0',
          tags: nextTags,
          isPublic: Boolean(algo.isPublic || algo.is_public),
          isActive: Boolean(algo.isActive || algo.is_active),
        });
        setTagsInput(nextTags.join(', '));
        setCode(typeof algo.pipeline === 'string' ? algo.pipeline : JSON.stringify(algo.pipeline || [], null, 2));
      })
      .catch(() => {
        if (!isMounted) return;
        toast.error('Unable to load feed');
        navigate('/algorithms', { replace: true });
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, navigate]);

  const updateMetadata = (updates: Partial<FeedStudioState>) => {
    setMetadata((current) => ({ ...current, ...updates }));
  };

  const applyTemplate = (template: typeof TEMPLATES[number]) => {
    setMetadata((current) => ({
      ...current,
      name: template.name,
      description: template.description,
      tags: [template.id, 'home'],
    }));
    setTagsInput(`${template.id}, home`);
    setCode(template.code);
  };

  const insertPluginBlock = (rule: string, existingRules = [rule]) => {
    if (existingRules.some((existingRule) => code.includes(existingRule))) {
      toast.info('Block already exists in this feed');
      return;
    }

    const lines = code.split('\n');
    const closingPipelineIndex = lines.findIndex((line, index) => {
      if (index === 0) return false;
      return line.trim() === '}' && lines.slice(0, index).some((previous) => previous.includes('pipeline '));
    });
    const insertAt = closingPipelineIndex > -1 ? closingPipelineIndex : Math.max(lines.length - 1, 0);
    lines.splice(insertAt, 0, `    ${rule}`);
    setCode(lines.join('\n'));
    toast.success('Plugin block added to rules');
  };

  const buildPayload = () => {
    const dependencyIds = extractPluginDependencyIds(code, installedPlugins);
    return {
      name: metadata.name.trim() || 'Untitled Feed',
      description: metadata.description.trim(),
      version: metadata.version.trim() || '1.0.0',
      tags: tagsInput.split(',').map((tag) => tag.trim()).filter(Boolean),
      isPublic: metadata.isPublic,
      isActive: metadata.isActive,
      weights: {
        pluginDependencies: dependencyIds.map((pluginId) => ({ pluginId })),
      },
      pipeline: code,
    };
  };

  const handleSave = async () => {
    if (saveState === 'saving') return;
    setSaveState('saving');
    try {
      const payload = buildPayload();
      const response = isNew
        ? await algorithmApi.createAlgorithm(payload)
        : await algorithmApi.updateAlgorithm(id!, payload);

      const saved = unwrapAlgorithm(response);
      if (metadata.isActive && saved?.uuid) {
        await setActiveAlgoUuid(saved.uuid);
      }
      await refreshEverything();
      setSaveState('saved');
      toast.success('Feed saved');
      if (isNew && saved?.uuid) navigate(`/algorithms/studio/${saved.uuid}`, { replace: true });
      window.setTimeout(() => setSaveState('idle'), 1500);
    } catch {
      setSaveState('error');
      toast.error('Unable to save feed');
      window.setTimeout(() => setSaveState('idle'), 1500);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    try {
      await algorithmApi.deleteAlgorithm(id);
      await refreshEverything();
      toast.success('Feed deleted');
      navigate('/algorithms');
    } catch {
      toast.error('Unable to delete feed');
    } finally {
      setIsDeleteOpen(false);
    }
  };

  if (isLoading) {
    return (
      <PageLoader />
    );
  }

  return (
    <>
      <Helmet>
        <title>{isNew ? 'Create feed' : `${metadata.name} | Feed Studio`} | Arteo</title>
      </Helmet>

      <div className="min-h-full bg-white text-[#0f1419]">
        <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between border-b border-[#eff3f4] bg-white/95 px-4 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/algorithms')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#eff3f4]"
              aria-label="Back to feeds"
            >
              <Icons.Arrow size={18} weight="bold" />
            </button>
            <div className="min-w-0">
              <p className="text-[13px] font-bold text-[#536471]">Feed Studio</p>
              <h1 className="truncate text-[20px] font-black leading-tight">{isNew ? 'Create feed' : metadata.name}</h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={saveState === 'saving'}
            className="h-10 rounded-full bg-[#0f1419] px-5 text-[14px] font-bold text-white disabled:opacity-60"
          >
            {saveState === 'saving' ? 'Saving...' : saveState === 'saved' ? 'Saved' : 'Save'}
          </button>
        </header>

        <section className="border-b border-[#eff3f4]">
          <div className="mx-auto w-full max-w-[1180px] px-5 py-5">
            <h2 className="text-[28px] font-black leading-tight">Design how Home ranks posts</h2>
            <p className="mt-2 max-w-[540px] text-[15px] font-medium leading-relaxed text-[#536471]">
              Start from a simple template, tune the rules, then activate the feed from Home.
            </p>
          </div>
        </section>

        <main className="mx-auto grid w-full max-w-[1120px] gap-4 px-5 py-4 min-[1040px]:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-4">
            <section className="grid gap-3 sm:grid-cols-2 min-[1180px]:grid-cols-3">
              {TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyTemplate(template)}
                  className="rounded-[8px] border border-[#eff3f4] bg-white p-4 text-left transition-colors hover:bg-[#f7f9f9]"
                >
                  <span className="block text-[15px] font-black">{template.name}</span>
                  <span className="mt-1 block text-[13px] font-medium leading-relaxed text-[#536471]">{template.description}</span>
                </button>
              ))}
            </section>

            <section className="rounded-[8px] border border-[#eff3f4] bg-white p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-2 text-[14px] font-bold">
                Feed name
                <input
                  value={metadata.name}
                  onChange={(event) => updateMetadata({ name: event.target.value })}
                  className="h-11 rounded-[8px] bg-[#eff3f4] px-4 text-[15px] font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                  placeholder="Fresh First"
                />
              </label>
              <label className="flex flex-col gap-2 text-[14px] font-bold">
                Version
                <input
                  value={metadata.version}
                  onChange={(event) => updateMetadata({ version: event.target.value })}
                  className="h-11 rounded-[8px] bg-[#eff3f4] px-4 text-[15px] font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                  placeholder="1.0.0"
                />
              </label>
            </div>

            <label className="mt-4 flex flex-col gap-2 text-[14px] font-bold">
              Description
              <textarea
                value={metadata.description}
                onChange={(event) => updateMetadata({ description: event.target.value })}
                className="min-h-[88px] resize-none rounded-[8px] bg-[#eff3f4] p-4 text-[15px] font-medium leading-relaxed outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                placeholder="What should this feed prioritize?"
              />
            </label>

            <label className="mt-4 flex flex-col gap-2 text-[14px] font-bold">
              Tags
              <input
                value={tagsInput}
                onChange={(event) => setTagsInput(event.target.value)}
                className="h-11 rounded-[8px] bg-[#eff3f4] px-4 text-[15px] font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                placeholder="fresh, home, media"
              />
            </label>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-4 rounded-[8px] bg-[#f7f9f9] p-4">
                <span>
                  <span className="block text-[14px] font-black">Public</span>
                  <span className="block text-[13px] font-medium text-[#536471]">Other people can download this feed to their Library.</span>
                </span>
                <input
                  type="checkbox"
                  checked={metadata.isPublic}
                  onChange={(event) => updateMetadata({ isPublic: event.target.checked })}
                  className="h-5 w-5 accent-[#0f1419]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 rounded-[8px] bg-[#f7f9f9] p-4">
                <span>
                  <span className="block text-[14px] font-black">Active after save</span>
                  <span className="block text-[13px] font-medium text-[#536471]">Use it on Home immediately.</span>
                </span>
                <input
                  type="checkbox"
                  checked={metadata.isActive}
                  onChange={(event) => updateMetadata({ isActive: event.target.checked })}
                  className="h-5 w-5 accent-[#0f1419]"
                />
              </label>
            </div>
            </section>

            <section className="overflow-hidden rounded-[8px] border border-[#eff3f4] bg-white">
            <div className="flex items-center justify-between border-b border-[#eff3f4] px-4 py-3">
              <div>
                <h3 className="text-[15px] font-black">Rules</h3>
                <p className="text-[13px] font-medium text-[#536471]">
                  {detectedCommands.length ? detectedCommands.join(' · ') : 'No feed rules detected yet'}
                </p>
              </div>
              {!isNew && (
                <button
                  type="button"
                  onClick={() => setIsDeleteOpen(true)}
                  className="h-9 rounded-full border border-[#f4212e] bg-white px-4 text-[13px] font-black text-[#f4212e] hover:bg-[#fff1f3]"
                >
                  Delete
                </button>
              )}
            </div>
            <div className="h-[430px]">
              <Editor
                height="100%"
                language="recode"
                value={code}
                onChange={(value) => value !== undefined && setCode(value)}
                options={{
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 13,
                  minimap: { enabled: false },
                  lineNumbersMinChars: 3,
                  padding: { top: 16, bottom: 16 },
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                }}
              />
            </div>
            </section>
          </div>

          <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-[76px] xl:self-start">
            <section className="rounded-[8px] border border-[#eff3f4] bg-white p-4">
              <h3 className="text-[15px] font-black">Launch checklist</h3>
              <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#536471]">
                Keep the feed predictable before publishing or activating it.
              </p>
              <div className="mt-4 grid gap-2">
                {studioChecks.map((check) => (
                  <div key={check.label} className="flex items-center justify-between rounded-[8px] bg-[#f7f9f9] px-3 py-2">
                    <span className="text-[13px] font-bold text-[#0f1419]">{check.label}</span>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-black ${check.done ? 'bg-[#0f1419] text-white' : 'bg-white text-[#536471]'}`}>
                      {check.done ? 'Ready' : 'Missing'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-[8px] border border-[#eff3f4] bg-white p-3">
                <div className="text-[11px] font-black uppercase text-[#536471]">Plugin dependencies</div>
                <div className="mt-1 text-[20px] font-black text-[#0f1419]">{dependencyIds.length}</div>
              </div>
            </section>

            <section className="overflow-hidden rounded-[8px] border border-[#eff3f4] bg-white">
              <div className="border-b border-[#eff3f4] px-4 py-3">
                <h3 className="text-[15px] font-black">Plugin blocks</h3>
                <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#536471]">
                  Pick downloaded plugin blocks for this feed.
                </p>
                <div className="relative mt-3">
                  <Icons.Search size={16} weight="bold" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#536471]" />
                  <input
                    value={blockSearch}
                    onChange={(event) => setBlockSearch(event.target.value)}
                    placeholder="Search blocks"
                    className="h-10 w-full min-w-0 rounded-full bg-[#eff3f4] pl-9 pr-4 text-[13px] font-bold outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                  />
                </div>
              </div>

              {isLoadingPlugins ? (
                <div className="px-4 py-6 text-[13px] font-bold text-[#536471]">Loading downloaded plugin blocks...</div>
              ) : installedPlugins.length === 0 ? (
                <div className="px-4 py-6 text-[13px] font-medium leading-relaxed text-[#536471]">
                  No downloaded plugins yet. Download a plugin from the Library first, then its blocks will appear here.
                </div>
              ) : pluginBlocks.length === 0 ? (
                <div className="px-4 py-6 text-[13px] font-medium leading-relaxed text-[#536471]">
                  No blocks match your search. Try the plugin name, block prefix, or block id.
                </div>
              ) : (
                <div className="max-h-[calc(100vh-180px)] overflow-auto p-2.5">
                  <div className="flex flex-col gap-3">
                    {pluginBlockGroups.map((group) => (
                      <div key={group.plugin.uuid} className="min-w-0 rounded-[8px] border border-[#eff3f4] bg-white">
                        <div className="border-b border-[#eff3f4] px-3 py-2">
                          <div className="truncate text-[13px] font-black text-[#0f1419]">{group.plugin.name}</div>
                          <div className="mt-0.5 text-[11px] font-bold text-[#536471]">
                            {group.blocks.length} blocks shown
                          </div>
                        </div>
                        <div className="flex flex-col gap-1 p-1.5">
                          {group.blocks.map((item) => {
                            const isSelected = code.includes(item.rule) || code.includes(item.localRule);
                            return (
                              <button
                                key={`${item.plugin.uuid}:${item.id}`}
                                type="button"
                                onClick={() => insertPluginBlock(item.rule, [item.rule, item.localRule])}
                                className={`rounded-[8px] border p-2 text-left transition-colors ${
                                  isSelected
                                    ? 'border-[#cfd9de] bg-[#eff3f4]'
                                    : 'border-transparent bg-white hover:bg-[#f7f9f9]'
                                }`}
                              >
                                <span className="flex items-center justify-between gap-2">
                                  <span className="min-w-0 pr-1">
                                    <span className="block truncate text-[12px] font-black text-[#0f1419]">{item.name}</span>
                                    <code className="mt-1 block truncate text-[10px] font-bold text-[#536471]">{item.id}</code>
                                  </span>
                                  <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-black ${
                                    isSelected ? 'bg-white text-[#0f1419]' : 'bg-[#0f1419] text-white'
                                  }`}>
                                    {isSelected ? 'Added' : 'Add'}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </aside>
        </main>
      </div>

      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        title="Delete feed?"
        description="This permanently removes this feed from your Library."
        actions={[
          { label: 'Delete', variant: 'danger', onClick: handleDelete },
          { label: 'Cancel', variant: 'cancel', onClick: () => setIsDeleteOpen(false) },
        ]}
      />
    </>
  );
};

export default AlgorithmStudio;
