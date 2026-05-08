import { useLayoutEffect, useRef } from 'react';
import { useNavigationType } from 'react-router-dom';

/**
 * Scroll Memory - Arteo scroll persistence system
 *
 * Reference behavior: Instagram Web and Twitter/X Web.
 * - Stores scroll position in an in-memory Map so it survives re-renders.
 * - Disables browser native scroll restoration for full app control.
 * - Avoids localStorage because scroll position only matters for the current session.
 */

// Disable browser-managed scroll restoration so Arteo can manage it directly.
if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
  window.history.scrollRestoration = 'manual';
}

const STORAGE_KEY = 'arteo_scroll_memory_v1';

const readStoredScrollMap = (): Map<string, number> => {
  if (typeof window === 'undefined') return new Map();
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return new Map();
    const parsed = JSON.parse(raw) as Record<string, number>;
    return new Map(Object.entries(parsed).filter(([, value]) => Number.isFinite(value)));
  } catch {
    return new Map();
  }
};

const persistScrollMap = (map: Map<string, number>) => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(map)));
  } catch {
    // Session storage is best-effort; in-memory restore still works.
  }
};

const isTimelineRoute = (key: string) => key === '/' || key === '/home' || key === '/feed';

// Global map: route key to scrollY.
// Lives for the whole session and is backed by sessionStorage across HMR/remounts.
const scrollMap = new Map<string, number>();
readStoredScrollMap().forEach((value, key) => scrollMap.set(key, value));

export const scrollMemory = {
  /**
   * Save the current scroll position for a key.
   */
  save(key: string, y: number): void {
    if (y >= 0) {
      scrollMap.set(key, y);
      persistScrollMap(scrollMap);
    }
  },

  /**
   * Read a saved scroll position, or 0 when none exists.
   */
  get(key: string): number {
    return scrollMap.get(key) ?? 0;
  },

  /**
   * Clear the saved scroll position for a key.
   */
  clear(key: string): void {
    scrollMap.delete(key);
    persistScrollMap(scrollMap);
  },

  /**
   * Check whether a key has a saved scroll position.
   */
  has(key: string): boolean {
    return scrollMap.has(key);
  },
};

/**
 * Keeps per-route scroll positions for the persistent app shell scroll container.
 * The layout no longer remounts between authenticated pages, so we explicitly
 * save the old route before restoring the next one.
 */
export function useScrollMemory(key: string | null | undefined, scrollRef: React.RefObject<HTMLElement | null>) {
  const navType = useNavigationType();
  const isRestoringRef = useRef(false);
  const activeKeyRef = useRef(key);
  const previousKeyRef = useRef(key);
  const lastKnownYRef = useRef(0);
  const originalPaddingBottomRef = useRef<string | null>(null);
  const originalOverflowAnchorRef = useRef<string | null>(null);
  const originalScrollBehaviorRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const handleScroll = () => {
      const activeKey = activeKeyRef.current;
      if (!activeKey || isRestoringRef.current) return;
      lastKnownYRef.current = el.scrollTop;
      scrollMemory.save(activeKey, lastKnownYRef.current);
    };

    el.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      const activeKey = activeKeyRef.current;
      if (activeKey) scrollMemory.save(activeKey, lastKnownYRef.current);
      el.removeEventListener('scroll', handleScroll);
    };
  }, [scrollRef]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!key || !el) return;
    const restoreElement = el;

    const previousKey = previousKeyRef.current;
    if (previousKey && previousKey !== key) {
      scrollMemory.save(previousKey, lastKnownYRef.current);
    }

    previousKeyRef.current = key;
    activeKeyRef.current = key;

    const shouldRestore = navType === 'POP' || isTimelineRoute(key) || scrollMemory.has(key);
    const targetY = shouldRestore ? scrollMemory.get(key) : 0;
    isRestoringRef.current = true;

    if (targetY <= 0) {
      if (originalPaddingBottomRef.current !== null) {
        el.style.paddingBottom = originalPaddingBottomRef.current;
        originalPaddingBottomRef.current = null;
      }
      if (originalOverflowAnchorRef.current !== null) {
        el.style.overflowAnchor = originalOverflowAnchorRef.current;
        originalOverflowAnchorRef.current = null;
      }
      if (originalScrollBehaviorRef.current !== null) {
        el.style.scrollBehavior = originalScrollBehaviorRef.current;
        originalScrollBehaviorRef.current = null;
      }
      el.scrollTop = 0;
      lastKnownYRef.current = 0;
      requestAnimationFrame(() => {
        isRestoringRef.current = false;
      });
      return;
    }

    let rafId = 0;
    let attempts = 0;
    const maxAttempts = isTimelineRoute(key) ? 90 : 45;
    const minAttempts = isTimelineRoute(key) ? 18 : 3;
    const neededHeight = targetY + el.clientHeight;
    const transitionGuardHeight = isTimelineRoute(key) ? Math.max(targetY, el.clientHeight * 2) : 0;
    const missingHeight = Math.max(0, neededHeight - el.scrollHeight, transitionGuardHeight);

    if (originalOverflowAnchorRef.current === null) {
      originalOverflowAnchorRef.current = el.style.overflowAnchor;
    }
    if (originalScrollBehaviorRef.current === null) {
      originalScrollBehaviorRef.current = el.style.scrollBehavior;
    }
    el.style.overflowAnchor = 'none';
    el.style.scrollBehavior = 'auto';

    if (originalPaddingBottomRef.current === null) {
      originalPaddingBottomRef.current = el.style.paddingBottom;
    }
    el.style.paddingBottom = `${missingHeight}px`;

    el.scrollTop = targetY;
    lastKnownYRef.current = targetY;

    const restore = () => {
      const container = scrollRef.current;
      if (!container) return;

      attempts += 1;
      container.scrollTop = targetY;
      lastKnownYRef.current = targetY;
      const contentHeightWithoutGuard = container.scrollHeight - missingHeight;
      const realContentHasCaughtUp = contentHeightWithoutGuard >= targetY + container.clientHeight;

      if ((attempts >= minAttempts && realContentHasCaughtUp) || attempts >= maxAttempts) {
        if (originalPaddingBottomRef.current !== null) {
          container.style.paddingBottom = originalPaddingBottomRef.current;
          originalPaddingBottomRef.current = null;
        }
        if (originalOverflowAnchorRef.current !== null) {
          container.style.overflowAnchor = originalOverflowAnchorRef.current;
          originalOverflowAnchorRef.current = null;
        }
        if (originalScrollBehaviorRef.current !== null) {
          container.style.scrollBehavior = originalScrollBehaviorRef.current;
          originalScrollBehaviorRef.current = null;
        }
        container.scrollTop = targetY;
        lastKnownYRef.current = targetY;
        requestAnimationFrame(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = targetY;
            lastKnownYRef.current = targetY;
          }
          isRestoringRef.current = false;
        });
        return;
      }

      rafId = requestAnimationFrame(restore);
    };

    rafId = requestAnimationFrame(restore);

    return () => {
      cancelAnimationFrame(rafId);
      if (originalPaddingBottomRef.current !== null) {
        restoreElement.style.paddingBottom = originalPaddingBottomRef.current;
        originalPaddingBottomRef.current = null;
      }
      if (originalOverflowAnchorRef.current !== null) {
        restoreElement.style.overflowAnchor = originalOverflowAnchorRef.current;
        originalOverflowAnchorRef.current = null;
      }
      if (originalScrollBehaviorRef.current !== null) {
        restoreElement.style.scrollBehavior = originalScrollBehaviorRef.current;
        originalScrollBehaviorRef.current = null;
      }
      isRestoringRef.current = false;
    };
  }, [key, navType, scrollRef]);
}
