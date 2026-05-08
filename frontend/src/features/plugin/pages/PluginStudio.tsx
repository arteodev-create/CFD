import React, { useEffect, useMemo, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Helmet } from 'react-helmet-async';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ConfirmModal, Icons, PageLoader } from '@shared/ui';
import { queryKeys } from '@shared/lib';
import { pluginApi } from '@features/plugin/api';
import type { Plugin, PluginPayload } from '@features/plugin/model';

const DEFAULT_CODE = `plugin "Untitled Plugin" {
  category "General"
  description "Describe what this plugin does"
  version "1.0.0"
  tags ["core"]

  block "Main" {
    // Write processing logic here
  }
}`;

const PLUGIN_TEMPLATES = [
  {
    id: 'quality',
    name: 'Quality boost',
    description: 'Reusable block for ranking high-signal posts.',
    metadata: {
      name: 'Quality Boost',
      description: 'Boosts posts with clear engagement and useful context.',
      category: 'Ranking',
      tags: ['ranking', 'quality'],
    },
    code: `plugin "Quality Boost" {
  category "Ranking"
  description "Boost posts with useful context and conversation quality"
  version "1.0.0"
  tags ["ranking", "quality"]

  block "quality_boost" {
    boost quality by 35
    boost conversation by 20
  }
}`,
  },
  {
    id: 'safety',
    name: 'Safety filter',
    description: 'Block for filtering unsafe or low-trust topics.',
    metadata: {
      name: 'Safety Filter',
      description: 'Filters unsafe topics before feed ranking runs.',
      category: 'Safety',
      tags: ['safety', 'filter'],
    },
    code: `plugin "Safety Filter" {
  category "Safety"
  description "Filter unsafe or low-trust content before ranking"
  version "1.0.0"
  tags ["safety", "filter"]

  block "safety_filter" {
    filter_out nsfw
    filter_out spam
  }
}`,
  },
  {
    id: 'media',
    name: 'Media signal',
    description: 'Block for visual feeds and rich media discovery.',
    metadata: {
      name: 'Media Signal',
      description: 'Boosts image, video, and link-rich posts.',
      category: 'Discovery',
      tags: ['media', 'discovery'],
    },
    code: `plugin "Media Signal" {
  category "Discovery"
  description "Boost image, video, and link-rich posts"
  version "1.0.0"
  tags ["media", "discovery"]

  block "media_signal" {
    boost media by 30
    boost link_preview by 15
  }
}`,
  },
];

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface PluginStudioState extends PluginPayload {
  name: string;
  category: string;
  version: string;
  tags: string[];
  is_public: boolean;
}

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

const initialState: PluginStudioState = {
  name: 'Untitled Plugin',
  description: '',
  category: 'General',
  version: '1.0.0',
  tags: ['core'],
  is_public: false,
};

const PluginStudio: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isNew = !id || id === 'new';
  const [code, setCode] = useState(DEFAULT_CODE);
  const [metadata, setMetadata] = useState<PluginStudioState>(initialState);
  const [tagsInput, setTagsInput] = useState('core');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [isLoading, setIsLoading] = useState(!isNew);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const blockNames = useMemo(() => {
    const blocks: string[] = [];
    code.split('\n').forEach((line) => {
      const match = line.match(/^\s*block\s+"([^"]+)"/);
      if (match) blocks.push(match[1]);
    });
    return blocks;
  }, [code]);
  const studioChecks = [
    { label: 'Name', done: metadata.name.trim().length > 0 },
    { label: 'Description', done: Boolean(metadata.description?.trim()) },
    { label: 'Category', done: metadata.category.trim().length > 0 },
    { label: 'Blocks', done: blockNames.length > 0 },
  ];

  const refreshPlugins = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.plugins }),
      queryClient.invalidateQueries({ queryKey: queryKeys.pluginsMy }),
      queryClient.invalidateQueries({ queryKey: queryKeys.pluginsPublic }),
    ]);
  };

  useEffect(() => {
    if (isNew || !id) {
      setCode(DEFAULT_CODE);
      setMetadata(initialState);
      setTagsInput(initialState.tags.join(', '));
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);
    pluginApi.getPluginById(id)
      .then((response) => {
        if (!isMounted) return;
        const plugin = unwrapPlugin(response);
        if (!plugin) {
          toast.error('Unable to load plugin');
          navigate('/plugins', { replace: true });
          return;
        }

        const nextMetadata: PluginStudioState = {
          name: plugin.name || 'Untitled Plugin',
          description: plugin.description || '',
          category: plugin.category || 'General',
          version: plugin.version || '1.0.0',
          tags: plugin.tags || [],
          is_public: Boolean(plugin.is_public || plugin.isPublic),
        };

        setMetadata(nextMetadata);
        setTagsInput(nextMetadata.tags.join(', '));
        setCode(plugin.code || DEFAULT_CODE);
      })
      .catch(() => {
        if (!isMounted) return;
        toast.error('Unable to load plugin');
        navigate('/plugins', { replace: true });
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, isNew, navigate]);

  const updateMetadata = (updates: Partial<PluginStudioState>) => {
    setMetadata((current) => ({ ...current, ...updates }));
  };

  const applyTemplate = (template: typeof PLUGIN_TEMPLATES[number]) => {
    setMetadata((current) => ({
      ...current,
      ...template.metadata,
    }));
    setTagsInput(template.metadata.tags.join(', '));
    setCode(template.code);
  };

  const buildPayload = (): PluginPayload => ({
    name: metadata.name.trim() || 'Untitled Plugin',
    description: metadata.description?.trim(),
    category: metadata.category.trim() || 'General',
    version: metadata.version.trim() || '1.0.0',
    tags: tagsInput.split(',').map((tag) => tag.trim()).filter(Boolean),
    code,
    is_public: metadata.is_public,
  });

  const handleSave = async () => {
    if (saveState === 'saving') return;
    setSaveState('saving');
    try {
      const payload = buildPayload();
      const response = isNew
        ? await pluginApi.createPlugin(payload)
        : await pluginApi.updatePlugin(id!, payload);

      const plugin = unwrapPlugin(response);
      await refreshPlugins();
      setSaveState('saved');
      toast.success(isNew ? 'Plugin created' : 'Plugin saved');

      if (isNew && plugin?.uuid) {
        navigate(`/plugins/studio/${plugin.uuid}`, { replace: true });
      }
      window.setTimeout(() => setSaveState('idle'), 1600);
    } catch {
      setSaveState('error');
      toast.error('Unable to save plugin');
      window.setTimeout(() => setSaveState('idle'), 1600);
    }
  };

  const handleDelete = async () => {
    if (isNew || !id) return;
    try {
      await pluginApi.deletePlugin(id);
      await refreshPlugins();
      toast.success('Plugin deleted');
      navigate('/plugins');
    } catch {
      toast.error('Unable to delete plugin');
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
        <title>{isNew ? 'New plugin' : `${metadata.name} | Plugin Studio`} | Arteo</title>
      </Helmet>

      <div className="min-h-full bg-white text-[#0f1419]">
        <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between border-b border-[#eff3f4] bg-white/95 px-4 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/plugins')}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#eff3f4]"
              aria-label="Back to plugins"
            >
              <Icons.Arrow size={18} weight="bold" />
            </button>
            <div className="min-w-0">
              <p className="text-[13px] font-bold text-[#536471]">Plugin Studio</p>
              <h1 className="truncate text-[20px] font-black leading-tight">
                {isNew ? 'Create plugin' : metadata.name}
              </h1>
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

        <section className="border-b border-[#eff3f4] px-4 py-5">
          <h2 className="text-[28px] font-black leading-tight">Build an Arteo extension</h2>
          <p className="mt-2 max-w-[520px] text-[15px] font-medium leading-relaxed text-[#536471]">
            Write a portable plugin, keep it private while testing, then publish it when it is ready for the Library.
          </p>
        </section>

        <main className="mx-auto grid w-full max-w-[1120px] gap-4 px-4 py-4 min-[1040px]:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col gap-4">
          <section className="grid gap-3 sm:grid-cols-3">
            {PLUGIN_TEMPLATES.map((template) => (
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
                Name
                <input
                  value={metadata.name}
                  onChange={(event) => updateMetadata({ name: event.target.value })}
                  className="h-11 rounded-[8px] bg-[#eff3f4] px-4 text-[15px] font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                  placeholder="Plugin name"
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
              <label className="flex flex-col gap-2 text-[14px] font-bold">
                Category
                <input
                  value={metadata.category}
                  onChange={(event) => updateMetadata({ category: event.target.value })}
                  className="h-11 rounded-[8px] bg-[#eff3f4] px-4 text-[15px] font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                  placeholder="General"
                />
              </label>
              <label className="flex flex-col gap-2 text-[14px] font-bold">
                Tags
                <input
                  value={tagsInput}
                  onChange={(event) => setTagsInput(event.target.value)}
                  className="h-11 rounded-[8px] bg-[#eff3f4] px-4 text-[15px] font-semibold outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                  placeholder="media, creator, automation"
                />
              </label>
            </div>

            <label className="mt-4 flex flex-col gap-2 text-[14px] font-bold">
              Description
              <textarea
                value={metadata.description}
                onChange={(event) => updateMetadata({ description: event.target.value })}
                className="min-h-[96px] resize-none rounded-[8px] bg-[#eff3f4] p-4 text-[15px] font-medium leading-relaxed outline-none focus:bg-white focus:ring-1 focus:ring-[#0f1419]"
                placeholder="What does this plugin add to Arteo?"
              />
            </label>

            <label className="mt-4 flex items-center justify-between gap-4 rounded-[8px] bg-[#f7f9f9] p-4">
              <span>
                <span className="block text-[14px] font-black">Publish to Library</span>
                <span className="block text-[13px] font-medium text-[#536471]">Private plugins stay only in your studio.</span>
              </span>
              <input
                type="checkbox"
                checked={metadata.is_public}
                onChange={(event) => updateMetadata({ is_public: event.target.checked })}
                className="h-5 w-5 accent-[#0f1419]"
              />
            </label>
          </section>

          <section className="overflow-hidden rounded-[8px] border border-[#eff3f4] bg-white">
            <div className="flex items-center justify-between border-b border-[#eff3f4] px-4 py-3">
              <div>
                <h3 className="text-[15px] font-black">Source</h3>
                <p className="text-[13px] font-medium text-[#536471]">
                  {blockNames.length ? `${blockNames.length} block${blockNames.length > 1 ? 's' : ''}: ${blockNames.join(', ')}` : 'No blocks detected yet'}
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

          <aside className="flex min-w-0 flex-col gap-4 min-[1040px]:sticky min-[1040px]:top-[76px] min-[1040px]:self-start">
            <section className="rounded-[8px] border border-[#eff3f4] bg-white p-4">
              <h3 className="text-[15px] font-black">Launch checklist</h3>
              <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#536471]">
                Make sure this plugin is understandable before publishing.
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
            </section>

            <section className="rounded-[8px] border border-[#eff3f4] bg-white p-4">
              <h3 className="text-[15px] font-black">Block summary</h3>
              {blockNames.length > 0 ? (
                <div className="mt-3 flex flex-col gap-2">
                  {blockNames.map((block) => (
                    <code key={block} className="truncate rounded-[8px] bg-[#f7f9f9] px-3 py-2 text-[12px] font-bold text-[#536471]">
                      {block}
                    </code>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[13px] font-medium leading-relaxed text-[#536471]">
                  Add at least one `block "name"` section so Feed Studio can use this plugin.
                </p>
              )}
            </section>
          </aside>
        </main>
      </div>

      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        title="Delete plugin?"
        description="This permanently deletes your plugin."
        actions={[
          { label: 'Delete', variant: 'danger', onClick: handleDelete },
          { label: 'Cancel', variant: 'cancel', onClick: () => setIsDeleteOpen(false) },
        ]}
      />
    </>
  );
};

export default PluginStudio;
