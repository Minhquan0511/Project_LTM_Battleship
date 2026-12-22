/**
 * protocol.ts - Tên bản tin, kiểu dữ liệu và hàm request().
 *
 * Giữ đồng bộ với docs/protocol.md và server/src/core/dispatcher.c.
 *
 *   const res = await request(MSG.AUTH_LOGIN, { username, password });
 *   if (!res.ok) console.log(res.error.code);
 */
import { bridge, type WireMessage } from './bridge';

/** Bản tin client gửi lên */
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
} as const;

/** Sự kiện server tự đẩy xuống (không có req_id) */
export const EVT = {
  LOBBY_UPDATE: 'LOBBY_UPDATE',
  CHALLENGE_RECEIVED: 'CHALLENGE_RECEIVED',
  CHALLENGE_CANCELLED: 'CHALLENGE_CANCELLED',
  MATCH_START: 'MATCH_START',
  MATCH_BEGIN: 'MATCH_BEGIN',
  FIRE_RESULT: 'FIRE_RESULT',
  TURN_TIMEOUT: 'TURN_TIMEOUT',
  OPPONENT_DISCONNECTED: 'OPPONENT_DISCONNECTED',
  OPPONENT_RECONNECTED: 'OPPONENT_RECONNECTED',
  MATCH_SYNC: 'MATCH_SYNC',
  MATCH_END: 'MATCH_END',
  REMATCH_RECEIVED: 'REMATCH_RECEIVED',
  SESSION_KICKED: 'SESSION_KICKED',
} as const;

/* ---------------- Kiểu dữ liệu trong "data" ---------------- */

/** Tàu trên đường truyền: không có tên, chỉ độ dài + vị trí */
export interface WireShip {
  length: number;
  row: number;
  col: number;
  dir: 'H' | 'V';
}

export type ServerPlayerState =
  | 'OFFLINE'
  | 'ONLINE'
  | 'IN_QUEUE'
  | 'CHALLENGING'
  | 'PLACING_SHIPS'
  | 'IN_GAME'
  | 'DISCONNECTED_IN_GAME';

export interface LobbyPlayer {
  user_id: number;
  username: string;
  elo: number;
  state: ServerPlayerState;
}

export interface LoginData {
  session_id: string;
  user_id: number;
  username: string;
  elo: number;
  /** Có khi nhận lại phiên đang mất kết nối giữa trận: 'IN_GAME' | 'PLACING_SHIPS' | 'ONLINE' */
  state?: string;
}

export interface ProfileData {
  user_id: number;
  username: string;
  elo: number;
  wins: number;
  losses: number;
  rank?: number;
}

export interface LeaderboardRow {
  user_id: number;
  username: string;
  elo: number;
  wins: number;
  losses: number;
  rank?: number;
}

export interface HistoryRow {
  match_id: number;
  opponent_name: string;
  is_ai: boolean;
  winner_id: number | null;
  reason: string;
  started_at: number; // giây Unix
  ended_at: number;
  elo_change: number;
}

export interface ReplayMove {
  move_no: number;
  shooter_id: number | null; // null = máy bắn
  row: number;
  col: number;
  result: 'MISS' | 'HIT' | 'SUNK';
}

export interface ReplayData {
  match_id: number;
  is_ai: boolean;
  player_a_id: number;
  player_b_id: number | null;
  player_a_name: string;
  player_b_name: string;
  ships_a: WireShip[];
  ships_b: WireShip[];
  moves: ReplayMove[];
  winner_id: number | null;
  reason: string;
  started_at: number;
  ended_at: number;
  elo_change_a: number;
  elo_change_b: number;
}

export interface MatchEndData {
  match_id: number;
  winner_id: number | null;
  loser_id: number | null;
  reason: 'ALL_SHIPS_SUNK' | 'SURRENDER' | 'RECONNECT_TIMEOUT' | 'TURN_TIMEOUT_LIMIT' | string;
  elo_change: Record<string, number>;
}

/* ---------------- request() ---------------- */

export type Reply<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

const REQUEST_TIMEOUT_MS = 10000;
let nextReqId = 1;
const pending = new Map<number, { resolve: (m: WireMessage) => void; timer: number }>();

const fail = (code: string, message: string) => ({ ok: false as const, error: { code, message } });

/**
 * Gửi yêu cầu và chờ phản hồi có cùng req_id.
 * Luôn resolve (không reject) để component xử lí gọn.
 */
export function request<T = Record<string, never>>(type: string, data: object = {}): Promise<Reply<T>> {
  if (!bridge) return Promise.resolve(fail('NO_SERVER', 'Ứng dụng đang chạy chế độ xem thiết kế, không có máy chủ.'));
  const reqId = nextReqId++;
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pending.delete(reqId);
      resolve(fail('TIMEOUT', 'Máy chủ không phản hồi.'));
    }, REQUEST_TIMEOUT_MS);
    pending.set(reqId, { resolve: (m) => resolve(m as Reply<T>), timer });

    bridge!.send({ type, req_id: reqId, data }).then((sent) => {
      if (!sent) {
        window.clearTimeout(timer);
        pending.delete(reqId);
        resolve(fail('NOT_CONNECTED', 'Chưa kết nối được tới máy chủ.'));
      }
    });
  });
}

/** Gọi với MỌI bản tin từ server. Trả về true nếu là phản hồi của một request() đang chờ. */
export function resolvePending(msg: WireMessage): boolean {
  if (typeof msg.req_id !== 'number') return false;
  const entry = pending.get(msg.req_id);
  if (!entry) return false;
  window.clearTimeout(entry.timer);
  pending.delete(msg.req_id);
  entry.resolve(msg);
  return true;
}

/** Thông báo lỗi tiếng Việt cho các mã lỗi hay gặp */
export function errorText(code: string, fallback?: string): string {
  const map: Record<string, string> = {
    INVALID_CREDENTIALS: 'Tên đăng nhập hoặc mật khẩu chưa đúng.',
    ALREADY_LOGGED_IN: 'Tài khoản đang đăng nhập ở thiết bị khác.',
    USERNAME_EXISTS: 'Tên này đã được sử dụng. Hãy chọn tên khác.',
    INVALID_ACCOUNT_DATA: 'Thông tin tài khoản chưa hợp lệ.',
    NOT_CONNECTED: 'Chưa kết nối được tới máy chủ.',
    TIMEOUT: 'Máy chủ không phản hồi.',
    NOT_IMPLEMENTED: 'Máy chủ chưa cài đặt chức năng này.',
    NOT_YOUR_TURN: 'Chưa đến lượt của bạn.',
    CELL_ALREADY_SHOT: 'Ô này đã được bắn.',
    OUT_OF_BOARD: 'Tọa độ nằm ngoài bàn cờ.',
    WRONG_MOVE_NO: 'Lệch số thứ tự nước đi, đang đồng bộ lại.',
    SHIP_OUT_OF_BOARD: 'Có tàu nằm ngoài bàn cờ.',
    SHIP_OVERLAP: 'Có tàu chồng lên nhau.',
    WRONG_FLEET: 'Hạm đội chưa đúng cấu hình 5-4-3-3-2.',
    PLAYER_NOT_AVAILABLE: 'Người chơi này hiện không thể nhận lời mời.',
    DUPLICATE_CHALLENGE: 'Bạn đã gửi lời mời cho người này rồi.',
    CHALLENGE_NOT_FOUND: 'Lời mời không còn hiệu lực.',
    INVALID_STATE: 'Thao tác không hợp lệ ở trạng thái hiện tại.',
    NOT_LOGGED_IN: 'Cần đăng nhập trước.',
  };
  return map[code] ?? fallback ?? code;
}
