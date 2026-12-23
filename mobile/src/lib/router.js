/**
 * Path-based navigation on top of React Navigation.
 *
 * Screens navigate with paths like '/circles/abc123/chat' (the API they used
 * with expo-router), and this module turns a path into the right nested
 * React Navigation action. The navigator tree is in src/navigation/.
 *
 *   const router = useRouter();
 *   router.push('/pings/42');
 *   router.push({ pathname: '/verify', params: { phone } });
 *   router.replace('/grid');
 *   router.back();
 *   const { shortId } = useLocalSearchParams();
 */
import { useEffect, useSyncExternalStore } from 'react';
import {
  CommonActions,
  StackActions,
  createNavigationContainerRef,
  useFocusEffect,
  useRoute,
} from '@react-navigation/native';

export { useFocusEffect };

export const navigationRef = createNavigationContainerRef();

// ---- Route table ----------------------------------------------------------
// Each entry: path pattern -> chain of navigator screen names, outermost first.
// `:name` segments become params of the screen at the end of the chain.
const ROUTES = [
  ['/', ['Start']],
  ['/design-preview', ['DesignPreview']],
  ['/phone', ['Auth', 'phone']],
  ['/verify', ['Auth', 'verify']],
  ['/register', ['Auth', 'register']],
  ['/grid', ['Main', 'grid', 'grid/index']],
  ['/grid/likes', ['Main', 'grid', 'grid/likes']],
  ['/grid/:shortId', ['Main', 'grid', 'grid/[shortId]']],
  ['/pings', ['Main', 'pings', 'pings/index']],
  ['/pings/:pingId', ['Main', 'pings', 'pings/[pingId]']],
  ['/circles', ['Main', 'circles', 'circles/index']],
  ['/circles/create', ['Main', 'circles', 'circles/create']],
  ['/circles/join', ['Main', 'circles', 'circles/join']],
  ['/circles/:shortId', ['Main', 'circles', 'circles/[shortId]', 'index']],
  ['/circles/:shortId/chat', ['Main', 'circles', 'circles/[shortId]', 'chat']],
  ['/circles/:shortId/members', ['Main', 'circles', 'circles/[shortId]', 'members']],
  ['/circles/:shortId/settings', ['Main', 'circles', 'circles/[shortId]', 'settings']],
  ['/circles/:shortId/posts/:postId', ['Main', 'circles', 'circles/[shortId]', 'post']],
  ['/circles/:shortId/people/:personId', ['Main', 'circles', 'circles/[shortId]', 'person']],
  ['/myspace', ['Main', 'myspace', 'myspace/index']],
  ['/myspace/edit', ['Main', 'myspace', 'myspace/edit']],
  ['/myspace/photos', ['Main', 'myspace', 'myspace/photos']],
  ['/myspace/aesthetics', ['Main', 'myspace', 'myspace/aesthetics']],
  ['/myspace/qr', ['Main', 'myspace', 'myspace/qr']],
  ['/myspace/viewers', ['Main', 'myspace', 'myspace/viewers']],
  ['/myspace/delete', ['Main', 'myspace', 'myspace/delete']],
  ['/myspace/verification', ['Main', 'myspace', 'myspace/verification']],
  ['/myspace/blocked', ['Main', 'myspace', 'myspace/blocked']],
];

function splitPath(path) {
  return String(path).split('?')[0].split('/').filter(Boolean);
}

/** '/circles/abc/chat' -> { chain: [...], params: { shortId: 'abc' } } */
export function resolvePath(href) {
  const pathname = typeof href === 'string' ? href : href.pathname;
  const extra = typeof href === 'string' ? {} : href.params ?? {};
  const parts = splitPath(pathname);
  // Literal routes win over :param routes ('/circles/create' before '/circles/:shortId').
  const ordered = [...ROUTES].sort((a, b) => countParams(a[0]) - countParams(b[0]));
  for (const [pattern, chain] of ordered) {
    const pp = splitPath(pattern);
    if (pp.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < pp.length; i++) {
      if (pp[i].startsWith(':')) params[pp[i].slice(1)] = decodeURIComponent(parts[i]);
      else if (pp[i] !== parts[i]) { ok = false; break; }
    }
    if (ok) return { chain, params: { ...params, ...extra } };
  }
  if (__DEV__) console.warn(`[router] no screen for path "${pathname}"`);
  return null;
}

function countParams(pattern) {
  return splitPath(pattern).filter((p) => p.startsWith(':')).length;
}

/** Nested `navigate` arguments for a chain; every level gets the params. */
function nestedParams(chain, params, from = 1) {
  if (from >= chain.length) return params;
  // initial:false keeps the stack's first screen underneath, so Back works
  // after jumping straight into a detail screen (e.g. from a notification).
  return { ...params, screen: chain[from], params: nestedParams(chain, params, from + 1), initial: false };
}

/** Route names along the focused branch of the current state, outermost first. */
function currentChain(state = navigationRef.getRootState()) {
  const out = [];
  let s = state;
  while (s && s.routes) {
    const r = s.routes[s.index ?? 0];
    out.push({ name: r.name, key: r.key, state: s, params: r.params });
    s = r.state;
  }
  return out;
}

function whenReady(fn) {
  if (navigationRef.isReady()) fn();
  else setTimeout(() => whenReady(fn), 50);
}

// ---- The router -----------------------------------------------------------
export const router = {
  push(href) {
    const target = resolvePath(href);
    if (!target) return;
    whenReady(() => {
      const { chain, params } = target;
      navigationRef.dispatch(
        CommonActions.navigate({ name: chain[0], params: nestedParams(chain, params) }),
      );
    });
  },

  navigate(href) {
    router.push(href);
  },

  replace(href) {
    const target = resolvePath(href);
    if (!target) return;
    whenReady(() => {
      const { chain, params } = target;
      const cur = currentChain();
      if (!cur.length || cur[0].name !== chain[0]) {
        // Different top-level area (e.g. sign-in -> app): start fresh there.
        navigationRef.dispatch(
          CommonActions.reset({ index: 0, routes: [{ name: chain[0], params: nestedParams(chain, params) }] }),
        );
        return;
      }
      // Same area: replace the current screen in the deepest stack both share.
      let depth = 0;
      while (depth + 1 < chain.length && depth + 1 < cur.length && cur[depth + 1].name === chain[depth + 1]) depth++;
      const level = cur[depth + 1];
      if (level && level.state.type === 'stack' && depth + 1 < chain.length) {
        navigationRef.dispatch({
          ...StackActions.replace(chain[depth + 1], nestedParams(chain, params, depth + 2)),
          target: level.state.key,
        });
      } else {
        navigationRef.dispatch(
          CommonActions.navigate({ name: chain[0], params: nestedParams(chain, params) }),
        );
      }
    });
  },

  back() {
    if (navigationRef.isReady() && navigationRef.canGoBack()) navigationRef.goBack();
  },

  canGoBack() {
    return navigationRef.isReady() && navigationRef.canGoBack();
  },

  setParams(params) {
    if (navigationRef.isReady()) navigationRef.setParams(params);
  },
};

export function useRouter() {
  return router;
}

/** Params of the current screen (strings, as passed in the path / params). */
export function useLocalSearchParams() {
  return useRoute().params ?? {};
}

/** Navigates once, on mount. */
export function Redirect({ href }) {
  useEffect(() => {
    router.replace(href);
  }, [typeof href === 'string' ? href : JSON.stringify(href)]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// ---- Current path ---------------------------------------------------------
let pathListeners = new Set();
let currentPath = '/';

/** Called by the NavigationContainer on every state change. */
export function notifyNavigationState() {
  const next = pathFromState(navigationRef.getRootState());
  if (next !== currentPath) {
    currentPath = next;
    pathListeners.forEach((l) => l());
  }
}

export function usePathname() {
  return useSyncExternalStore(
    (l) => {
      pathListeners.add(l);
      return () => pathListeners.delete(l);
    },
    () => currentPath,
  );
}

/** Turns the focused screen back into a path, e.g. '/circles/abc/chat'. */
export function pathFromState(state) {
  const chain = currentChain(state);
  const names = chain.map((c) => c.name);
  const params = Object.assign({}, ...chain.map((c) => c.params ?? {}));
  for (const [pattern, routeChain] of ROUTES) {
    if (routeChain.length !== names.length) continue;
    if (routeChain.every((n, i) => n === names[i])) {
      return pattern.replace(/:([A-Za-z]+)/g, (_, k) => encodeURIComponent(params[k] ?? ''));
    }
  }
  return '/';
}
