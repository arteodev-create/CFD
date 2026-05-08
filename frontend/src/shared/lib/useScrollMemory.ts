import { useLayoutEffect, useRef } from 'react';
import { scrollMemory } from './scrollMemory';

/**
 * Keeps per-route scroll positions for the persistent app shell scroll container.
 * The layout no longer remounts between authenticated pages, so we explicitly
 * save the old route before restoring the next one.
 */
export function useScrollMemory(key: string | null | undefined, scrollRef: React.RefObject<HTMLElement | null>) {
  const isRestoringRef = useRef(false);
  const activeKeyRef = useRef(key);
  const previousKeyRef = useRef(key);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const handleScroll = () => {
      const activeKey = activeKeyRef.current;
      if (!activeKey || isRestoringRef.current) return;
      scrollMemory.save(activeKey, el.scrollTop);
    };

    el.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      const activeKey = activeKeyRef.current;
      if (activeKey) scrollMemory.save(activeKey, el.scrollTop);
      el.removeEventListener('scroll', handleScroll);
    };
  }, [scrollRef]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!key || !el) return;

    const previousKey = previousKeyRef.current;
    if (previousKey && previousKey !== key) {
      scrollMemory.save(previousKey, el.scrollTop);
    }

    previousKeyRef.current = key;
    activeKeyRef.current = key;

    const targetY = scrollMemory.get(key);
    isRestoringRef.current = true;

    if (targetY <= 0) {
      el.scrollTop = 0;
      requestAnimationFrame(() => {
        isRestoringRef.current = false;
      });
      return;
    }

    let rafId = 0;
    let attempts = 0;
    const maxAttempts = 120;

    const restore = () => {
      const container = scrollRef.current;
      if (!container) return;

      attempts += 1;
      const canReachTarget = container.scrollHeight >= targetY + container.clientHeight;

      if (canReachTarget || attempts >= maxAttempts) {
        container.scrollTop = targetY;
        requestAnimationFrame(() => {
          if (scrollRef.current) scrollRef.current.scrollTop = targetY;
          isRestoringRef.current = false;
        });
        return;
      }

      rafId = requestAnimationFrame(restore);
    };

    rafId = requestAnimationFrame(restore);

    return () => {
      cancelAnimationFrame(rafId);
      isRestoringRef.current = false;
    };
  }, [key, scrollRef]);
}
