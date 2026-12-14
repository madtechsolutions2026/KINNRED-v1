import { io } from 'socket.io-client';
import { API_ORIGIN } from './api';

/**
 * Server-to-client realtime events (backend `realtime.interface.ts`). There are
 * deliberately no client-to-server events — sending is a REST call, the socket
 * only delivers.
 */
/**
 * ONE socket instance for the whole app lifetime. Never recreated — that way
 * `onRealtime` listeners survive token changes and network blips (socket.io
 * re-attaches them on reconnect). Auth changes just re-handshake the transport.
 */
let socket = null;
let currentToken = null;

function ensureSocket() {
  if (socket) return socket;
  socket = io(`${API_ORIGIN}/realtime`, {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
  });
  if (__DEV__) {
    socket.on('connect', () => console.log('[realtime] connected', socket?.id));
    socket.on('disconnect', (r) => console.log('[realtime] disconnected', r));
    socket.on('connect_error', (e) => console.log('[realtime] connect_error', e.message));
  }
  return socket;
}

/**
 * Point the connection at a session. Re-handshakes if the token changed; a
 * null token tears the connection down.
 */
export function connectRealtime(accessToken) {
  const s = ensureSocket();
  if (currentToken === accessToken && s.connected) return;
  currentToken = accessToken;
  s.auth = { token: accessToken };
  if (s.connected) s.disconnect();
  s.connect();
}

export function disconnectRealtime() {
  currentToken = null;
  socket?.disconnect();
}

/** Subscribe to one event. Returns an unsubscribe fn. */
export function onRealtime(event, listener) {
  const s = ensureSocket();
  s.on(event, listener);
  return () => {
    s.off(event, listener);
  };
}

export function isRealtimeConnected() {
  return socket?.connected ?? false;
}
