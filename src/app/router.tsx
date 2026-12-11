import { useEffect, useState } from 'react';

/**
 * Hash routing: GitHub Pages serves a single index.html with no rewrites, so paths live
 * after the '#'. Refreshing any route works and the app runs under any subpath.
 */
export type Route = { name: 'library' } | { name: 'read'; bookId: string };

export const parseHash = (hash: string): Route => {
  const m = /^#\/read\/([^/?#]+)/.exec(hash);
  if (m) return { name: 'read', bookId: decodeURIComponent(m[1]) };
  return { name: 'library' };
};

export const navigate = (route: Route): void => {
  const hash = route.name === 'read' ? `#/read/${encodeURIComponent(route.bookId)}` : '#/';
  if (window.location.hash !== hash) window.location.hash = hash;
};

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
