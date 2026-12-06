/**
 * gameStore.js - Toàn bộ trạng thái giao diện (Zustand).
 *
 * Nguyên tắc: mọi thay đổi do server gây ra đều đi qua handleServerMessage().
 * Component chỉ đọc state và gọi request(); không tự quyết định kết quả nước đi.
 */
import { create } from 'zustand';
import { bridge, resolvePending, EVT, MSG } from '../api/protocol.js';
import { CELL, createGrid, gridFromShips, shipCells } from '../game/fleet.js';

/** Các màn hình của app */
export const SCREEN = {
  LOGIN: 'login',
  REGISTER: 'register',
  LOBBY: 'lobby',
  PLACEMENT: 'placement',
  GAME: 'game',
  RESULT: 'result',
  LEADERBOARD: 'leaderboard',
  HISTORY: 'history',
  REPLAY: 'replay',
};

const initialMatch = () => ({
  matchId: null,
  opponent: null, // { user_id, username, elo }
  myShips: [], // [{id, length, row, col, dir}]
  myGrid: createGrid(), // bàn của mình: tàu + phát bắn của đối thủ
  enemyGrid: createGrid(), // bàn tấn công: các phát mình đã bắn
  moveNo: 0, // số nước cuối cùng đã áp dụng
  myTurn: false,
  turnDeadline: null, // Date.now() + remaining_ms
  opponentOnline: true,
  result: null, // dữ liệu MATCH_END
});

export const useGameStore = create((set, get) => ({
  connection: { state: 'disconnected', detail: '' },
  screen: SCREEN.LOGIN,
  user: null, // { user_id, username, elo }
  lobbyPlayers: [],
  invites: [], // lời mời đến, theo thứ tự đến
  match: initialMatch(),
  replayMatchId: null,
  toast: null, // { kind: 'error'|'info', text }

  // ---------- action cho component ----------
  goTo: (screen) => set({ screen }),
  showToast: (text, kind = 'error') => {
    set({ toast: { text, kind } });
    setTimeout(() => {
      if (get().toast?.text === text) set({ toast: null });
    }, 4000);
  },
  setUser: (user) => set({ user }),
  setMyShips: (ships) =>
    set((s) => ({ match: { ...s.match, myShips: ships, myGrid: gridFromShips(ships) } })),
  openReplay: (matchId) => set({ replayMatchId: matchId, screen: SCREEN.REPLAY }),
  resetMatch: () => set({ match: initialMatch() }),

  // ---------- xử lí bản tin từ server ----------
  handleServerMessage: (msg) => {
    // Phản hồi cho request() đang chờ -> component tự xử lí
    if (resolvePending(msg)) return;

    const d = msg.data || {};
    const { match } = get();

    switch (msg.type) {
      case 'AUTH_RESUME':
        // main process tự gửi AUTH_RESUME khi kết nối lại (không qua request())
        if (msg.ok) {
          set({ user: { user_id: d.user_id, username: d.username, elo: d.elo } });
          get().showToast('Da khoi phuc phien', 'info');
          if (!match.matchId) set({ screen: SCREEN.LOBBY });
        } else {
          set({ user: null, screen: SCREEN.LOGIN, match: initialMatch() });
          get().showToast('Phien da het han, vui long dang nhap lai');
        }
        break;

      case EVT.LOBBY_UPDATE:
        set({ lobbyPlayers: d.players || [] });
        break;

      case EVT.CHALLENGE_RECEIVED:
        set((s) => ({ invites: [...s.invites, d] }));
        break;

      case EVT.CHALLENGE_CANCELLED:
        set((s) => ({ invites: s.invites.filter((i) => i.challenge_id !== d.challenge_id) }));
        break;

      case EVT.MATCH_START:
        set({
          invites: [],
          match: { ...initialMatch(), matchId: d.match_id, opponent: d.opponent },
          screen: SCREEN.PLACEMENT,
        });
        break;

      case EVT.MATCH_BEGIN:
        set({
          match: {
            ...match,
            myTurn: d.first_turn_user_id === get().user?.user_id,
            turnDeadline: d.turn_remaining_ms ? Date.now() + d.turn_remaining_ms : null,
          },
          screen: SCREEN.GAME,
        });
        break;

      case EVT.FIRE_RESULT:
        applyFireResult(set, get, d);
        break;

      case EVT.TURN_TIMEOUT:
        // TODO(Trâm): cập nhật lượt theo d.next_turn_user_id, thông báo
        set({
          match: {
            ...match,
            myTurn: d.next_turn_user_id === get().user?.user_id,
            turnDeadline: d.turn_remaining_ms ? Date.now() + d.turn_remaining_ms : null,
          },
        });
        break;

      case EVT.OPPONENT_DISCONNECTED:
        set({ match: { ...match, opponentOnline: false, turnDeadline: null } });
        get().showToast(`Doi thu mat ket noi, cho toi da ${d.reconnect_wait_sec ?? '?'}s`, 'info');
        break;

      case EVT.OPPONENT_RECONNECTED:
        set({ match: { ...match, opponentOnline: true } });
        break;

      case EVT.MATCH_SYNC:
        // TODO(Trâm - mục 19): dựng lại toàn bộ match từ d (bàn của mình,
        // các ô đã bắn, tàu đối thủ đã chìm, lượt, thời gian còn lại)
        set({ screen: SCREEN.GAME });
        break;

      case EVT.MATCH_END:
        set({ match: { ...match, result: d, myTurn: false, turnDeadline: null }, screen: SCREEN.RESULT });
        break;

      case EVT.REMATCH_RECEIVED:
        // TODO(Trâm - mục 16): hiện hộp thoại chấp nhận / từ chối
        get().showToast('Doi thu muon dau lai', 'info');
        break;

      case EVT.SESSION_KICKED:
        set({ user: null, screen: SCREEN.LOGIN, match: initialMatch() });
        get().showToast('Tai khoan dang nhap o noi khac');
        break;

      default:
        // Lỗi không gắn với request nào (ví dụ BAD_JSON)
        if (msg.ok === false) {
          get().showToast(`${msg.error?.code}: ${msg.error?.message}`);
        } else {
          console.log('[store] ban tin chua xu li:', msg);
        }
    }
  },
}));

/**
 * FIRE_RESULT: cập nhật bàn cờ theo kết quả server gửi.
 * move_no phải tăng đúng 1; lệch thì có nghĩa là đã lỡ bản tin -> cần MATCH_SYNC.
 */
function applyFireResult(set, get, d) {
  const { match, user } = get();
  if (d.match_id !== match.matchId) return;
  if (d.move_no !== match.moveNo + 1) {
    console.warn('[store] lech move_no', match.moveNo, '->', d.move_no);
    // TODO(Trâm): gửi yêu cầu đồng bộ lại (vd. AUTH_RESUME hoặc MATCH_SYNC_REQUEST)
  }

  const iShot = d.shooter_id === user?.user_id;
  const grid = (iShot ? match.enemyGrid : match.myGrid).map((row) => [...row]);
  const mark = d.result === 'MISS' ? CELL.MISS : d.result === 'HIT' ? CELL.HIT : CELL.SUNK;
  grid[d.row][d.col] = mark;
  if (d.result === 'SUNK' && d.sunk_ship) {
    for (const [r, c] of shipCells(d.sunk_ship)) grid[r][c] = CELL.SUNK;
  }

  set({
    match: {
      ...match,
      [iShot ? 'enemyGrid' : 'myGrid']: grid,
      moveNo: d.move_no,
      myTurn: d.next_turn_user_id === user?.user_id,
      turnDeadline: d.turn_remaining_ms ? Date.now() + d.turn_remaining_ms : null,
    },
  });
}

/** Gắn store vào cầu nối Electron. Gọi một lần trong App.jsx. */
export function connectStoreToBridge() {
  if (!bridge) {
    useGameStore.setState({ connection: { state: 'no-bridge', detail: 'Mo bang trinh duyet' } });
    return () => {};
  }
  bridge.getStatus().then((status) => useGameStore.setState({ connection: status }));
  const offStatus = bridge.onStatus((status) => useGameStore.setState({ connection: status }));
  const offMessage = bridge.onMessage((msg) => useGameStore.getState().handleServerMessage(msg));
  return () => {
    offStatus();
    offMessage();
  };
}

export { MSG };
