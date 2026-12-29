import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const MAIN_CONTENT_ID = "main-content";

// Every route shares one scroll container, so each URL's position is remembered separately.
const savedPositions = new Map<string, number>();

/**
 * Starts new pages at the top, but returns to the remembered position on browser Back/Forward and
 * on in-app back links, which are marked with `state: { restoreScroll: true }`.
 */
export const useScrollToTop = () => {
  const { pathname, search, state } = useLocation();
  const navigationType = useNavigationType();
  const previousPathname = useRef<string | null>(null);
  const url = `${pathname}${search}`;
  const shouldRestore =
    navigationType === "POP" ||
    (state as { restoreScroll?: boolean } | null)?.restoreScroll === true;

  useEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  // Save while scrolling: by the time the next page renders, the value may already be clamped.
  useLayoutEffect(() => {
    const handleScroll = (event: Event) => {
      if (event.target instanceof HTMLElement && event.target.id === MAIN_CONTENT_ID) {
        savedPositions.set(url, event.target.scrollTop);
      }
    };
    document.addEventListener("scroll", handleScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", handleScroll, { capture: true });
  }, [url]);

  useLayoutEffect(() => {
    const main = document.getElementById(MAIN_CONTENT_ID);
    if (previousPathname.current !== pathname) {
      previousPathname.current = pathname;
      main?.scrollTo(0, shouldRestore ? (savedPositions.get(url) ?? 0) : 0);
      window.scrollTo(0, 0);
    }
    // Also covers query-only changes, which keep the current position under a new URL.
    if (main) savedPositions.set(url, main.scrollTop);
  }, [pathname, shouldRestore, url]);
};
