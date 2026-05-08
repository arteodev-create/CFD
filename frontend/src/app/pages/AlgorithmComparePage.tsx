import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '@widgets/layout/PageHeader';
import { algorithmApi } from '@features/algorithm/api';
import { postApi } from '@features/post/api';
import { LoadingSpinner, SEO } from '@shared/ui';
import type { Post } from '@entities/post/model';

const FEED_COMPARE_LIMIT = 20;

const extractAlgorithms = (response: any): any[] => {
  if (!response) return [];
  return response.data?.algorithms || response.algorithms || (Array.isArray(response.data) ? response.data : []);
};

const extractPosts = (response: any): Post[] => response?.data?.posts || response?.posts || [];

const getAlgoName = (algo: any) => algo?.name || algo?.title || 'Untitled feed';
const getAlgoId = (algo: any) => algo?.uuid || algo?.id || '';

const uniqueAlgorithms = (algorithms: any[]) => {
  const seen = new Map<string, any>();
  algorithms.forEach((algo) => {
    const key = String(algo.installedFromId || algo.name || algo.uuid || '').toLowerCase();
    if (!key) return;
    const current = seen.get(key);
    if (!current || Boolean(algo.isActive) || Boolean(algo.isPinned)) {
      seen.set(key, algo);
    }
  });
  return Array.from(seen.values()).sort((a, b) => {
    const pinA = Number(a.pinOrder || a.pin_order || 999);
    const pinB = Number(b.pinOrder || b.pin_order || 999);
    if (pinA !== pinB) return pinA - pinB;
    return getAlgoName(a).localeCompare(getAlgoName(b));
  });
};

const getReasonText = (post: Post) => {
  const explanation = post._whiteBoxExplanation;
  const path = explanation && Array.isArray(explanation.path) ? explanation.path : [];
  const reasons = path
    .map((item: any) => {
      const delta = typeof item.scoreDelta === 'number' ? `${item.scoreDelta > 0 ? '+' : ''}${item.scoreDelta}` : '';
      const label = item.reasoning || item.step || item.kind;
      return [label, delta].filter(Boolean).join(' ');
    })
    .filter(Boolean)
    .slice(0, 3);

  if (reasons.length) return reasons.join(' / ');
  if (post.topic) return `Topic: ${post.topic}`;
  return 'No white-box reason returned for this post.';
};

const getPostTitle = (post: Post) => {
  const content = String(post.content || '').replace(/\s+/g, ' ').trim();
  return content.length > 120 ? `${content.slice(0, 120)}...` : content || 'Media post';
};

const FeedRankList: React.FC<{
  title: string;
  posts: Post[];
  otherPosts: Post[];
  isLoading: boolean;
}> = ({ title, posts, otherPosts, isLoading }) => {
  const otherIds = useMemo(() => new Set(otherPosts.map((post) => post.uuid)), [otherPosts]);

  return (
    <section className="min-w-0 border border-[#eff3f4] bg-white">
      <div className="border-b border-[#eff3f4] px-4 py-3">
        <h2 className="text-[16px] font-black text-[#0f1419]">{title}</h2>
        <p className="text-[12px] font-bold text-[#536471]">Top {FEED_COMPARE_LIMIT} ranked posts</p>
      </div>

      {isLoading ? (
        <div className="py-10">
          <LoadingSpinner size="md" />
        </div>
      ) : posts.length === 0 ? (
        <div className="px-4 py-10 text-center text-[14px] font-bold text-[#536471]">No posts returned.</div>
      ) : (
        <div className="divide-y divide-[#eff3f4]">
          {posts.map((post, index) => {
            const author = post.user || post.author;
            const onlyHere = !otherIds.has(post.uuid);
            return (
              <article key={post.uuid || index} className="px-4 py-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#eff3f4] text-[13px] font-black text-[#536471]">
                    {index + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[14px] font-black text-[#0f1419]">
                        {author?.fullName || author?.username || 'Unknown author'}
                      </span>
                      {onlyHere && (
                        <span className="rounded-full bg-[#e8f5fd] px-2 py-0.5 text-[11px] font-black text-[#1d9bf0]">
                          different
                        </span>
                      )}
                      {post._whiteBoxExplanation?.totalScore !== undefined && (
                        <span className="text-[12px] font-bold text-[#536471]">
                          score {post._whiteBoxExplanation.totalScore}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[14px] leading-snug text-[#0f1419]">{getPostTitle(post)}</p>
                    <p className="mt-2 text-[12px] font-semibold leading-snug text-[#536471]">{getReasonText(post)}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

const AlgorithmComparePage: React.FC = () => {
  const [leftId, setLeftId] = useState('');
  const [rightId, setRightId] = useState('');

  const { data: algorithmsResponse, isLoading: isLoadingAlgorithms } = useQuery({
    queryKey: ['algorithm-compare', 'algorithms'],
    queryFn: () => algorithmApi.getAllAlgorithms(),
    staleTime: 1000 * 60 * 5,
  });

  const algorithms = useMemo(() => uniqueAlgorithms(extractAlgorithms(algorithmsResponse)), [algorithmsResponse]);

  useEffect(() => {
    if (!algorithms.length) return;
    if (!leftId) setLeftId(getAlgoId(algorithms[0]));
    if (!rightId) setRightId(getAlgoId(algorithms[1] || algorithms[0]));
  }, [algorithms, leftId, rightId]);

  const leftAlgo = algorithms.find((algo) => getAlgoId(algo) === leftId);
  const rightAlgo = algorithms.find((algo) => getAlgoId(algo) === rightId);

  const leftQuery = useQuery({
    queryKey: ['algorithm-compare', 'feed', leftId],
    queryFn: () => postApi.getFeed({ page: 1, limit: FEED_COMPARE_LIMIT, algorithmId: leftId }),
    enabled: Boolean(leftId),
    staleTime: 1000 * 30,
  });

  const rightQuery = useQuery({
    queryKey: ['algorithm-compare', 'feed', rightId],
    queryFn: () => postApi.getFeed({ page: 1, limit: FEED_COMPARE_LIMIT, algorithmId: rightId }),
    enabled: Boolean(rightId),
    staleTime: 1000 * 30,
  });

  const leftPosts = useMemo(() => extractPosts(leftQuery.data), [leftQuery.data]);
  const rightPosts = useMemo(() => extractPosts(rightQuery.data), [rightQuery.data]);
  const leftIds = useMemo(() => new Set(leftPosts.map((post) => post.uuid)), [leftPosts]);
  const rightIds = useMemo(() => new Set(rightPosts.map((post) => post.uuid)), [rightPosts]);
  const sharedCount = leftPosts.filter((post) => rightIds.has(post.uuid)).length;
  const leftOnlyCount = leftPosts.filter((post) => !rightIds.has(post.uuid)).length;
  const rightOnlyCount = rightPosts.filter((post) => !leftIds.has(post.uuid)).length;

  return (
    <>
      <SEO title="Compare feeds" description="Compare two Arteo feed rankings side by side." />
      <PageHeader title="Compare feeds" subtitle="Debug top 20 ranking differences" showBackButton />

      <div className="border-b border-[#eff3f4] bg-white px-4 py-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="grid gap-1 text-[13px] font-black text-[#0f1419]">
            Feed A
            <select
              value={leftId}
              onChange={(event) => setLeftId(event.target.value)}
              className="h-11 rounded-full border border-[#d1d9e0] bg-white px-4 text-[15px] font-bold outline-none focus:border-[#1d9bf0]"
            >
              {algorithms.map((algo) => (
                <option key={`left-${getAlgoId(algo)}`} value={getAlgoId(algo)}>
                  {getAlgoName(algo)}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-[13px] font-black text-[#0f1419]">
            Feed B
            <select
              value={rightId}
              onChange={(event) => setRightId(event.target.value)}
              className="h-11 rounded-full border border-[#d1d9e0] bg-white px-4 text-[15px] font-bold outline-none focus:border-[#1d9bf0]"
            >
              {algorithms.map((algo) => (
                <option key={`right-${getAlgoId(algo)}`} value={getAlgoId(algo)}>
                  {getAlgoName(algo)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-[12px] font-black text-[#536471]">
          <span className="rounded-full bg-[#eff3f4] px-3 py-1">Same posts: {sharedCount}</span>
          <span className="rounded-full bg-[#eff3f4] px-3 py-1">Only A: {leftOnlyCount}</span>
          <span className="rounded-full bg-[#eff3f4] px-3 py-1">Only B: {rightOnlyCount}</span>
        </div>
      </div>

      {isLoadingAlgorithms ? (
        <div className="py-12">
          <LoadingSpinner size="lg" />
        </div>
      ) : algorithms.length === 0 ? (
        <div className="px-4 py-12 text-center text-[15px] font-bold text-[#536471]">
          No installed feeds available to compare.
        </div>
      ) : (
        <div className="grid gap-4 bg-[#f7f9f9] p-4 lg:grid-cols-2">
          <FeedRankList
            title={getAlgoName(leftAlgo)}
            posts={leftPosts}
            otherPosts={rightPosts}
            isLoading={leftQuery.isLoading || leftQuery.isFetching}
          />
          <FeedRankList
            title={getAlgoName(rightAlgo)}
            posts={rightPosts}
            otherPosts={leftPosts}
            isLoading={rightQuery.isLoading || rightQuery.isFetching}
          />
        </div>
      )}
    </>
  );
};

export default AlgorithmComparePage;
