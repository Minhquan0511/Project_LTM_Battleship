/**
 * protocol.js - Tên bản tin và hàm gửi yêu cầu lên server.
 *
 * Giữ đồng bộ với server/src/core/dispatcher.c và docs/protocol.md.
 *
 * Cách dùng trong component:
 *   const res = await request(MSG.AUTH_LOGIN, { username, password });
 *   if (!res.ok) showError(res.error.message);
 */

/** Bản tin client gửi lên (yêu cầu) */
export const MSG = {
  PING: 'PING',
  ECHO: 'ECHO',

  AUTH_REGISTER: 'AUTH_REGISTER',
  AUTH_LOGIN: 'AUTH_LOGIN',
  AUTH_LOGOUT: 'AUTH_LOGOUT',
  AUTH_RESUME: 'AUTH_RESUME',
  ACCOUNT_GET_PROFILE: 'ACCOUNT_GET_PROFILE',

  LOBBY_LIST: 'LOBBY_LIST',
  CHALLENGE_SEND: 'CHALLENGE_SEND',
  CHALLENGE_CANCEL: 'CHALLENGE_CANCEL',
  CHALLENGE_ACCEPT: 'CHALLENGE_ACCEPT',
  CHALLENGE_DECLINE: 'CHALLENGE_DECLINE',
  AI_MATCH_CREATE: 'AI_MATCH_CREATE',
  LEADERBOARD_GET: 'LEADERBOARD_GET',

  MATCH_PLACE_SHIPS: 'MATCH_PLACE_SHIPS',
  GAME_FIRE: 'GAME_FIRE',
  MATCH_SURRENDER: 'MATCH_SURRENDER',
  REMATCH_SEND: 'REMATCH_SEND',
  REMATCH_ACCEPT: 'REMATCH_ACCEPT',
  REMATCH_DECLINE: 'REMATCH_DECLINE',
  HISTORY_LIST: 'HISTORY_LIST',
  HISTORY_GET: 'HISTORY_GET',
};

/** Sự kiện server tự đẩy xuống (không có req_id) */
export const EVT = {
  LOBBY_UPDATE: 'LOBBY_UPDATE',
  CHALLENGE_RECEIVED: 'CHALLENGE_RECEIVED',
  CHALLENGE_CANCELLED: 'CHALLENGE_CANCELLED',
  MATCH_START: 'MATCH_START', // vào màn bố trí tàu
  MATCH_BEGIN: 'MATCH_BEGIN', // cả hai đã sẵn sàng, bắt đầu bắn
  FIRE_RESULT: 'FIRE_RESULT',
  TURN_TIMEOUT: 'TURN_TIMEOUT',
  OPPONENT_DISCONNECTED: 'OPPONENT_DISCONNECTED',
  OPPONENT_RECONNECTED: 'OPPONENT_RECONNECTED',
  MATCH_SYNC: 'MATCH_SYNC',
  MATCH_END: 'MATCH_END',
  REMATCH_RECEIVED: 'REMATCH_RECEIVED',
  SESSION_KICKED: 'SESSION_KICKED',
};

const REQUEST_TIMEOUT_MS = 10000;

/** Cầu nối do preload.cjs cung cấp; null khi mở bằng trình duyệt thường (npm run dev:web) */
export const bridge = typeof window !== 'undefined' && window.battleship ? window.battleship : null;

let nextReqId = 1;
const pending = new Map(); // req_id -> { resolve, timer }

/**
 * Gửi yêu cầu và chờ phản hồi có cùng req_id.
 * Luôn resolve (không reject) với dạng { ok, data?, error? } để component xử lí gọn.
 */
export function request(type, data = {}) {
  if (!bridge) {
    return Promise.resolve(fail('NO_BRIDGE', 'Chi chay duoc trong app Electron'));
  }

  const reqId = nextReqId++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(reqId);
      resolve(fail('TIMEOUT', 'Server khong phan hoi'));
    }, REQUEST_TIMEOUT_MS);

    pending.set(reqId, { resolve, timer });

    bridge.send({ type, req_id: reqId, data }).then((sent) => {
      if (!sent) {
        clearTimeout(timer);
        pending.delete(reqId);
        resolve(fail('NOT_CONNECTED', 'Chua ket noi toi server'));
      }
    });
  });
}

/**
 * Gọi cho MỌI bản tin từ server (xem store/gameStore.js).
 * Trả về true nếu đây là phản hồi của một request() đang chờ.
 */
export function resolvePending(msg) {
  if (typeof msg.req_id !== 'number') return false;
  const entry = pending.get(msg.req_id);
  if (!entry) return false;
  clearTimeout(entry.timer);
  pending.delete(msg.req_id);
  entry.resolve(msg);
  return true;
}

function fail(code, message) {
  return { ok: false, error: { code, message } };
}
