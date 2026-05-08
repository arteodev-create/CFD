import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { userApi } from '@entities/user/api';
import { VerificationBadge } from '../../verification';
import { Avatar } from '@shared/ui';
import { Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { formatIdentityHandle, queryKeys } from '@shared/lib';
import { CivicService } from '@services/civic.service';
import { useAuth } from '@entities/session/model';
import { User } from '../model';
import { useNavigate } from 'react-router-dom';

interface UserHoverCardProps {
    username: string;
    children: React.ReactNode;
    user?: Partial<User> | null;
}

const UserHoverCard: React.FC<UserHoverCardProps> = ({ username, children, user: initialUser }) => {
    const [isVisible, setIsVisible] = useState(false);
    const [cardPosition, setCardPosition] = useState({ top: 0, left: 0 });
    const [isFollowing, setIsFollowing] = useState(Boolean(initialUser?.isFollowing));
    const [followersCount, setFollowersCount] = useState(Number(initialUser?.followersCount || 0));
    const openTimer = useRef<number | null>(null);
    const closeTimer = useRef<number | null>(null);
    const triggerRef = useRef<HTMLSpanElement | null>(null);
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const { user: authUser } = useAuth();
    const cleanUsername = username?.replace(/^@/, '').split('@')[0];

    const { data: profileData, isLoading } = useQuery({
        queryKey: queryKeys.hoverProfile(cleanUsername),
        queryFn: () => userApi.getProfileByUsername(cleanUsername),
        enabled: isVisible && !!cleanUsername,
        staleTime: 1000 * 60 * 5,
    });

    const user = useMemo(() => ({ ...(initialUser || {}), ...(profileData || {}) }) as Partial<User>, [initialUser, profileData]);
    const canFollow = !!authUser && !!user?.uuid && authUser.uuid !== user.uuid;
    const visibleFollowersCount = profileData?.followersCount ?? followersCount;

    useEffect(() => () => {
        if (openTimer.current) window.clearTimeout(openTimer.current);
        if (closeTimer.current) window.clearTimeout(closeTimer.current);
    }, []);

    const clearHoverTimers = () => {
        if (openTimer.current) {
            window.clearTimeout(openTimer.current);
            openTimer.current = null;
        }
        if (closeTimer.current) window.clearTimeout(closeTimer.current);
        closeTimer.current = null;
    };

    const showCardNow = () => {
        clearHoverTimers();
        const rect = triggerRef.current?.getBoundingClientRect();
        if (rect) {
            const width = 320;
            const gap = 8;
            const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
            const openAbove = rect.bottom + 310 > window.innerHeight && rect.top > 320;
            const top = openAbove ? Math.max(12, rect.top - 310 - gap) : Math.min(rect.bottom + gap, window.innerHeight - 310 - 12);
            setCardPosition({ top, left });
        }
        setIsVisible(true);
    };

    const scheduleShowCard = () => {
        clearHoverTimers();
        openTimer.current = window.setTimeout(showCardNow, 420);
    };

    const hideCard = () => {
        if (openTimer.current) {
            window.clearTimeout(openTimer.current);
            openTimer.current = null;
        }
        closeTimer.current = window.setTimeout(() => setIsVisible(false), 180);
    };

    const keepCardOpen = () => {
        clearHoverTimers();
    };

    const openProfile = () => {
        if (cleanUsername) navigate(`/${cleanUsername}`);
    };

    const toggleFollow = async (event: React.MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!user?.uuid || !canFollow) return;

        const next = !isFollowing;
        setIsFollowing(next);
        setFollowersCount(prev => Math.max(0, prev + (next ? 1 : -1)));
        try {
            const response = await CivicService.toggleFollow(user.uuid);
            const action = (response as any)?.data?.action;
            const confirmed = action ? action === 'follow' : next;
            setIsFollowing(confirmed);
            queryClient.invalidateQueries({ queryKey: queryKeys.hoverProfile(cleanUsername) });
            queryClient.invalidateQueries({ queryKey: queryKeys.userProfile(cleanUsername) });
        } catch {
            setIsFollowing(!next);
            setFollowersCount(prev => Math.max(0, prev + (next ? -1 : 1)));
        }
    };

    return (
        <span
            ref={triggerRef}
            className="relative inline-block"
            onMouseEnter={scheduleShowCard}
            onMouseLeave={hideCard}
            onFocus={showCardNow}
            onBlur={hideCard}
        >
            {children}

            {isVisible && createPortal((
                <div
                    className="fixed z-[10050] w-[320px] overflow-hidden rounded-[8px] border border-[#cfd9de] bg-white shadow-[0_18px_48px_rgba(15,20,25,0.18)] animate-in fade-in zoom-in-95 duration-150"
                    style={{ top: cardPosition.top, left: cardPosition.left }}
                    onMouseEnter={keepCardOpen}
                    onMouseLeave={hideCard}
                    onClick={(event) => event.stopPropagation()}
                >
                    {isLoading ? (
                        <div className="p-4">
                            <div className="h-20 rounded-t-[8px] bg-[#eff3f4]" />
                            <div className="-mt-8 h-16 w-16 rounded-full border-4 border-white bg-[#dbe3e7]" />
                            <div className="mt-3 h-4 w-36 rounded-full bg-[#eff3f4]" />
                            <div className="mt-2 h-3 w-52 rounded-full bg-[#eff3f4]" />
                        </div>
                    ) : user ? (
                        <div>
                            <div className="h-20 bg-[#eff3f4]">
                                {user.coverPhoto && <img src={user.coverPhoto} alt="" className="h-full w-full object-cover" />}
                            </div>
                            <div className="px-4 pb-4">
                            <div className="-mt-8 flex items-start justify-between">
                                <Avatar
                                    src={user.avatar}
                                    username={user.username}
                                    seed={user.uuid}
                                    size="lg"
                                    className="rounded-full border-4 border-white bg-[#eff3f4]"
                                />
                                {canFollow && (
                                    <button
                                        onClick={toggleFollow}
                                        className={`mt-2 rounded-full border px-4 py-1.5 text-[14px] font-black transition-colors ${
                                            isFollowing
                                                ? 'border-[#cfd9de] bg-white text-[#0f1419] hover:border-red-200 hover:text-red-500'
                                                : 'border-[#0f1419] bg-[#0f1419] text-white hover:opacity-90'
                                        }`}
                                    >
                                        {isFollowing ? 'Following' : 'Follow'}
                                    </button>
                                )}
                            </div>

                            <div className="mt-3">
                                <div className="flex items-center gap-1">
                                    <h4 onClick={openProfile} className="cursor-pointer truncate text-[18px] font-black leading-tight text-[#0f1419] hover:underline">
                                        {user.fullName || user.username}
                                    </h4>
                                    <VerificationBadge isVerified={user.isVerified} verificationType={user.verificationType} className="w-4 h-4" />
                                </div>
                                <p className="truncate text-[14px] font-bold text-[#536471]">{formatIdentityHandle(user)}</p>
                            </div>

                            {user.bio && <p className="mt-3 line-clamp-3 text-[14px] font-medium leading-snug text-[#0f1419]">{user.bio}</p>}

                            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[#536471] text-[13px] font-bold">
                                <div className="flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5" />
                                    <span>Joined {user.createdAt ? format(new Date(user.createdAt), 'MM/yyyy') : 'recently'}</span>
                                </div>
                            </div>

                            <div className="mt-3 flex gap-4">
                                <div className="flex gap-1.5 text-[14px]">
                                    <span className="font-black text-[#0f1419]">{user.followingCount || 0}</span>
                                    <span className="font-bold text-[#536471]">Following</span>
                                </div>
                                <div className="flex gap-1.5 text-[14px]">
                                    <span className="font-black text-[#0f1419]">{visibleFollowersCount || 0}</span>
                                    <span className="font-bold text-[#536471]">Followers</span>
                                </div>
                            </div>
                            </div>
                        </div>
                    ) : (
                        <p className="p-4 text-zinc-500 text-sm">No profile information found</p>
                    )}
                </div>
            ), document.body)}
        </span>
    );
};

export default UserHoverCard;
