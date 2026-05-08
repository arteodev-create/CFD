import React, { useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowSquareOut, ShieldCheck, WarningCircle } from '@phosphor-icons/react';
import { getExternalHostname, normalizeExternalUrl } from '@shared/lib';
import { SEO } from '@shared/ui';

const ExternalRedirectPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const rawUrl = searchParams.get('url');
  const destination = useMemo(() => normalizeExternalUrl(rawUrl), [rawUrl]);
  const hostname = useMemo(() => getExternalHostname(destination), [destination]);

  const continueToSite = () => {
    if (!destination) return;
    window.location.assign(destination);
  };

  return (
    <>
      <SEO
        title="Leaving Arteo"
        description="Arteo redirect notice before opening an external website."
        keywords="Arteo, external link, redirect"
      />
      <main className="flex min-h-screen items-center justify-center bg-[#f7f9f9] px-4 py-8 text-[#0f1419]">
        <section className="w-full max-w-[520px] overflow-hidden rounded-[18px] border border-[#d9e0e5] bg-white shadow-2xl">
          <div className="border-b border-[#eff3f4] px-7 py-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#eff3f4] text-[#0f1419]">
              {destination ? <ShieldCheck size={29} weight="bold" /> : <WarningCircle size={29} weight="bold" />}
            </div>
            <h1 className="mt-4 text-[24px] font-black leading-tight">
              {destination ? 'Leaving Arteo' : 'Invalid link'}
            </h1>
            <p className="mx-auto mt-2 max-w-[390px] text-[14px] font-medium leading-relaxed text-[#536471]">
              {destination
                ? 'This link opens an external website. Check the destination before continuing.'
                : 'Arteo could not verify this external link.'}
            </p>
          </div>

          <div className="px-7 py-5">
            <div className="rounded-[12px] border border-[#eff3f4] bg-[#f7f9f9] px-4 py-3">
              <div className="text-[12px] font-black uppercase tracking-wide text-[#536471]">Destination</div>
              <div className="mt-1 break-words text-[15px] font-black text-[#0f1419]">
                {hostname || 'Unavailable'}
              </div>
              {destination && (
                <div className="mt-1 break-all text-[12px] font-medium leading-relaxed text-[#536471]">
                  {destination}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 border-t border-[#eff3f4]">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="h-14 border-r border-[#eff3f4] text-[15px] font-bold text-[#0f1419] hover:bg-[#f7f9f9]"
            >
              Back
            </button>
            <button
              type="button"
              disabled={!destination}
              onClick={continueToSite}
              className="flex h-14 items-center justify-center gap-2 bg-[#0f1419] text-[15px] font-black text-white hover:bg-[#272c30] disabled:cursor-not-allowed disabled:bg-[#cfd9de]"
            >
              Continue
              <ArrowSquareOut size={18} weight="bold" />
            </button>
          </div>
        </section>
      </main>
    </>
  );
};

export default ExternalRedirectPage;
