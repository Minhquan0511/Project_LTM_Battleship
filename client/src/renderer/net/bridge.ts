/**
 * Đường truyền giữa React và server. Có hai cách nối, cùng một giao diện NetBridge:
 *
 * - Electron (bình thường): dùng window.battleship trong electron/preload.cjs,
 *   phần TCP do chương trình C bsnet lo.
 * - WebSocket (chỉ để thử giao diện trên trình duyệt), nối tới mock server:
 *     npm run mock   rồi   npm run dev:web
 *     mở http://localhost:5173/?ws=ws://127.0.0.1:5501#login
 *   Server C không có cổng WebSocket.
 *
 * Không có đường nối nào thì app chạy chế độ xem thiết kế với dữ liệu mẫu.
 */

export type NetState = 'connecting' | 'connected' | 'disconnected' | 'offline';

export interface NetStatus {
  state: NetState;
  detail?: string;
  host?: string;
  port?: number;
  /** RTT (ms) từ lúc gửi PING tới lúc nhận PONG */
  ping?: number;
}

/** Một bản tin JSON giữa client và server (xem docs/protocol.md) */
export interface WireMessage {
  type: string;
  req_id?: number;
  ok?: boolean;
  data?: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  error?: { code: string; message: string };
}

export interface NetBridge {
  platform?: string;
  send: (msg: WireMessage) => Promise<boolean>;
  getStatus: () => Promise<NetStatus>;
  onMessage: (cb: (msg: WireMessage) => void) => () => void;
  onStatus: (cb: (status: NetStatus) => void) => () => void;
}

declare global {
  interface Window {
    battleship?: Partial<NetBridge> & { platform?: string };
  }
}

/**
 * Kết nối WebSocket khi chạy thử trên trình duyệt.
 * Giống bsnet: tự kết nối lại và tự gửi AUTH_RESUME khi có session_id.
 */
function createWsBridge(url: string): NetBridge {
  const messageListeners = new Set<(m: WireMessage) => void>();
  const statusListeners = new Set<(s: NetStatus) => void>();
  let status: NetStatus = { state: 'connecting', detail: url };
  let ws: WebSocket | null = null;
  let sessionId: string | null = null;
  let resumeReqId = 1_000_000;

  const setStatus = (s: NetStatus) => {
    status = s;
    statusListeners.forEach((cb) => cb(s));
  };

  const open = () => {
    setStatus({ state: 'connecting', detail: url });
    ws = new WebSocket(url);
    ws.onopen = () => {
      setStatus({ state: 'connected', detail: url });
      if (sessionId) {
        ws?.send(JSON.stringify({ type: 'AUTH_RESUME', req_id: resumeReqId++, data: { session_id: sessionId } }));
      }
    };
    ws.onmessage = (ev) => {
      let msg: WireMessage;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (msg.type === 'PONG') return;
      if (msg.type === 'AUTH_LOGIN' && msg.ok && msg.data?.session_id) sessionId = msg.data.session_id;
      else if (msg.type === 'AUTH_LOGOUT' && msg.ok) sessionId = null;
      else if ((msg.type === 'AUTH_RESUME' && !msg.ok) || msg.type === 'SESSION_KICKED') sessionId = null;
      messageListeners.forEach((cb) => cb(msg));
    };
    ws.onclose = () => {
      setStatus({ state: 'disconnected', detail: 'thu lai sau 2s' });
      window.setTimeout(open, 2000);
    };
  };
  open();

  return {
    platform: 'web',
    send: async (msg) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify(msg));
      return true;
    },
    getStatus: async () => status,
    onMessage: (cb) => {
      messageListeners.add(cb);
      return () => messageListeners.delete(cb);
    },
    onStatus: (cb) => {
      statusListeners.add(cb);
      return () => statusListeners.delete(cb);
    },
  };
}

function pickBridge(): NetBridge | null {
  const w = typeof window !== 'undefined' ? window.battleship : undefined;
  if (w && typeof w.send === 'function') return w as NetBridge;

  const wsUrl = new URLSearchParams(window.location.search).get('ws') ?? import.meta.env.VITE_WS_URL;
  if (wsUrl) return createWsBridge(wsUrl);
  return null;
}

/** null = không có server, app chạy chế độ xem thiết kế */
export const bridge: NetBridge | null = pickBridge();
