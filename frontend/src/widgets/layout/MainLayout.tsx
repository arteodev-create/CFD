import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
    DotsThreeVertical,
    NotePencil,
    CaretRight,
    ShieldCheck,
    House,
    Butterfly,
    Books,
    DotsThreeCircle,
    UserCircle
} from '@phosphor-icons/react';
import { useAuth } from '@entities/session/model';
import { cn, formatIdentityHandle } from '@shared/lib';
import { Avatar, Logo } from '@shared/ui';
import { useModal } from '../../contexts/ModalContext';
import { MODAL_IDS } from '@constants/modalIds';
import { useAuthRequiredModal } from '@features/auth';
import { useScrollMemory } from '@shared/lib';
import { BackToTop } from '@shared/ui';
import { useDesignSystem } from '@shared/ui';
import { PageLoader } from '@shared/ui';

interface MainLayoutProps {
    children: React.ReactNode;
    showSidebar?: boolean;
    authLoading?: boolean;
    onCreatePost?: () => void;
    rightSidebar?: React.ReactNode;
    layoutMode?: 'standard' | 'wide' | 'full';
    scrollKey?: string | null;
}

const LAUNCH_CORE_ONLY = true;
const SHOW_ALGORITHMS = true;
const SHOW_PLUGINS = true;
const SHOW_RIGHT_SIDEBAR = false;
const MAIN_PILLAR_CLASS = 'lg:w-[760px] lg:min-w-[760px] lg:max-w-[760px]';

/**
 * [AIS] MainLayout (Master Platinum Architecture v4.0)
 * Pure grid-lock stability with zero layout shift during route changes.
 * Consolidates all legacy structures into one single source of truth.
 * Integrated "TRONG" sidebars with 100dvh height and hidden scrollbars.
 */
const MainLayout: React.FC<MainLayoutProps> = ({ 
    children, 
    showSidebar = true, 
    authLoading,
    onCreatePost,
    rightSidebar,
    layoutMode: _layoutMode = 'standard',
    scrollKey
}) => {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { user, logout } = useAuth();
    const { openModal } = useModal();
    const openAuthRequiredModal = useAuthRequiredModal();
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [isOptionsMenuOpen, setIsOptionsMenuOpen] = useState(false);
    const [optionsAnchor, setOptionsAnchor] = useState<'nav' | 'account' | 'top' | null>(null);
    const [isRouteSwitching, setIsRouteSwitching] = useState(false);
    const routeSwitchTimerRef = useRef<number | null>(null);
    const { navPosition } = useDesignSystem();
    const topOptionsMenuRef = useRef<HTMLDivElement>(null);
    const navOptionsMenuRef = useRef<HTMLDivElement>(null);
    const accountOptionsMenuRef = useRef<HTMLDivElement>(null);

    // Theme logic is now handled globally in DesignSystemProvider.tsx

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            const isInsideOptionsMenu = [
                topOptionsMenuRef.current,
                navOptionsMenuRef.current,
                accountOptionsMenuRef.current
            ].some((node) => node?.contains(target));

            if (!isInsideOptionsMenu) {
                setIsOptionsMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (routeSwitchTimerRef.current) {
            window.clearTimeout(routeSwitchTimerRef.current);
        }
        routeSwitchTimerRef.current = window.setTimeout(() => {
            setIsRouteSwitching(false);
            routeSwitchTimerRef.current = null;
        }, 420);

        return () => {
            if (routeSwitchTimerRef.current) {
                window.clearTimeout(routeSwitchTimerRef.current);
                routeSwitchTimerRef.current = null;
            }
        };
    }, [pathname]);

    const toggleOptionsMenu = useCallback((anchor: 'nav' | 'account' | 'top') => {
        if (isRouteSwitching) return;
        setOptionsAnchor(anchor);
        setIsOptionsMenuOpen((isOpen) => !(isOpen && optionsAnchor === anchor));
    }, [isRouteSwitching, optionsAnchor]);

    const navigateWithLock = useCallback((path: string) => {
        if (isRouteSwitching || path === pathname) return;
        setIsOptionsMenuOpen(false);
        setIsRouteSwitching(true);
        navigate(path);
    }, [isRouteSwitching, navigate, pathname]);

    const activeTab = useMemo(() => {
        if (pathname === '/' || pathname === '/home') return 'feed';
        if (pathname.startsWith('/plugins')) return 'plugins';
        if (pathname.startsWith('/algorithms')) return 'algorithms';
        if (pathname === '/search') return 'search';
        if (pathname.startsWith('/settings')) return 'settings';
        if (pathname.startsWith('/profile') || (user?.username && pathname === `/${user.username}`)) return 'profile';
        return '';
    }, [pathname, user?.username]);

    // Use custom scrollKey when provided, otherwise default to pathname.
    const finalScrollKey = scrollKey !== undefined ? scrollKey : pathname;
    useScrollMemory(finalScrollKey, scrollContainerRef);

    const navType = useNavigationType();

    // Scroll behavior:
    // - Keep current position for route transitions.
    // - Restore per-page position through useScrollMemory.
    React.useLayoutEffect(() => {
        // Intentionally left blank: this hook exists for future scroll tuning.
    }, [pathname, navType]);

    const handleCreateClick = useCallback(() => {
        if (!user && !authLoading) {
            openAuthRequiredModal();
            return;
        }
        if (onCreatePost) {
            onCreatePost();
        } else {
            openModal(MODAL_IDS.CREATE_POST);
        }
    }, [authLoading, onCreatePost, openAuthRequiredModal, openModal, user]);

    const [showWideModal, setShowWideModal] = useState(false);

    const isGuest = !user && !authLoading;
    const shouldShowRightSidebar = SHOW_RIGHT_SIDEBAR && showSidebar && Boolean(rightSidebar);

    // Navigation Items Definition for reuse
    const navItems = useMemo(() => ([
        { id: 'feed', icon: House, path: '/home', label: 'Home' },
        SHOW_ALGORITHMS && { id: 'algorithms', icon: Butterfly, path: '/algorithms', label: 'Feeds' },
        SHOW_PLUGINS && { id: 'plugins', icon: Books, path: '/plugins', label: 'Plugins' },
        !LAUNCH_CORE_ONLY && ((user as any)?.isAdmin) && { id: 'admin', icon: ShieldCheck, path: '/admin', label: t('layout.admin') },
        { id: 'profile', icon: UserCircle, path: user?.username ? `/${user?.username}` : `/profile`, label: 'Profile' },
        { id: 'more', icon: DotsThreeCircle, action: () => toggleOptionsMenu('nav'), label: 'More' }
    ].filter(Boolean) as Array<{
        id: string;
        icon: React.ComponentType<{ size?: number; weight?: any; className?: string }>;
        path?: string;
        action?: () => void;
        label: string;
    }>), [user, t, toggleOptionsMenu]);

    const visibleNavItems = useMemo(() => (
        isGuest
            ? navItems.filter((item) => ['feed', 'algorithms', 'plugins'].includes(item.id))
            : navItems
    ), [isGuest, navItems]);

    const optionsMenuContent = (
        <div className="flex flex-col">
            <OptionMenuItem label={t('layout.settings')} onClick={() => navigateWithLock('/settings')} />
            {!LAUNCH_CORE_ONLY && (
                <>
                    <OptionMenuItem label={t('layout.details')} onClick={() => setIsOptionsMenuOpen(false)} />

                    <div className="h-[1px] bg-[var(--border-primary)] my-1 mx-2" />

                    <OptionMenuItem label={t('layout.feed_board')} showArrow onClick={() => setIsOptionsMenuOpen(false)} />
                    <OptionMenuItem label={t('layout.saved')} onClick={() => setIsOptionsMenuOpen(false)} />
                    <OptionMenuItem label={t('layout.likes')} onClick={() => setIsOptionsMenuOpen(false)} />

                    <div className="h-[1px] bg-[var(--border-primary)] my-1 mx-2" />

                    <OptionMenuItem label={t('layout.report_issue')} onClick={() => setIsOptionsMenuOpen(false)} />
                </>
            )}
            <OptionMenuItem label={t('layout.logout')} onClick={() => { logout(); setIsOptionsMenuOpen(false); }} isDanger />
        </div>
    );

    return (
        <div className="h-screen bg-white text-[#0f1419] selection:bg-[#1d9bf0] selection:text-white overflow-hidden flex flex-col">
            
            {/* Wide Mode Majestic Modal */}
            <AnimatePresence>
                {showWideModal && (
                    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-6">
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/60 "
                            onClick={() => setShowWideModal(false)}
                        />
                        
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.9, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 20 }}
                            className="relative w-full max-w-[420px] bg-[var(--bg-primary)] border border-black rounded-[8px] p-8 text-left space-y-8 shadow-none"
                        >
                            <div className="flex justify-center">
                                <div className="w-20 h-12 rounded-[8px] border border-[var(--border-primary)] flex items-center justify-center p-1.5 overflow-hidden bg-[var(--bg-secondary)]">
                                    <motion.div 
                                        animate={{ 
                                            width: ['20%', '100%', '20%'],
                                            opacity: [0.3, 1, 0.3]
                                        }}
                                        transition={{ 
                                            repeat: Infinity, 
                                            duration: 3, 
                                            ease: "easeInOut" 
                                        }}
                                        className="h-full bg-[var(--text-primary)] rounded-[4px]"
                                    />
                                </div>
                            </div>

                            <div className="space-y-3">
                                <h2 className="text-[24px] font-bold tracking-tight">
                                    {t('layout.wide_mode_title')}
                                </h2>
                                <p className="text-[14px] text-zinc-500 font-medium leading-relaxed">
                                    {t('layout.wide_mode_desc')}
                                </p>
                            </div>

                            <button 
                                onClick={() => setShowWideModal(false)}
                                className="w-full h-12 bg-[var(--text-primary)] text-[var(--bg-primary)] rounded-[8px] font-bold text-[15px] hover:opacity-90 active:scale-[0.98] transition-all"
                            >
                                {t('layout.get_started')}
                            </button>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* 1. TOP NAVIGATION (Header Mode) */}
            {navPosition === 'top' && (
                <header className={cn(
                    "w-full h-16 flex-shrink-0 bg-[var(--bg-primary)] border-b border-black z-[1000] px-6 flex items-center",
                    (authLoading || !showSidebar) ? 'opacity-0 pointer-events-none' : 'opacity-100'
                )}>
                    <div className="w-full flex items-center justify-between">
                        {/* Left: Logo */}
                        <div className="flex-1 flex justify-start">
                            <button
                                type="button"
                                onClick={() => navigateWithLock('/home')}
                                disabled={isRouteSwitching}
                                className="flex items-center gap-2 hover:scale-105 transition-transform disabled:pointer-events-none disabled:opacity-70"
                            >
                                <Logo size={32} />
                            </button>
                        </div>

                        {/* Center: Navigation Icons */}
                        <nav className="flex items-center gap-1 md:gap-2 bg-[var(--bg-primary)] p-1 border border-black">
                            {visibleNavItems.map((item) => {
                                if (item.id === 'more') return null;

                                const isActive = activeTab === item.id;
                                const Icon = item.icon;

                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => {
                                            if (isRouteSwitching) return;
                                            if (isGuest && item.id !== 'feed') {
                                                openAuthRequiredModal();
                                                return;
                                            }
                                            if (item.action) {
                                                item.action();
                                            } else if (item.path === pathname) {
                                                const isHome = item.path === '/' || item.path === '/home' || item.path === '/feed';
                                                if (!isHome) {
                                                    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                                                }
                                            } else if (item.path) {
                                                navigateWithLock(item.path);
                                            }
                                        }}
                                        disabled={isRouteSwitching && !isActive}
                                        className={cn(
                                            "relative h-10 w-10 md:w-12 flex items-center justify-center transition-all active:scale-90 border border-transparent",
                                            isRouteSwitching && !isActive && "pointer-events-none opacity-50",
                                            isActive ? "text-white bg-black border-black" : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-black"
                                        )}
                                        title={item.label}
                                    >
                                        <Icon size={isActive ? 24 : 22} weight={isActive ? "bold" : "thin"} />
                                        {isActive && (
                                            <motion.div 
                                                layoutId="nav-indicator-top"
                                                className="absolute -bottom-1 w-4 h-[2px] bg-black"
                                            />
                                        )}
                                    </button>
                                );
                            })}
                        </nav>
                        
                        {/* Right: Options & Logout */}
                        <div className="flex-1 flex justify-end items-center gap-2">
                            {isGuest ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => navigateWithLock('/flow/login')}
                                        className="h-10 rounded-full border border-[#cfd9de] px-5 text-[15px] font-bold text-[#0f1419] hover:bg-[#f7f9f9] transition-colors"
                                    >
                                        {t('auth.login')}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => navigateWithLock('/flow/register')}
                                        className="h-10 rounded-full bg-[#0f1419] px-5 text-[15px] font-bold text-white hover:bg-[#272c30] transition-colors"
                                    >
                                        {t('auth.register')}
                                    </button>
                                </>
                            ) : (
                                <div className="relative" ref={topOptionsMenuRef}>
                                    <button
                                        onClick={() => toggleOptionsMenu('top')}
                                        className={cn(
                                            "w-10 h-10 flex items-center justify-center transition-all border border-transparent",
                                            isOptionsMenuOpen && optionsAnchor === 'top' ? "bg-black text-white border-black" : "text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-black"
                                        )}
                                    >
                                        <DotsThreeVertical size={24} weight="bold" />
                                    </button>
                                    <AnimatePresence>
                                        {isOptionsMenuOpen && optionsAnchor === 'top' && (
                                            <motion.div
                                                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                                exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                                className="absolute right-0 mt-4 w-[240px] bg-[var(--bg-primary)] border border-black rounded-[8px] shadow-none z-[100] overflow-hidden p-2"
                                            >
                                                {optionsMenuContent}
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            )}
                        </div>
                    </div>
                </header>
            )}

            {/* MAIN CONTENT AREA */}
            <div className={cn(
                    "w-full flex-1 overflow-hidden bg-white",
                    navPosition === 'left' ? (
                        'grid grid-cols-1 md:grid-cols-[88px_minmax(0,1fr)] lg:grid-cols-[minmax(24px,1fr)_275px_760px_minmax(24px,1fr)]'
                ) : (
                    // Top Navigation: Use flex to center the content pillar perfectly
                    'flex justify-center p-4 lg:p-6'
                )
            )}>
                
                {/* 1. NAVIGATION SLOT (Column 1 - Sidebar) */}
                {navPosition === 'left' && (
                    <div className="hidden md:flex justify-end bg-transparent border-r border-[#eff3f4] lg:col-start-2">
                        <div className={`
                            w-full flex justify-end
                            ${(authLoading || !showSidebar) ? 'opacity-0 pointer-events-none' : 'opacity-100'}
                        `}>
                            <aside className="w-[88px] lg:w-[275px] h-screen sticky top-0 flex flex-col items-stretch px-3 py-2 z-50 overflow-visible no-scrollbar bg-white">
                                {/* Logo */}
                                <button
                                    type="button"
                                    onClick={() => navigateWithLock('/home')}
                                    disabled={isRouteSwitching}
                                    className="mb-4 flex h-12 w-12 flex-col items-center justify-center relative z-10 cursor-pointer rounded-full hover:bg-[#eff3f4] transition-colors disabled:pointer-events-none disabled:opacity-70"
                                >
                                    <Logo size={30} color="#0f1419" />
                                </button>

                                <nav className="flex-1 flex flex-col items-start gap-1 w-full relative z-10">
                                    {visibleNavItems.map((item) => {
                                        const isActive = activeTab === item.id;
                                        const Icon = item.icon;

                                        if (item.id === 'more') {
                                            return (
                                                <div key={item.id} className="relative" ref={navOptionsMenuRef}>
                                                    <button
                                                        onClick={item.action}
                                                        className={cn(
                                                            "group h-12 max-w-full px-3 rounded-full flex items-center justify-center lg:justify-start gap-5 relative z-10 text-[20px] transition-colors hover:bg-[#eff3f4]",
                                                            isOptionsMenuOpen && optionsAnchor === 'nav'
                                                                ? "font-bold text-[#0f1419] bg-[#eff3f4]"
                                                                : "font-normal text-[#0f1419]"
                                                        )}
                                                        title={item.label}
                                                    >
                                                        <Icon size={28} weight={isOptionsMenuOpen && optionsAnchor === 'nav' ? "fill" : "regular"} />
                                                        <span className="hidden lg:block pr-4 leading-none">{item.label}</span>
                                                    </button>

                                                    <AnimatePresence mode="wait">
                                                        {isOptionsMenuOpen && optionsAnchor === 'nav' && (
                                                            <motion.div
                                                                initial={{ opacity: 0, scale: 0.95, x: 10 }}
                                                                animate={{ opacity: 1, scale: 1, x: 0 }}
                                                                exit={{ opacity: 0, scale: 0.95, x: 10 }}
                                                                transition={{ duration: 0.2 }}
                                                                className="absolute left-full top-1/2 ml-2 w-[240px] -translate-y-1/2 rounded-2xl bg-white border border-[#eff3f4] z-[100] overflow-hidden p-2 shadow-xl"
                                                            >
                                                                {optionsMenuContent}
                                                            </motion.div>
                                                        )}
                                                    </AnimatePresence>
                                                </div>
                                            );
                                        }

                                        return (
                                            <button
                                                key={item.id}
                                                onClick={() => {
                                                    if (isRouteSwitching) return;
                                                    if (isGuest && item.id !== 'feed') {
                                                        openAuthRequiredModal();
                                                        return;
                                                    }
                                                    if (item.action) {
                                                        item.action();
                                                    } else if (item.path === pathname) {
                                                        const isHome = item.path === '/' || item.path === '/home' || item.path === '/feed';
                                                        if (!isHome) {
                                                            scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                                                        }
                                                    } else if (item.path) {
                                                        navigateWithLock(item.path);
                                                    }
                                                }}
                                                disabled={isRouteSwitching && !isActive}
                                                className={cn(
                                                    "group h-12 max-w-full px-3 rounded-full flex items-center justify-center lg:justify-start gap-5 relative z-10 text-[20px] transition-colors hover:bg-[#eff3f4]",
                                                    isRouteSwitching && !isActive && "pointer-events-none opacity-50",
                                                    isActive 
                                                        ? "font-bold text-[#0f1419]" 
                                                        : "font-normal text-[#0f1419]"
                                                )}
                                                title={item.label}
                                            >
                                                <Icon size={28} weight={isActive ? "fill" : "regular"} />
                                                <span className="hidden lg:block pr-4 leading-none">{item.label}</span>
                                            </button>
                                        );
                                    })}
                                </nav>

                                {isGuest ? (
                                    <div className="mt-auto flex flex-col gap-3 pb-2">
                                        <div className="hidden lg:flex w-[234px] flex-col gap-3 rounded-[16px] border border-[#eff3f4] bg-white p-4">
                                            <div>
                                                <h2 className="text-[20px] font-black leading-6 text-[#0f1419]">
                                                    {t('auth.sidebar.title')}
                                                </h2>
                                                <p className="mt-2 text-[15px] leading-5 text-[#536471]">
                                                    {t('auth.sidebar.description')}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => navigateWithLock('/flow/login')}
                                                className="h-11 rounded-full bg-[#0f1419] text-[15px] font-bold text-white hover:bg-[#272c30] transition-colors"
                                            >
                                                {t('auth.login')}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => navigateWithLock('/flow/register')}
                                                className="h-11 rounded-full border border-[#cfd9de] text-[15px] font-bold text-[#0f1419] hover:bg-[#f7f9f9] transition-colors"
                                            >
                                                {t('auth.register')}
                                            </button>
                                        </div>

                                        <div className="flex lg:hidden flex-col gap-3">
                                            <button
                                                type="button"
                                                onClick={() => navigateWithLock('/flow/login')}
                                                className="h-12 w-12 rounded-full bg-[#0f1419] text-white flex items-center justify-center"
                                                title={t('auth.login')}
                                            >
                                                <UserCircle size={24} weight="bold" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => navigateWithLock('/flow/register')}
                                                className="h-12 w-12 rounded-full border border-[#cfd9de] text-[#0f1419] flex items-center justify-center"
                                                title={t('auth.register')}
                                            >
                                                <NotePencil size={24} weight="bold" />
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <button
                                            onClick={handleCreateClick}
                                            className="mb-5 hidden lg:flex h-[52px] w-[234px] items-center justify-center rounded-full bg-[#0f1419] text-white text-[17px] font-bold hover:bg-[#272c30] transition-colors"
                                        >
                                            Post
                                        </button>

                                        <button
                                            onClick={handleCreateClick}
                                            className="mb-5 flex lg:hidden h-12 w-12 items-center justify-center rounded-full bg-[#0f1419] text-white"
                                            title="Post"
                                        >
                                            <NotePencil size={24} weight="bold" />
                                        </button>

                                        <div className="mt-auto flex flex-col lg:flex-row lg:items-center gap-3 relative z-10 pb-2 rounded-full hover:bg-[#eff3f4] p-3">
                                            <Avatar
                                                src={user?.avatar}
                                                seed={user?.uuid}
                                                fallback={user?.fullName || user?.username || 'Arteo'}
                                                size={38}
                                                className="rounded-full bg-[#eff3f4]"
                                            />
                                            <div className="hidden lg:block min-w-0 flex-1">
                                                <div className="truncate text-[15px] font-bold text-[#0f1419]">
                                                    {user?.fullName || user?.username || 'Arteo'}
                                                </div>
                                                <div className="truncate text-[15px] text-[#536471]">
                                                    {formatIdentityHandle(user)}
                                                </div>
                                            </div>
                                            {/* Options Button & Menu */}
                                            <div className="relative" ref={accountOptionsMenuRef}>
                                                <button
                                                    onClick={() => toggleOptionsMenu('account')}
                                                    className={cn(
                                                        "w-9 h-9 rounded-full flex items-center justify-center text-[#0f1419] hover:bg-[#e7e7e8]",
                                                        isOptionsMenuOpen && optionsAnchor === 'account' ? "bg-[#eff3f4]" : ""
                                                    )}
                                                    title={t('nav.options')}
                                                >
                                                    <DotsThreeVertical size={22} weight="bold" />
                                                </button>

                                                <AnimatePresence mode="wait">
                                                    {isOptionsMenuOpen && optionsAnchor === 'account' && (
                                                        <motion.div
                                                            initial={{ opacity: 0, scale: 0.95, x: 10, y: 0 }}
                                                            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
                                                            exit={{ opacity: 0, scale: 0.95, x: 10 }}
                                                            transition={{ duration: 0.2 }}
                                                            className="absolute left-full bottom-0 ml-3 w-[240px] rounded-2xl bg-white border border-[#eff3f4] z-[100] overflow-hidden p-2 shadow-xl"
                                                        >
                                                            {optionsMenuContent}
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </div>

                                        </div>
                                    </>
                                )}
                            </aside>
                        </div>
                    </div>
                )}

                {/* 2. MAIN PILLAR (Column 2) */}
                <main className={cn(
                    "flex flex-col min-w-0 bg-white relative border-r border-[#eff3f4] overflow-hidden md:h-screen",
                    navPosition === 'left' ? "md:col-start-2" : "",
                    navPosition === 'left' ? "lg:col-start-3" : ""
                )}>
                    <div className={cn(
                        "w-full flex-1 flex flex-col h-full relative mx-auto",
                        MAIN_PILLAR_CLASS
                    )}>
                        {authLoading ? (
                            <PageLoader className="h-screen min-h-screen" />
                        ) : (
                            <div 
                                ref={scrollContainerRef}
                                data-main-scroll-container="true"
                                className="w-full flex-1 flex flex-col h-full overflow-y-auto no-scrollbar relative"
                            >
                                {/* [ABS-14.1 PLATINUM] Stable Content Pillar */}
                                <div className="w-full flex-1 flex flex-col">
                                    {children}
                                </div>
                            </div>
                        )}
                    </div>
                </main>

                {shouldShowRightSidebar && (
                    <div className={cn(
                        "hidden lg:flex justify-start bg-transparent",
                        navPosition === 'left' ? "lg:col-start-4" : ""
                    )}>
                        <aside className="w-[350px] h-screen sticky top-0 flex flex-col py-6 px-6 z-10 overflow-y-auto no-scrollbar">
                            <div className="flex flex-col gap-6">
                                {rightSidebar}
                            </div>
                        </aside>
                    </div>
                )}

                {/* Floating Action Button (Mobile Only) */}
                {(!isGuest && !authLoading) && (
                    <button
                    onClick={handleCreateClick}
                        className="fixed bottom-6 right-6 w-14 h-14 bg-[#0f1419] text-white rounded-full shadow-lg flex items-center justify-center z-[200] md:hidden transition-all active:scale-95"
                    >
                        <NotePencil size={28} weight="regular" />
                    </button>
                )}
                {/* Floating Back To Top Button */}
                <BackToTop scrollRef={scrollContainerRef} />
            </div>
        </div>
    );
};

const OptionMenuItem: React.FC<{
    label: string;
    onClick: () => void;
    showArrow?: boolean;
    isDanger?: boolean;
    className?: string;
}> = ({ label, onClick, showArrow, isDanger, className }) => (
    <button
        onClick={onClick}
        className={cn(
            "w-full flex items-center justify-between px-3 py-2.5 rounded-[6px] transition-all text-[14px] font-black active:bg-[var(--bg-secondary)] hover:bg-[var(--bg-secondary)]",
            isDanger ? "text-red-500" : "text-[var(--text-primary)]",
            className
        )}
    >
        <span className="flex-1 text-left">{label}</span>
        {showArrow && <CaretRight size={14} weight="bold" className="text-[var(--text-muted)]" />}
    </button>
);

export default MainLayout;
