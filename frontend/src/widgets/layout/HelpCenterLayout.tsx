import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { SEO } from '@shared/ui';
import { Logo } from '@shared/ui';
import { ARTEO_SOCIAL_LINKS, SocialLink } from '@constants/socialLinks';

interface HelpCenterLayoutProps {
  children: React.ReactNode;
  pageTitle?: string;
  metaDescription?: string;
  keywords?: string;
  jsonLd?: object;
  sections?: { id: string; title: string }[];
}

const legalPages = [
  { label: 'About', href: '/about' },
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Help', href: '/help' },
  { label: 'Developers', href: '/developers' },
  { label: 'Status', href: '/status' },
];

const HelpCenterLayout: React.FC<HelpCenterLayoutProps> = ({
  children,
  pageTitle,
  metaDescription,
  keywords,
  jsonLd,
  sections = [],
}) => {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div className="h-screen bg-[#f7f9f9] flex flex-col lg:flex-row overflow-hidden text-[#0f1419] transition-colors duration-300">
      <SEO
        title={pageTitle || 'Arteo Social'}
        description={metaDescription}
        keywords={keywords}
        jsonLd={jsonLd}
      />

      <div className="hidden lg:flex flex-col w-[300px] xl:w-[360px] flex-shrink-0 bg-white border-r border-[#eff3f4] h-full p-10 justify-between overflow-y-auto scrollbar-hide">
        <div>
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-4 mb-16 active:scale-95 transition-transform"
          >
            <Logo size={40} color="#0f1419" />
            <span className="text-[22px] font-black tracking-normal text-[#0f1419]">Arteo</span>
          </button>

          <div className="mb-10">
            <p className="text-[12px] font-black uppercase tracking-[0.16em] text-[#71767b] mb-4">Explore</p>
            <nav className="space-y-1">
              {legalPages.map((page) => (
                <Link
                  key={page.href}
                  to={page.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-[8px] text-[14px] font-bold transition-colors active:bg-[#eff3f4] ${
                    location.pathname === page.href
                      ? 'bg-[#eff3f4] text-[#0f1419]'
                      : 'text-[#536471] hover:bg-[#f7f9f9] hover:text-[#0f1419]'
                  }`}
                >
                  {location.pathname === page.href && (
                    <motion.div
                      layoutId="legal-nav-indicator"
                      className="w-1 h-4 bg-[#1d9bf0] rounded-full flex-shrink-0"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    />
                  )}
                  {page.label}
                </Link>
              ))}
            </nav>
          </div>

          {sections.length > 0 && (
            <div>
              <p className="text-[12px] font-black uppercase tracking-[0.16em] text-[#71767b] mb-4">Contents</p>
              <nav className="space-y-1">
                {sections.map((section) => (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    className="block text-[13px] font-bold text-[#536471] py-2 px-4 rounded-[8px] transition-colors hover:bg-[#f7f9f9] hover:text-[#0f1419] active:bg-[#eff3f4]"
                  >
                    {section.title}
                  </a>
                ))}
              </nav>
            </div>
          )}
        </div>

        <div className="mt-10 space-y-6">
          <div className="flex items-center gap-4">
            {ARTEO_SOCIAL_LINKS.map((link: SocialLink) => (
              <a
                key={link.id}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#536471] hover:text-[#0f1419] transition-all duration-300 hover:scale-110"
                title={link.name}
              >
                {link.icon(18)}
              </a>
            ))}
          </div>
          <p className="text-[12px] font-bold text-[#71767b] uppercase tracking-widest">
            (c) 2026 Arteo Platform
          </p>
        </div>
      </div>

      <div className="flex-1 bg-[#f7f9f9] h-full overflow-y-auto">
        <div className="lg:hidden sticky top-0 z-50 bg-white/95 border-b border-[#eff3f4] backdrop-blur-md">
          <div className="px-5 h-[64px] flex items-center justify-between">
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-3 active:scale-95 transition-transform"
            >
              <Logo size={28} color="#0f1419" />
              <span className="text-[18px] font-black tracking-normal text-[#0f1419]">Arteo</span>
            </button>
            <nav className="flex min-w-0 items-center gap-4 overflow-x-auto">
              {legalPages.map((page) => (
                <Link
                  key={page.href}
                  to={page.href}
                  className={`text-[13px] font-bold transition-none ${
                    location.pathname === page.href
                      ? 'text-[#0f1419]'
                      : 'text-[#536471]'
                  }`}
                >
                  {page.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>

        <div className="max-w-[780px] mx-auto px-5 md:px-10 xl:px-14 py-12 md:py-16 pb-40">
          {children}
        </div>
      </div>
    </div>
  );
};

export default HelpCenterLayout;
