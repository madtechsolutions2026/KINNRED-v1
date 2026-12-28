/**
 * Tiny shared flag: the signed-in app shell (SetupGate) says when its first
 * screen is ready, so the brand splash can stay up until then instead of
 * handing over to a bare spinner.
 */
let ready = false;
const listeners = new Set();

export function setBootReady(value) {
  if (ready === value) return;
  ready = value;
  listeners.forEach((fn) => fn(ready));
}

export function isBootReady() {
  return ready;
}

export function subscribeBootReady(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
