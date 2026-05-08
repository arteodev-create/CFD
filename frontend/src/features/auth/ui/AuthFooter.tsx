import React from 'react';
import { useTranslation } from 'react-i18next';

/**
 * AuthFooter (Majestic v1.1)
 * Cleaned up selection of links for the Identity Gateway.
 * Design is delegated into the parent container for maximum layout flexibility.
 */
const AuthFooter: React.FC = () => {
    const { t } = useTranslation();
    
    const links = [
        { label: t('footer.about'), id: 'about' },
        { label: t('footer.help'), id: 'help' },
        { label: t('footer.terms'), id: 'terms' },
        { label: t('footer.privacy'), id: 'privacy' },
        { label: t('footer.cookies'), id: 'cookies' },
        { label: t('footer.copyright'), id: 'copyright' },
        { label: t('footer.ads'), id: 'ads' },
        { label: t('footer.marketing'), id: 'marketing' },
        { label: t('footer.business'), id: 'business' },
        { label: t('footer.developers'), id: 'developers' },
        { label: t('footer.directory'), id: 'directory' },
        { label: t('footer.settings'), id: 'settings' },
        { label: 'TikTok', id: 'tiktok', url: 'https://www.tiktok.com/@arteoapp' },
        { label: 'X (Twitter)', id: 'x', url: 'https://x.com/ArteoApp' }
    ];

    return (
        <div className="flex flex-wrap items-center justify-center lg:justify-between gap-x-6 gap-y-3">
            <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                {links.map((link: any) => (
                    <a 
                        key={link.id} 
                        href={link.url || '#'}
                        target={link.url ? "_blank" : undefined}
                        rel={link.url ? "noreferrer" : undefined}
                        className="text-[12px] text-zinc-400 hover:text-white active:text-zinc-300 transition-colors duration-300 font-bold"
                    >
                        {link.label}
                    </a>
                ))}
            </nav>
            
            <div className="text-[12px] text-zinc-500 font-bold whitespace-nowrap">
                {t('footer.byline')}
            </div>
        </div>
    );
};

export default AuthFooter;
