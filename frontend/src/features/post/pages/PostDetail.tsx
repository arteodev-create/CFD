import React from 'react';
import { PostCard, CommentSection } from '@features/post';
import NotFound from '../ui/PostNotFound';
import { PageLoader } from '@shared/ui';
import { Post } from '@entities/post/model';

type FeedPluginDependency = NonNullable<NonNullable<Post['_whiteBoxExplanation']>['pluginDependencies']>[number];

const formatRuleName = (rule: string) => rule
    .replace(/^builtin_/, '')
    .replace(/_/g, ' ')
    .replace(/^\w/, (letter) => letter.toUpperCase());

const getPluginDependencyLabel = (dependency: FeedPluginDependency) => {
    const id = dependency.sourcePluginId || dependency.localPluginId || dependency.pluginId;
    return dependency.name || (id ? `${id.slice(0, 8)}...` : 'Plugin');
};

const formatScoreDelta = (value?: number) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return `${value > 0 ? '+' : ''}${value.toFixed(2)}`;
};

const FeedExplanationPanel: React.FC<{ post: Post }> = ({ post }) => {
    const explanation = post._whiteBoxExplanation;
    if (!explanation) return null;

    const path = Array.isArray(explanation.path) ? explanation.path.filter(item => item.step || item.reasoning) : [];
    const steps = Array.isArray(explanation.steps) ? explanation.steps.filter(Boolean) : [];
    const dependencies = Array.isArray(explanation.pluginDependencies) ? explanation.pluginDependencies : [];
    const algorithmName = explanation.algorithm?.name || (path.length || steps.length ? 'Arteo Standard' : undefined);

    if (!path.length && !steps.length && !dependencies.length && !algorithmName) return null;

    return (
        <section className="border-b border-[#eff3f4] bg-white px-6 py-5 md:px-8">
            <div className="rounded-[8px] border border-[#eff3f4] bg-[#f7f9f9] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-[15px] font-black text-[#0f1419]">Ranked by feed</h2>
                        {algorithmName && (
                            <p className="mt-1 text-[13px] font-medium text-[#536471]">
                                {algorithmName}
                                {explanation.totalScore !== undefined ? ` - score ${explanation.totalScore}` : ''}
                            </p>
                        )}
                    </div>
                    {dependencies.length > 0 && (
                        <span className="rounded-full bg-white px-3 py-1 text-[11px] font-black text-[#536471]">
                            {dependencies.length} plugin{dependencies.length > 1 ? 's' : ''}
                        </span>
                    )}
                </div>

                {path.length > 0 && (
                    <div className="mt-4 flex flex-col gap-2">
                        {path.slice(0, 6).map((item, index) => (
                            <div key={`${item.step}-${index}`} className="rounded-[8px] bg-white px-3 py-2">
                                <div className="flex items-center justify-between gap-3">
                                    <div className="text-[12px] font-black text-[#0f1419]">{item.step || 'Feed rule'}</div>
                                    {formatScoreDelta(item.scoreDelta) && (
                                        <div className={`text-[12px] font-black ${Number(item.scoreDelta) < 0 ? 'text-[#f4212e]' : 'text-[#00ba7c]'}`}>
                                            {formatScoreDelta(item.scoreDelta)}
                                        </div>
                                    )}
                                </div>
                                {item.reasoning && (
                                    <div className="mt-0.5 text-[12px] font-medium leading-relaxed text-[#536471]">{item.reasoning}</div>
                                )}
                                {item.count !== undefined && (
                                    <div className="mt-1 text-[11px] font-bold text-[#536471]">feedback count {item.count}</div>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {steps.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                        {steps.slice(0, 12).map((step, index) => (
                            <span key={`${step}-${index}`} className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#536471]">
                                {formatRuleName(step)}
                            </span>
                        ))}
                    </div>
                )}

                {dependencies.length > 0 && (
                    <div className="mt-4 border-t border-[#e6ecf0] pt-3">
                        <div className="mb-2 text-[11px] font-black uppercase text-[#536471]">Required plugins</div>
                        <div className="flex flex-wrap gap-2">
                            {dependencies.map((dependency, index) => (
                                <span key={`${dependency.sourcePluginId || dependency.localPluginId || index}`} className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#536471]">
                                    {getPluginDependencyLabel(dependency)}
                                </span>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
};

interface PostDetailContentProps {
    post?: Post | null;
    isLoading: boolean;
    hasError?: boolean;
    notFoundTitle: string;
    notFoundMessage: string;
    autoOpenMediaIndex?: number;
}

const PostDetailContent: React.FC<PostDetailContentProps> = ({
    post,
    isLoading,
    hasError,
    notFoundTitle,
    notFoundMessage,
    autoOpenMediaIndex
}) => {
    if (hasError && !post && !isLoading) {
        return <NotFound title={notFoundTitle} message={notFoundMessage} />;
    }

    return (
        <div className="flex-1 w-full bg-white">
            {isLoading && !post ? (
                <PageLoader />
            ) : post ? (
                <>
                    <div className="animate-platinum-in border-b border-[#eff3f4]">
                        <PostCard
                            post={post}
                            isThreadParent={post.type?.toLowerCase() === 'thread'}
                            hideThreadLine={false}
                            isActiveDetail={true}
                            autoOpenMediaIndex={autoOpenMediaIndex}
                        />
                    </div>

                    <FeedExplanationPanel post={post} />

                    <div className="min-h-[400px] bg-white pt-0">
                        <CommentSection postId={post.uuid} />
                    </div>
                </>
            ) : (
                <NotFound title={notFoundTitle} message={notFoundMessage} />
            )}
        </div>
    );
};

export default PostDetailContent;
