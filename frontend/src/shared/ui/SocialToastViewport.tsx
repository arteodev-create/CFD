import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, WarningCircle } from '@phosphor-icons/react';
import type { SocialToastPayload } from './SocialToast';
import { cn } from '@shared/lib';

type ToastRecord = Required<Pick<SocialToastPayload, 'id' | 'message' | 'type' | 'duration'>> & {
  action?: SocialToastPayload['action'];
};

const normalizeToast = (toast: SocialToastPayload): ToastRecord => ({
  id: toast.id || `social-toast-${Date.now()}`,
  message: toast.message,
  type: toast.type || 'default',
  duration: toast.duration ?? 2200,
  action: toast.action,
});

const SocialToastViewport: React.FC = () => {
  const [toast, setToast] = React.useState<ToastRecord | null>(null);
  const timerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const clearDismissTimer = () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const handleToast = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.type !== 'show' || !detail.toast) return;
      const nextToast = normalizeToast(detail.toast);
      clearDismissTimer();
      setToast(nextToast);
      if (Number.isFinite(nextToast.duration)) {
        timerRef.current = window.setTimeout(() => setToast(null), nextToast.duration);
      }
    };

    window.addEventListener('arteo:social-toast', handleToast);
    return () => {
      clearDismissTimer();
      window.removeEventListener('arteo:social-toast', handleToast);
    };
  }, []);

  const runAction = async () => {
    if (!toast?.action) return;
    await toast.action.onClick();
    setToast(null);
  };

  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-[1000000000] -translate-x-1/2 lg:left-[calc((100vw-1035px)/2+655px)]">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="pointer-events-auto flex min-h-[44px] w-fit max-w-[calc(100vw-32px)] items-center gap-3 rounded-[4px] bg-black px-4 py-3 text-white shadow-[0_10px_28px_rgba(0,0,0,0.28)]"
          >
            {toast.type === 'loading' ? (
              <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-white/35 border-t-white" />
            ) : toast.type === 'success' ? (
              <Check size={17} weight="bold" className="shrink-0" />
            ) : toast.type === 'error' ? (
              <WarningCircle size={17} weight="bold" className="shrink-0" />
            ) : null}

            <span className={cn(
              'whitespace-nowrap text-[14px] font-black leading-none text-white',
              !toast.action && 'pr-0'
            )}>
              {toast.message}
            </span>

            {toast.action && (
              <button
                type="button"
                onClick={runAction}
                className="ml-8 whitespace-nowrap bg-transparent text-[14px] font-black leading-none text-white hover:underline"
              >
                {toast.action.label}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SocialToastViewport;
