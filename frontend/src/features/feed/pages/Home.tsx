import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { NotePencil } from '@phosphor-icons/react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Virtuoso } from 'react-virtuoso';
import { PostCard } from '@features/post';
import { FeedSkeleton } from '@shared/ui';
import { useAuthStore } from '@entities/session/model';
import { useAlgorithms } from '@features/algorithm/model/AlgorithmContext';
import { EmptyState } from '@shared/ui';
import { EMPTY_STATE_CODES } from '@constants/emptyStates';
import { useTranslation } from 'react-i18next';
import { postApi } from '@features/post/api';
import { queryKeys } from '@shared/lib';
import type { PostsPage } from '@entities/post/model/types';
import { useModal } from '../../../contexts/ModalContext';
import { MODAL_IDS } from '../../../constants/modalIds';
import { cacheManager } from '@features/post/model/cacheManager';
import { useAuthRequiredModal } from '@features/auth';

const FEED_RANKING_VERSION = 'rank-v8';
const FEED_PAGE_SIZE = 90;
const DEV_FALLBACK_POST_UUID = '22222222-2222-2222-2222-222222222222';
const getPostIdentity = (post: any) => {
  const stableId = post?.uuid || post?.routeId || post?.shortId || post?.id || post?._id;
  if (stableId) return stableId;
  const fallback = [post?.user?.uuid || post?.author?.uuid || post?.userId, post?.createdAt, post?.content]
    .filter(Boolean)
    .join(':');
  return fallback || undefined;
};
const getPostKey = (post: any, index: number) => getPostIdentity(post) || `post-${index}`;
const WHO_TO_FOLLOW_ITEM = { __feedItemType: 'who-to-follow', uuid: 'feed-inline-who-to-follow' };
const isDevFallbackPost = (post: any) => post?.uuid === DEV_FALLBACK_POST_UUID || String(post?.content || '').startsWith('Welcome to Arteo local dev.');

const getInlineSuggestionIndex = (feedKey: string, count: number) => {
  if (count <= 2) return count;
  let hash = 0;
  for (let index = 0; index < feedKey.length; index += 1) {
    hash = ((hash << 5) - hash + feedKey.charCodeAt(index)) | 0;
  }
  return 2 + (Math.abs(hash) % Math.max(1, Math.min(count - 1, 5)));
};

const dedupePosts = (items: any[]) => {
  const seen = new Set<string>();
  return items.filter((post, index) => {
    if (isDevFallbackPost(post)) return false;
    const key = getPostKey(post, index);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const getCachedFeedInitialData = (feedKey: string) => {
  const cachedPosts = getCachedFeedPosts(feedKey);
  if (cachedPosts.length === 0) return undefined;

  return {
    pages: [
      {
        success: true,
        data: {
          posts: cachedPosts,
          pagination: {
            page: 1,
            pages: 1,
            total: cachedPosts.length,
            limit: cachedPosts.length
          }
        }
      }
    ],
    pageParams: [1]
  };
};

const getCachedFeedPosts = (feedKey: string) => dedupePosts(cacheManager.getFeedCache(feedKey));

interface HomeFeedProps {
  inlineSuggestion?: React.ReactNode;
}

const HomeFeed: React.FC<HomeFeedProps> = ({ inlineSuggestion }) => {
  const { isAuthenticated } = useAuthStore();
  const { activeAlgoUuid, isLoading: isAlgorithmLoading } = useAlgorithms();
  const { openModal } = useModal();
  const openAuthRequiredModal = useAuthRequiredModal();
  const [scrollParent, setScrollParent] = useState<HTMLElement | null>(null);
  const [hiddenPostIds, setHiddenPostIds] = useState<Set<string>>(() => new Set());
  const [replacementPosts, setReplacementPosts] = useState<any[]>([]);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const feedAlgorithmId = activeAlgoUuid && activeAlgoUuid !== '-1' ? activeAlgoUuid : undefined;
  const feedKey = feedAlgorithmId || 'active-default';
  const feedQueryKey = `${feedKey}:${FEED_RANKING_VERSION}:${refreshNonce}`;
  const [stablePosts, setStablePosts] = useState<any[]>(() => getCachedFeedPosts(feedQueryKey));

  const {
    data,
    isPending: isFeedPending,
    error,
    refetch
  } = useInfiniteQuery<any>({
    queryKey: queryKeys.feedByAlgo(feedQueryKey),
    queryFn: async ({ pageParam = 1 }) => {
      return postApi.getFeed({
        page: Number(pageParam) || 1,
        limit: FEED_PAGE_SIZE,
        algorithmId: feedAlgorithmId,
        refresh: refreshNonce || undefined
      });
    },
    initialPageParam: 1,
    getNextPageParam: () => undefined,
    enabled: !isAlgorithmLoading,
    staleTime: 1000 * 30,
    gcTime: 1000 * 60 * 10,
    initialData: () => getCachedFeedInitialData(feedQueryKey),
    initialDataUpdatedAt: 0,
    refetchOnMount: true,
  });

  const posts = useMemo(() => {
    const pagePosts = data?.pages.flatMap((page) => (page?.data as PostsPage | undefined)?.posts || []) || [];
    return dedupePosts([...pagePosts, ...replacementPosts]).filter((post: any) => !hiddenPostIds.has(getPostIdentity(post)));
  }, [data, hiddenPostIds, replacementPosts]);

  useEffect(() => {
    if (posts.length > 0) {
      setStablePosts(posts);
    }
  }, [posts]);

  const visiblePosts = posts.length > 0 ? posts : stablePosts;
  const feedItems = useMemo(() => {
    if (visiblePosts.length === 0) return [];
    if (!inlineSuggestion) return visiblePosts;
    const insertAt = getInlineSuggestionIndex(feedQueryKey, visiblePosts.length);
    return [
      ...visiblePosts.slice(0, insertAt),
      WHO_TO_FOLLOW_ITEM,
      ...visiblePosts.slice(insertAt)
    ];
  }, [feedQueryKey, inlineSuggestion, visiblePosts]);

  useEffect(() => {
    if (!posts.length) return;
    cacheManager.upsertPosts(posts);
    cacheManager.setFeedCache(posts, feedQueryKey);
  }, [feedQueryKey, posts]);

  useEffect(() => {
    setHiddenPostIds(new Set());
    setReplacementPosts([]);
    setStablePosts(getCachedFeedPosts(feedQueryKey));
  }, [feedQueryKey]);

  useLayoutEffect(() => {
    setScrollParent(document.querySelector('[data-main-scroll-container="true"]') as HTMLElement | null);
  }, []);

  const handleFeedbackHidden = useCallback((postId: string) => {
    setHiddenPostIds((current) => {
      const next = new Set(current);
      next.add(postId);
      return next;
    });
    setReplacementPosts((current) => {
      const visibleIds = new Set([...posts.map(getPostIdentity), ...current.map(getPostIdentity), postId].filter(Boolean));
      const candidate = cacheManager.getAllPosts().find((post: any) => {
        const postIdentity = getPostIdentity(post);
        if (!postIdentity || visibleIds.has(postIdentity) || hiddenPostIds.has(postIdentity)) return false;
        if (isDevFallbackPost(post)) return false;
        return !post.parentId && post.type !== 'reply' && post.type !== 'comment';
      });
      return candidate ? [...current, candidate] : current;
    });
  }, [hiddenPostIds, posts]);

  const handleFeedbackUndo = useCallback((postId: string) => {
    setHiddenPostIds((current) => {
      const next = new Set(current);
      next.delete(postId);
      return next;
    });
  }, []);

  const handleRefreshBatch = useCallback(() => {
    setHiddenPostIds(new Set());
    setReplacementPosts([]);
    setStablePosts([]);
    setRefreshNonce(Date.now());
    scrollParent?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [scrollParent]);

  return (
    <div className="w-full flex-1">
        {isAlgorithmLoading || (isFeedPending && !visiblePosts.length) ? (
          <LoadingView key="loading" />
        ) : error ? (
          <ErrorView key="error" onRetry={() => refetch()} />
        ) : visiblePosts.length === 0 ? (
          <EmptyFeedView onCreate={() => isAuthenticated ? openModal(MODAL_IDS.CREATE_POST) : openAuthRequiredModal()} />
        ) : (
          <Virtuoso
            customScrollParent={scrollParent || undefined}
            data={feedItems}
            computeItemKey={(index, item: any) => item.__feedItemType || getPostKey(item, index)}
            increaseViewportBy={{ top: 800, bottom: 800 }}
            overscan={{ main: 700, reverse: 350 }}
            itemContent={(_index, item: any) => {
              if (item.__feedItemType === 'who-to-follow') {
                return inlineSuggestion;
              }

              return (
                <PostCard
                  post={item}
                  onFeedbackHidden={handleFeedbackHidden}
                  onFeedbackUndo={handleFeedbackUndo}
                />
              );
            }}
            components={{
              Footer: () => (
                <div className="border-t border-[#eff3f4] px-6 py-8 text-center">
                  <button
                    type="button"
                    onClick={handleRefreshBatch}
                    disabled={isFeedPending}
                    className="h-11 rounded-full bg-[#0f1419] px-6 text-[15px] font-bold text-white transition-colors hover:bg-[#272c30] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Load new posts
                  </button>
                  <div className="h-20" />
                </div>
              )
            }}
          />
        )}
    </div>
  );
};

const LoadingView = () => (
  <FeedSkeleton count={5} />
);

const ErrorView = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <EmptyState
      type={EMPTY_STATE_CODES.CONNECTION_ERROR}
      action={{
        label: t('common.retry_now'),
        onClick: onRetry
      }}
    />
  );
};

const EmptyFeedView = ({ onCreate }: { onCreate: () => void }) => (
  <div className="flex min-h-[55vh] flex-col items-center justify-center px-8 py-16 text-center">
    <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
      <NotePencil size={30} weight="bold" />
    </div>
    <h2 className="text-[26px] font-black leading-tight text-[#0f1419]">No posts in this feed yet</h2>
    <p className="mt-3 max-w-[360px] text-[15px] font-medium leading-relaxed text-[#536471]">
      Create the first post or follow more people so Arteo can start filling your Home.
    </p>
    <button
      onClick={onCreate}
      className="mt-7 h-11 rounded-full bg-[#0f1419] px-6 text-[15px] font-bold text-white transition-colors hover:bg-[#272c30]"
    >
      Create post
    </button>
  </div>
);

export default HomeFeed;
