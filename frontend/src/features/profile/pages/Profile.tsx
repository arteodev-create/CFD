import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
    Calendar,
    Briefcase,
    DotsThree,
    LinkSimple,
    MapPin,
    NotePencil,
    PlusCircle,
    ShareNetwork,
    X
} from '@phosphor-icons/react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Virtuoso } from 'react-virtuoso';
import { toast } from 'sonner';
import { useAuth } from '@entities/session/model';
import { VerificationBadge } from '@entities/verification';
import { User } from '@entities/user/model';
import { useUserProfile } from '@features/profile/model';
import { PostCard } from '../../post';
import { postApi } from '../../post/api';
import { civicApi } from '@features/civic/api';
import { MODAL_IDS } from '../../../constants/modalIds';
import { useModal } from '../../../contexts/ModalContext';
import { formatIdentityHandle, getExternalHostname, getExternalRedirectUrl, getImageUrl, queryKeys } from '@shared/lib';
import { Avatar, FeedEndState, FeedSkeleton, Lightbox, LoadingSpinner, SEO } from '@shared/ui';
import { cacheManager } from '@features/post/model/cacheManager';
import { useAuthRequiredModal } from '@features/auth';

interface ProfileHeaderRenderOptions {
    title: React.ReactNode;
    subtitle?: string;
    centered?: boolean;
    actions?: React.ReactNode;
}

const tabs = [
    { id: 'posts', label: 'Posts' },
    { id: 'replies', label: 'Replies' },
    { id: 'media', label: 'Media' },
    { id: 'reposts', label: 'Reposts' }
] as const;

type ProfileTabId = typeof tabs[number]['id'];

const normalizeProfileTab = (value?: string | null): ProfileTabId => (
    tabs.some((tab) => tab.id === value) ? value as ProfileTabId : 'posts'
);

const normalizeRouteUsername = (value?: string | null) =>
    value?.replace(/^@+/, '').split('@')[0].trim().toLowerCase() || undefined;

const getSiteBaseUrl = () => (
    process.env.REACT_APP_SITE_URL || (window.location.hostname === 'localhost' ? 'https://arteosocial.com' : window.location.origin)
).replace(/\/$/, '');

const compactText = (value?: string, fallback = 'View this Arteo profile, posts, media, replies, and social activity.') => {
    const cleaned = value?.replace(/\s+/g, ' ').trim();
    if (!cleaned) return fallback;
    return cleaned.length > 180 ? `${cleaned.slice(0, 177)}...` : cleaned;
};

const getPostKey = (post: any, index: number) => post?.uuid || post?.id || `profile-post-${index}`;

const dedupePosts = (items: any[]) => {
    const seen = new Set<string>();
    return items.filter((post, index) => {
        const key = getPostKey(post, index);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

const getCachedProfilePosts = (profileUser: User | null, activeTab: ProfileTabId) => {
    if (!profileUser?.uuid) return [];
    const cachedPosts = cacheManager.getAllPosts();
    return dedupePosts(cachedPosts.filter((post: any) => {
        const authorId = post.userId || post.user?.uuid || post.author?.uuid;
        if (authorId !== profileUser.uuid) return false;
        if (activeTab === 'media') return Boolean((post.media || []).length || post.gifUrl);
        if (activeTab === 'replies') return post.type === 'reply' || post.type === 'comment' || Boolean(post.parentId);
        if (activeTab === 'reposts') return Boolean(post.isRepostedDisplay || post.repostUser);
        return !post.parentId && post.type !== 'reply' && post.type !== 'comment';
    }));
};

const getCachedProfileInitialData = (profileUser: User | null, activeTab: ProfileTabId) => {
    const cachedPosts = getCachedProfilePosts(profileUser, activeTab);
    if (cachedPosts.length === 0) return undefined;
    return {
        pages: [{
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
        }],
        pageParams: [1]
    };
};

const normalizeSocialValue = (platform: string, value?: string) => {
    if (!value) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    const cleanHandle = trimmed.replace(/^@+/, '');
    const baseByPlatform: Record<string, string> = {
        instagram: 'https://instagram.com/',
        twitter: 'https://x.com/',
        x: 'https://x.com/',
        github: 'https://github.com/',
        linkedin: 'https://linkedin.com/in/',
        facebook: 'https://facebook.com/'
    };
    const base = baseByPlatform[platform.toLowerCase()];
    return base ? `${base}${cleanHandle}` : trimmed;
};

const getProfileLinks = (user: User) => {
    const links: Array<{ label: string; url: string; hostname: string }> = [];
    const addLink = (label: string, rawUrl?: string) => {
        const url = normalizeSocialValue(label, rawUrl);
        if (!url) return;
        links.push({ label, url, hostname: getExternalHostname(url) || label });
    };

    addLink('Website', user.website);
    Object.entries(user.socialLinks || {}).forEach(([platform, value]) => addLink(platform, value));
    addLink('GitHub', user.githubHandle);
    addLink('X', user.twitterHandle);
    addLink('Instagram', user.instagramHandle);
    addLink('Facebook', user.facebookHandle);
    addLink('LinkedIn', user.linkedinHandle);

    const seen = new Set<string>();
    return links.filter((link) => {
        const key = link.url.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

const ProfileContent: React.FC<{
    username?: string;
    initialTab?: string;
    autoOpenAvatar?: boolean;
    renderHeader?: (options: ProfileHeaderRenderOptions) => React.ReactNode;
}> = ({ username: propUsername, initialTab, autoOpenAvatar: _autoOpenAvatar, renderHeader }) => {
    const { username: paramUsername } = useParams<{ username: string }>();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedUsername = normalizeRouteUsername(propUsername || paramUsername);
    const { user: authUser, isAuthenticated } = useAuth();
    const authUsername = normalizeRouteUsername(authUser?.username);
    const isOwnProfileRoute = !requestedUsername || (!!authUsername && requestedUsername === authUsername);
    const lookupUsername = requestedUsername || authUser?.username;

    const queryClient = useQueryClient();
    const { openModal } = useModal();
    const openAuthRequiredModal = useAuthRequiredModal();
    const [scrollParent, setScrollParent] = React.useState<HTMLElement | null>(null);
    const requestedTab = normalizeProfileTab(searchParams.get('tab') || initialTab);
    const [activeTab, setActiveTab] = useState<ProfileTabId>(requestedTab);
    const [followState, setFollowState] = useState({ isFollowing: false, followersCount: 0, pending: false });
    const [relationshipList, setRelationshipList] = useState<'followers' | 'following' | null>(null);
    const [stablePosts, setStablePosts] = useState<any[]>([]);

    React.useEffect(() => {
        setActiveTab(requestedTab);
    }, [requestedTab]);

    const handleTabChange = React.useCallback((tabId: ProfileTabId) => {
        setActiveTab(tabId);
        const nextParams = new URLSearchParams(searchParams);
        if (tabId === 'posts') {
            nextParams.delete('tab');
        } else {
            nextParams.set('tab', tabId);
        }
        setSearchParams(nextParams, { replace: false });
    }, [searchParams, setSearchParams]);

    const {
        data: fetchedProfileUser,
        isLoading: isFetchedProfileLoading,
        isError: isFetchedProfileError
    } = useUserProfile(lookupUsername);

    const profileUser = fetchedProfileUser || (isOwnProfileRoute ? authUser : null);
    const profileIsFollowing = Boolean((profileUser as any)?.isFollowing);
    const isProfileLoading = isFetchedProfileLoading && !profileUser;
    const isProfileMissing = (isFetchedProfileError && !profileUser) || !profileUser;
    const isOwnProfile = !!authUser && !!profileUser && authUser.uuid === profileUser.uuid;
    const relationshipQuery = useQuery({
        queryKey: ['profile-relationships', profileUser?.uuid, relationshipList],
        queryFn: async () => {
            if (!profileUser?.uuid || !relationshipList) return { users: [] };
            const response = relationshipList === 'followers'
                ? await civicApi.getFollowers(profileUser.uuid)
                : await civicApi.getFollowing(profileUser.uuid);
            return response?.data || { users: [] };
        },
        enabled: !!profileUser?.uuid && !!relationshipList,
        staleTime: 1000 * 30
    });

    React.useEffect(() => {
        if (!profileUser) return;
        setFollowState({
            isFollowing: profileIsFollowing,
            followersCount: Number(profileUser.followersCount || 0),
            pending: false
        });
    }, [profileUser, profileIsFollowing]);

    const {
        data: infiniteData,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading: isPostsLoading,
        isFetching: isPostsFetching
    } = useInfiniteQuery<any>({
        queryKey: queryKeys.userPostsByTab(String(profileUser?.uuid || lookupUsername || 'unknown'), activeTab),
        queryFn: ({ pageParam = 1 }) =>
            postApi.getUserPosts(profileUser?.uuid || `@${lookupUsername}`, {
                tab: activeTab,
                page: Number(pageParam) || 1,
                limit: 15
            }),
        enabled: !!profileUser?.uuid && !isProfileMissing,
        initialPageParam: 1,
        getNextPageParam: (lastPage) => {
            const pagination = lastPage?.data?.pagination;
            if (!pagination) return undefined;
            const currentPage = Number(pagination.page) || 1;
            const pageLimit = Number(pagination.limit) || 15;
            const total = Number(pagination.total) || 0;
            return currentPage * pageLimit < total ? currentPage + 1 : undefined;
        },
        staleTime: 1000 * 60 * 5,
        gcTime: 30 * 60 * 1000,
        initialData: () => getCachedProfileInitialData(profileUser, activeTab),
        refetchOnMount: false
    });

    React.useLayoutEffect(() => {
        setScrollParent(document.querySelector('[data-main-scroll-container="true"]') as HTMLElement | null);
    }, []);

    const loadNextProfilePage = React.useCallback(() => {
        if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
        }
    }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

    const posts = useMemo(
        () => dedupePosts(infiniteData?.pages.flatMap((page: any) => page?.data?.posts || []) || []),
        [infiniteData]
    );
    const visiblePosts = posts.length > 0 ? posts : ((isPostsLoading || isPostsFetching) ? stablePosts : []);
    const postTotal = infiniteData?.pages[0]?.data?.pagination?.total ?? profileUser?.postsCount ?? 0;

    React.useEffect(() => {
        if (!posts.length) return;
        cacheManager.upsertPosts(posts);
        setStablePosts(posts);
    }, [posts]);

    React.useEffect(() => {
        setStablePosts(getCachedProfilePosts(profileUser, activeTab));
    }, [profileUser, activeTab]);

    const handleEditProfile = () => {
        if (!profileUser) return;
        openModal(MODAL_IDS.EDIT_PROFILE, {
            user: profileUser,
            onUpdate: (updatedUser: User) => {
                queryClient.setQueryData(queryKeys.userProfile(lookupUsername), updatedUser);
                queryClient.invalidateQueries({ queryKey: queryKeys.userProfile(lookupUsername) });
            }
        });
    };

    const handleCreatePost = () => {
        if (!isAuthenticated) {
            openAuthRequiredModal();
            return;
        }
        openModal(MODAL_IDS.CREATE_POST);
    };

    const handleToggleFollow = async () => {
        if (!profileUser?.uuid || followState.pending) return;
        if (!isAuthenticated) {
            openAuthRequiredModal();
            return;
        }
        const nextFollowing = !followState.isFollowing;
        const previous = followState;
        setFollowState({
            isFollowing: nextFollowing,
            followersCount: Math.max(0, previous.followersCount + (nextFollowing ? 1 : -1)),
            pending: true
        });

        try {
            const response = await civicApi.toggleFollow(profileUser.uuid);
            const action = response?.data?.action;
            const confirmedFollowing = action ? action === 'follow' : nextFollowing;
            setFollowState({
                isFollowing: confirmedFollowing,
                followersCount: Math.max(0, previous.followersCount + (confirmedFollowing ? 1 : -1)),
                pending: false
            });
            queryClient.invalidateQueries({ queryKey: queryKeys.userProfile(lookupUsername) });
            queryClient.invalidateQueries({ queryKey: queryKeys.suggestedUsers });
        } catch (error) {
            setFollowState(previous);
            toast.error('Unable to update follow status');
        }
    };

    const handleRelationshipFollow = async (targetUser: User) => {
        if (!targetUser?.uuid || authUser?.uuid === targetUser.uuid) return;
        if (!isAuthenticated) {
            setRelationshipList(null);
            openAuthRequiredModal();
            return;
        }
        try {
            await civicApi.toggleFollow(targetUser.uuid);
            queryClient.invalidateQueries({ queryKey: ['profile-relationships', profileUser?.uuid, 'followers'] });
            queryClient.invalidateQueries({ queryKey: ['profile-relationships', profileUser?.uuid, 'following'] });
            queryClient.invalidateQueries({ queryKey: queryKeys.userProfile(targetUser.username) });
            queryClient.invalidateQueries({ queryKey: queryKeys.suggestedUsers });
        } catch {
            toast.error('Unable to update follow status');
        }
    };

    const handleShareProfile = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            toast.success('Profile link copied');
        } catch {
            toast.info(window.location.href);
        }
    };

    if (isProfileLoading) {
        return (
            <>
                {renderHeader?.({
                    title: lookupUsername ? `@${lookupUsername}` : 'Profile',
                    centered: true
                })}
                <FeedSkeleton count={4} />
            </>
        );
    }

    if (isProfileMissing) {
        return (
            <>
                {renderHeader?.({
                    title: lookupUsername ? `@${lookupUsername}` : 'Profile',
                    centered: true
                })}
                <div className="flex min-h-[60vh] flex-col items-center justify-center px-8 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
                        <DotsThree size={30} weight="bold" />
                    </div>
                    <h2 className="mt-5 text-[26px] font-black leading-tight text-[#0f1419]">Không tìm thấy tài khoản</h2>
                    <p className="mt-3 max-w-[360px] text-[15px] font-medium leading-relaxed text-[#536471]">
                        Tài khoản @{lookupUsername || 'user'} chưa tồn tại hoặc chưa được đồng bộ trên Arteo Social.
                    </p>
                </div>
            </>
        );
    }

    const avatarUrl = profileUser.avatar ? getImageUrl(profileUser.avatar) : null;
    const coverUrl = profileUser.coverPhoto ? getImageUrl(profileUser.coverPhoto) : null;
    const profilePath = `/${profileUser.username}`;
    const profileMediaType = location.pathname.endsWith('/header_photo')
        ? 'header_photo'
        : location.pathname.endsWith('/photo')
            ? 'photo'
            : null;
    const profileMediaUrl = profileMediaType === 'header_photo' ? coverUrl : profileMediaType === 'photo' ? avatarUrl : null;
    const profileMediaPath = profileMediaType ? `${profilePath}/${profileMediaType}` : profilePath;
    const profileLinks = getProfileLinks(profileUser);
    const visibleSkills = Array.isArray(profileUser.skills) ? profileUser.skills.filter(Boolean).slice(0, 5) : [];
    const seoName = profileUser.fullName || profileUser.username;
    const seoHandle = profileUser.username ? `@${profileUser.username}` : '';
    const seoDescription = compactText(profileUser.bio || profileUser.headline || profileUser.professionalCategory, `Follow ${seoName} ${seoHandle} on Arteo.`);
    const canonical = `${getSiteBaseUrl()}${profileMediaPath}`;
    const seoImage = profileMediaUrl || avatarUrl || coverUrl || undefined;
    const seoTitle = profileMediaType === 'header_photo'
        ? `${seoName} header photo on Arteo`
        : profileMediaType === 'photo'
            ? `${seoName} profile photo on Arteo`
            : `${seoName}${seoHandle ? ` (${seoHandle})` : ''}`;
    const sameAs = profileLinks.map((link) => link.url);

    return (
        <>
        <SEO
            title={seoTitle}
            description={seoDescription}
            keywords={`${seoName}, ${seoHandle}, Arteo profile, social profile, creator profile`}
            canonical={canonical}
            image={seoImage}
            type="profile"
            jsonLd={{
                '@context': 'https://schema.org',
                '@type': 'Person',
                name: seoName,
                alternateName: seoHandle || undefined,
                description: seoDescription,
                url: canonical,
                image: seoImage,
                sameAs: sameAs.length ? sameAs : undefined,
                worksFor: profileUser.company ? { '@type': 'Organization', name: profileUser.company } : undefined,
                jobTitle: profileUser.headline || profileUser.professionalCategory || undefined,
                address: profileUser.location ? { '@type': 'PostalAddress', addressLocality: profileUser.location } : undefined
            }}
        />
        <div className="min-h-full bg-white text-[#0f1419]">
            {renderHeader?.({
                title: profileUser.fullName || profileUser.username,
                subtitle: `${postTotal} posts`,
                centered: false,
                actions: (
                    <button
                        type="button"
                        onClick={handleShareProfile}
                        className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#eff3f4]"
                        title="Share profile"
                    >
                        <ShareNetwork size={20} weight="bold" />
                    </button>
                )
            })}

            <section className="border-b border-[#eff3f4]">
                <div className="relative h-[168px] bg-[#f7f9f9]">
                    {coverUrl && (
                        <button
                            type="button"
                            onClick={() => navigate(`${profilePath}/header_photo`)}
                            className="block h-full w-full"
                            aria-label="Open header photo"
                        >
                            <img
                                src={coverUrl}
                                alt=""
                                className="h-full w-full object-cover"
                            />
                        </button>
                    )}
                    {!coverUrl && (
                        <div className="absolute inset-0 bg-[linear-gradient(135deg,#f7f9f9_0%,#eff3f4_52%,#ffffff_100%)]" />
                    )}
                </div>

                <div className="px-4 pb-4">
                    <div className="-mt-[58px] flex items-end justify-between gap-4">
                        <button
                            type="button"
                            onClick={() => avatarUrl && navigate(`${profilePath}/photo`)}
                            className="relative rounded-full border-4 border-white bg-white shadow-[0_1px_2px_rgba(15,20,25,0.08)]"
                        >
                            <Avatar
                                src={profileUser.avatar}
                                username={profileUser.username}
                                seed={profileUser.uuid}
                                size={116}
                                className="rounded-full bg-[#eff3f4]"
                                loading="eager"
                            />
                        </button>

                        <div className="mb-1 flex items-center gap-2">
                            {isOwnProfile ? (
                                <button
                                    type="button"
                                    onClick={handleEditProfile}
                                    className="h-10 rounded-full border border-[#cfd9de] bg-white px-5 text-[15px] font-bold text-[#0f1419] transition-colors hover:bg-[#f7f9f9]"
                                >
                                    Edit profile
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleToggleFollow}
                                    disabled={followState.pending}
                                    className="h-10 rounded-full bg-[#0f1419] px-5 text-[15px] font-bold text-white transition-colors hover:bg-[#272c30]"
                                >
                                    {followState.isFollowing ? 'Following' : 'Follow'}
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="mt-3">
                        <div className="flex min-w-0 items-center gap-2">
                            <h1
                                role="button"
                                tabIndex={0}
                                onClick={() => openModal(MODAL_IDS.PROFILE_ABOUT, { user: profileUser })}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter' || event.key === ' ') {
                                        event.preventDefault();
                                        openModal(MODAL_IDS.PROFILE_ABOUT, { user: profileUser });
                                    }
                                }}
                                className="cursor-pointer truncate text-[27px] font-black leading-tight text-[#0f1419] hover:underline"
                            >
                                {profileUser.fullName || profileUser.username}
                            </h1>
                            <VerificationBadge
                                isVerified={profileUser.isVerified}
                                verificationType={profileUser.verificationType}
                                size={21}
                                className="shrink-0"
                            />
                        </div>
                        <p className="mt-0.5 truncate text-[15px] font-medium leading-5 text-[#536471]">
                            {formatIdentityHandle(profileUser)}
                        </p>
                        {profileUser.pronouns && (
                            <p className="mt-1 text-[14px] font-medium text-[#536471]">
                                {profileUser.pronouns}
                            </p>
                        )}
                        <div className="mt-3 space-y-1.5">
                            {(profileUser.headline || profileUser.professionalCategory) && (
                                <p className="text-[15px] font-semibold leading-5 text-[#0f1419]">
                                    {profileUser.headline || profileUser.professionalCategory}
                                </p>
                            )}

                            {profileUser.bio ? (
                                <p className="whitespace-pre-line text-[15px] font-normal leading-5 text-[#0f1419]">
                                    {profileUser.bio}
                                </p>
                            ) : isOwnProfile ? (
                                <button
                                    type="button"
                                    onClick={handleEditProfile}
                                    className="inline-flex max-w-full items-center gap-2 text-left text-[15px] font-medium leading-5 text-[#536471] hover:text-[#0f1419]"
                                >
                                    <NotePencil size={17} weight="bold" className="shrink-0" />
                                    <span className="truncate">Add a bio to introduce yourself</span>
                                </button>
                            ) : null}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px] leading-5 text-[#536471]">
                            {profileUser.company && (
                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                    <Briefcase size={17} weight="regular" className="shrink-0" />
                                    <span className="truncate">{profileUser.company}</span>
                                </span>
                            )}
                            {profileUser.location && (
                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                    <MapPin size={17} weight="regular" className="shrink-0" />
                                    <span className="truncate">{profileUser.location}</span>
                                </span>
                            )}
                            {profileUser.createdAt && (
                                <span className="inline-flex min-w-0 items-center gap-1.5">
                                    <Calendar size={17} weight="regular" className="shrink-0" />
                                    <span className="truncate">Joined {new Date(profileUser.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
                                </span>
                            )}
                            {profileLinks.slice(0, 1).map((link) => (
                                <a
                                    key={`${link.label}-${link.url}`}
                                    href={getExternalRedirectUrl(link.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-[#1d9bf0] hover:underline"
                                >
                                    <LinkSimple size={17} weight="regular" className="shrink-0" />
                                    <span className="truncate">{link.hostname}</span>
                                </a>
                            ))}
                        </div>

                        {profileLinks.length > 1 && (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[14px] leading-5">
                                {profileLinks.slice(1, 4).map((link) => (
                                    <a
                                        key={`${link.label}-${link.url}`}
                                        href={getExternalRedirectUrl(link.url)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex max-w-full items-center gap-1.5 font-semibold text-[#1d9bf0] hover:underline"
                                    >
                                        <LinkSimple size={15} weight="regular" className="shrink-0" />
                                        <span className="truncate">{link.hostname}</span>
                                    </a>
                                ))}
                            </div>
                        )}

                        {visibleSkills.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                                {visibleSkills.map((skill) => (
                                    <span key={skill} className="rounded-full bg-[#f7f9f9] px-3 py-1 text-[12px] font-bold text-[#536471]">
                                        {skill}
                                    </span>
                                ))}
                            </div>
                        )}

                        <div className="mt-3 flex items-center gap-5 text-[15px] text-[#536471]">
                            <button
                                type="button"
                                onClick={() => setRelationshipList('following')}
                                className="inline-flex items-baseline gap-1 hover:underline"
                            >
                                <strong className="font-bold text-[#0f1419]">{profileUser.followingCount || 0}</strong>
                                <span>Following</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setRelationshipList('followers')}
                                className="inline-flex items-baseline gap-1 hover:underline"
                            >
                                <strong className="font-bold text-[#0f1419]">{followState.followersCount || 0}</strong>
                                <span>Followers</span>
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            {relationshipList && (
                <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-4" onClick={() => setRelationshipList(null)}>
                    <div className="max-h-[78vh] w-full max-w-[520px] overflow-hidden rounded-[18px] bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="grid h-[62px] grid-cols-[44px_1fr_44px] border-b border-[#eff3f4]">
                            <div />
                            <div className="grid grid-cols-2">
                                <button
                                    type="button"
                                    onClick={() => setRelationshipList('followers')}
                                    className="relative flex flex-col items-center justify-center text-center"
                                >
                                    <span className={`text-[16px] font-black ${relationshipList === 'followers' ? 'text-[#0f1419]' : 'text-[#8a8f93]'}`}>
                                        Followers
                                    </span>
                                    <span className="mt-0.5 text-[12px] font-medium text-[#536471]">
                                        {followState.followersCount || 0}
                                    </span>
                                    {relationshipList === 'followers' && <span className="absolute bottom-0 h-[1px] w-full bg-[#0f1419]" />}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setRelationshipList('following')}
                                    className="relative flex flex-col items-center justify-center text-center"
                                >
                                    <span className={`text-[16px] font-black ${relationshipList === 'following' ? 'text-[#0f1419]' : 'text-[#8a8f93]'}`}>
                                        Following
                                    </span>
                                    <span className="mt-0.5 text-[12px] font-medium text-[#536471]">
                                        {profileUser.followingCount || 0}
                                    </span>
                                    {relationshipList === 'following' && <span className="absolute bottom-0 h-[1px] w-full bg-[#0f1419]" />}
                                </button>
                            </div>
                            <button type="button" onClick={() => setRelationshipList(null)} className="flex h-full items-center justify-center hover:bg-[#f7f9f9]">
                                <X size={20} weight="bold" />
                            </button>
                        </div>
                        <div className="max-h-[calc(78vh-56px)] overflow-y-auto">
                            {relationshipQuery.isLoading ? (
                                <div className="py-10"><LoadingSpinner size="sm" label="Loading..." /></div>
                            ) : (relationshipQuery.data?.users || []).length === 0 ? (
                                <div className="px-5 py-10 text-center text-[14px] font-bold text-[#536471]">
                                    No {relationshipList} yet
                                </div>
                            ) : (
                                relationshipQuery.data.users.map((item: User) => (
                                    <div
                                        key={item.uuid}
                                        className="flex w-full items-center gap-3 border-b border-[#eff3f4] px-4 py-4 text-left last:border-b-0"
                                    >
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setRelationshipList(null);
                                                navigate(`/${item.username}`);
                                            }}
                                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                                        >
                                            <Avatar src={item.avatar} username={item.username} seed={item.uuid} size={44} className="shrink-0 rounded-full" />
                                            <span className="min-w-0">
                                            <span className="block truncate text-[15px] font-black text-[#0f1419]">{item.fullName || item.username}</span>
                                            <span className="block truncate text-[13px] font-medium text-[#536471]">{formatIdentityHandle(item)}</span>
                                            </span>
                                        </button>
                                        {authUser?.uuid !== item.uuid && (
                                            <button
                                                type="button"
                                                onClick={() => handleRelationshipFollow(item)}
                                                className="h-10 shrink-0 rounded-[10px] bg-[#0f1419] px-5 text-[15px] font-black text-white hover:bg-[#272c30]"
                                            >
                                                {(item as any).isFollowing ? 'Following' : relationshipList === 'followers' ? 'Follow back' : 'Follow'}
                                            </button>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {isOwnProfile && (profileUser.postsCount || 0) === 0 && (
                <section className="border-b border-[#eff3f4] px-4 py-4">
                    <button
                        type="button"
                        onClick={handleCreatePost}
                        className="flex w-full items-center gap-3 rounded-[8px] bg-[#f7f9f9] px-4 py-4 text-left transition-colors hover:bg-[#eff3f4]"
                    >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#0f1419]">
                            <PlusCircle size={22} weight="bold" />
                        </span>
                        <span className="min-w-0">
                            <span className="block text-[15px] font-bold text-[#0f1419]">Create your first post</span>
                            <span className="mt-0.5 block text-[13px] font-medium text-[#536471]">Share something with your Arteo network.</span>
                        </span>
                    </button>
                </section>
            )}

            <div className="sticky top-0 z-30 grid grid-cols-4 border-b border-[#eff3f4] bg-white/90 backdrop-blur-md">
                {tabs.map(tab => {
                    const active = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => handleTabChange(tab.id)}
                            className="relative flex h-12 items-center justify-center text-[15px] font-bold text-[#536471] transition-colors hover:bg-[#f7f9f9]"
                            aria-current={active ? 'page' : undefined}
                        >
                            <span className={active ? 'text-[#0f1419]' : ''}>{tab.label}</span>
                            {active && <span className="absolute bottom-0 h-1 w-14 rounded-full bg-[#0f1419]" />}
                        </button>
                    );
                })}
            </div>

            <section className="min-h-[420px]">
                {visiblePosts.length === 0 && (isPostsLoading || isPostsFetching) ? (
                    <FeedSkeleton count={4} />
                ) : visiblePosts.length === 0 ? (
                    <div className="flex min-h-[340px] flex-col items-center justify-center px-8 text-center">
                        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
                            {activeTab === 'posts' ? (
                                <NotePencil size={24} weight="bold" />
                            ) : (
                                <DotsThree size={24} weight="bold" />
                            )}
                        </div>
                        <h2 className="text-[25px] font-black text-[#0f1419]">
                            {activeTab === 'posts' ? 'No posts yet' : `No ${activeTab} yet`}
                        </h2>
                        <p className="mt-2 max-w-[330px] text-[15px] font-medium leading-relaxed text-[#536471]">
                            {isOwnProfile && activeTab === 'posts'
                                ? 'When you publish something, it will show up here.'
                                : 'Nothing to show in this tab right now.'}
                        </p>
                    </div>
                ) : (
                    <Virtuoso
                        customScrollParent={scrollParent || undefined}
                        data={visiblePosts}
                        computeItemKey={(index, post: any) => getPostKey(post, index)}
                        increaseViewportBy={{ top: 700, bottom: 1400 }}
                        overscan={{ main: 600, reverse: 300 }}
                        endReached={loadNextProfilePage}
                        rangeChanged={(range) => {
                            if (range.endIndex >= visiblePosts.length - 5) loadNextProfilePage();
                        }}
                        itemContent={(_index, post: any) => <PostCard post={post} />}
                        components={{
                            Footer: () => (
                                <div>
                                    {isFetchingNextPage && <FeedSkeleton count={2} mediaEvery={2} />}
                                    {!hasNextPage && visiblePosts.length > 0 && <FeedEndState />}
                                    <div className="h-16" />
                                </div>
                            )
                        }}
                    />
                )}
            </section>
        </div>
        {profileMediaUrl && profileMediaType && (
            <Lightbox
                isOpen
                onClose={() => navigate(profilePath, { replace: true })}
                mediaUrls={[profileMediaUrl]}
                initialIndex={0}
                pageUrlBuilder={() => profileMediaPath}
                shareUrl={canonical}
            />
        )}
        </>
    );
};

export default ProfileContent;
