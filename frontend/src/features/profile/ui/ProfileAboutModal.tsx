import React from 'react';
import { Briefcase, CalendarBlank, CaretRight, LinkSimple, MapPin, UserCircle, X } from '@phosphor-icons/react';
import { Avatar } from '@shared/ui';
import { formatIdentityHandle, getExternalHostname, getExternalRedirectUrl } from '@shared/lib';
import type { User } from '@entities/user/model';

interface ProfileAboutModalProps {
    isOpen: boolean;
    onClose: () => void;
    zIndex?: number;
    user: User;
}

const formatJoinDate = (value?: string) => {
    if (!value) return 'Not available';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Not available';
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

const getPreviousUsernames = (user: User) => {
    const raw = (user as any).previousUsernames || (user as any).previous_usernames || (user as any).usernameHistory || [];
    if (!Array.isArray(raw)) return [];
    return raw
        .map((item: any) => typeof item === 'string' ? item : item?.username || item?.value)
        .filter(Boolean);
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

const ProfileAboutModal: React.FC<ProfileAboutModalProps> = ({
    isOpen,
    onClose,
    zIndex = 2000,
    user
}) => {
    if (!isOpen) return null;

    const previousUsernames = getPreviousUsernames(user);
    const location = user.location || (user as any).country || 'Not shared';
    const profileLinks = getProfileLinks(user);
    const visibleSkills = Array.isArray(user.skills) ? user.skills.filter(Boolean) : [];

    return (
        <div className="fixed inset-0 flex items-center justify-center px-3 pointer-events-auto" style={{ zIndex }}>
            <div onClick={onClose} className="absolute inset-0 bg-black/55" />
            <div className="relative w-full max-w-[560px] overflow-hidden rounded-[22px] bg-white shadow-2xl">
                <div className="relative flex min-h-[52px] items-center justify-center border-b border-[#eff3f4] px-14">
                    <h2 className="truncate text-center text-[16px] font-black text-[#0f1419]">
                        About this profile
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#0f1419] hover:bg-[#eff3f4]"
                        aria-label="Close"
                    >
                        <X size={20} weight="bold" />
                    </button>
                </div>

                <div className="px-7 pb-7 pt-5 text-center">
                    <Avatar
                        src={user.avatar}
                        username={user.username}
                        seed={user.uuid}
                        fallback={user.fullName || user.username}
                        size={82}
                        className="mx-auto rounded-full bg-[#eff3f4]"
                        loading="eager"
                    />
                    <div className="mt-4 text-[16px] font-black text-[#0f1419]">
                        {user.fullName || user.username}
                    </div>
                    <div className="mt-1 text-[13px] font-bold text-[#536471]">
                        {formatIdentityHandle(user)}
                    </div>
                    {user.pronouns && (
                        <div className="mt-1 text-[13px] font-medium text-[#536471]">{user.pronouns}</div>
                    )}
                    {(user.headline || user.professionalCategory) && (
                        <div className="mx-auto mt-3 max-w-[430px] text-[14px] font-semibold leading-relaxed text-[#0f1419]">
                            {user.headline || user.professionalCategory}
                        </div>
                    )}
                    <p className="mx-auto mt-4 max-w-[470px] text-[13px] font-medium leading-relaxed text-[#536471]">
                        To help keep Arteo trustworthy, this page shows public account context such as join date, account location, and username history when available.
                    </p>
                </div>

                <div className="border-t border-[#eff3f4]">
                    <InfoRow
                        icon={<CalendarBlank size={25} weight="bold" />}
                        title="Date joined"
                        detail={formatJoinDate(user.createdAt)}
                    />
                    <InfoRow
                        icon={<MapPin size={27} weight="bold" />}
                        title="Account location"
                        detail={location}
                        action
                    />
                    {user.company && (
                        <InfoRow
                            icon={<Briefcase size={25} weight="bold" />}
                            title="Company"
                            detail={user.company}
                        />
                    )}
                    <InfoRow
                        icon={<UserCircle size={27} weight="regular" />}
                        title="Former usernames"
                        detail={previousUsernames.length > 0 ? previousUsernames.slice(0, 2).join(', ') : 'None recorded'}
                        count={previousUsernames.length || undefined}
                        action
                    />
                    {profileLinks.length > 0 && (
                        <div className="border-t border-[#eff3f4] px-7 py-4">
                            <div className="mb-3 flex items-center gap-3 text-[15px] font-medium text-[#0f1419]">
                                <LinkSimple size={22} weight="bold" />
                                Links
                            </div>
                            <div className="grid gap-2">
                                {profileLinks.map((link) => (
                                    <a
                                        key={`${link.label}-${link.url}`}
                                        href={getExternalRedirectUrl(link.url)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center justify-between gap-3 rounded-[10px] bg-[#f7f9f9] px-3 py-2 text-left hover:bg-[#eff3f4]"
                                    >
                                        <span className="min-w-0">
                                            <span className="block truncate text-[13px] font-black capitalize text-[#0f1419]">{link.label}</span>
                                            <span className="block truncate text-[12px] font-bold text-[#536471]">{link.hostname}</span>
                                        </span>
                                        <CaretRight size={16} weight="bold" className="shrink-0 text-[#536471]" />
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}
                    {visibleSkills.length > 0 && (
                        <div className="border-t border-[#eff3f4] px-7 py-4">
                            <div className="mb-3 text-left text-[15px] font-medium text-[#0f1419]">Skills</div>
                            <div className="flex flex-wrap gap-2">
                                {visibleSkills.map((skill) => (
                                    <span key={skill} className="rounded-full border border-[#eff3f4] px-3 py-1 text-[12px] font-bold text-[#536471]">
                                        {skill}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <button
                    type="button"
                    onClick={onClose}
                    className="h-12 w-full border-t border-[#eff3f4] text-[14px] font-medium text-[#0f1419] hover:bg-[#f7f9f9]"
                >
                    Close
                </button>
            </div>
        </div>
    );
};

const InfoRow = ({
    icon,
    title,
    detail,
    count,
    action = false
}: {
    icon: React.ReactNode;
    title: string;
    detail: string;
    count?: number;
    action?: boolean;
}) => (
    <div className="flex min-h-[62px] items-center gap-4 px-7 py-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center text-[#0f1419]">
            {icon}
        </div>
        <div className="min-w-0 flex-1 text-left">
            <div className="text-[15px] font-medium leading-tight text-[#0f1419]">{title}</div>
            <div className="mt-1 truncate text-[14px] font-medium leading-tight text-[#536471]">{detail}</div>
        </div>
        {count !== undefined && (
            <span className="text-[14px] font-medium text-[#536471]">{count}</span>
        )}
        {action && <CaretRight size={18} weight="bold" className="shrink-0 text-[#536471]" />}
    </div>
);

export default ProfileAboutModal;
