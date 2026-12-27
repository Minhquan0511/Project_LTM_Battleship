/**
 * Lưu trạng thái lấy từ server (dùng Zustand) và các hàm gửi yêu cầu lên server.
 *
 * Mọi bản tin từ server đi qua handleServerMessage(). Màn hình chỉ đọc trạng thái
 * bằng useSession và gọi các hàm bên dưới. Lượt chơi, kết quả bắn và thắng thua
 * đều do server quyết định.
 *
 * Khi chưa đăng nhập hoặc không có server, các màn hình dùng dữ liệu mẫu.
 */
import { create } from 'zustand';
import type { Shots } from '../game/battle';
import type { Fleet, ShipId } from '../game/fleet';
import { SHIPS, cellKey, coordLabel, shipCells } from '../game/fleet';
import type { ReplayScript } from '../game/replay';
import { usePrefs, type Prefs } from '../prefs';
import type { Screen } from '../screenIds';
import { playSound } from '../sound';
import { bridge, type NetStatus, type WireMessage } from './bridge';
import { AI_NAMES, fleetToWire, fullDateTime, matchCode, wireToFleet, wireToShip } from './convert';
import {
  EVT,
  MSG,
  errorText,
  request,
  resolvePending,
  type HistoryRow,
  type LeaderboardRow,
  type LobbyPlayer,
  type LoginData,
  type MatchEndData,
  type ProfileData,
  type ReplayData,
  type WireShip,
} from './protocol';

/** Giai đoạn của một lượt trên màn trận đấu (khớp Battle2Screen) */
export type LivePhase = 'turn' | 'processing' | 'result' | 'enemy' | 'ai-thinking' | 'timeout';

export interface LiveLogEntry {
  coord: string;
  text: string;
  turn: number;
  tone: 'enemy-hit' | 'player-hit' | 'miss';
}

export interface LiveUser {
  user_id: number;
  username: string;
  elo: number;
}

export interface LiveOpponent {
  user_id: number | null;
  username: string;
  elo: number;
}

export interface LiveResult {
  end: MatchEndData;
  won: boolean;
  /** Máy chủ đã lưu kết quả vào database (false thì ELO giữ nguyên) */
  saved: boolean;
  delta: number;
  eloBefore: number;
  eloAfter: number;
  durationSec: number;
  enemySunk: number;
  mySunk: number;
  shots: number;
  hits: number;
}

export interface LiveMatch {
  matchId: number;
  code: string;
  isAi: boolean;
  aiLevel: string | null;
  opponent: LiveOpponent;
  myFleet: Fleet;
  placed: boolean;
  started: boolean;
  /** Phát bắn của mình lên biển đối thủ */
  myShots: Shots;
  /** Phát bắn của đối thủ lên biển mình */
  enemyShots: Shots;
  /** Các tàu đối thủ đã chìm (server tiết lộ khi chìm) */
  enemySunkFleet: Fleet;
  moveNo: number;
  myTurn: boolean;
  turnDeadline: number | null;
  phase: LivePhase;
  nextPhase: LivePhase | null;
  lastShot: { col: number; row: number } | null;
  log: LiveLogEntry[];
  opponentOnline: boolean;
  /** Đối thủ rớt mạng: quá lúc này mà chưa quay lại thì họ thua */
  opponentDeadline: number | null;
  /** Khác null = trận tạm dừng, mọi đồng hồ đứng yên tại thời điểm này */
  frozenAt: number | null;
  /** Mình rớt mạng từ lúc nào, null = đang có mạng */
  downAt: number | null;
  restored: boolean;
  startedAt: number;
  shots: number;
  hits: number;
  result: LiveResult | null;
}

export interface LiveInvite {
  kind: 'challenge' | 'rematch';
  challenge_id?: number;
  match_id?: number;
  from_user_id: number;
  from_username: string;
  from_elo: number;
  at: number;
}

export interface LiveOutgoing {
  challenge_id: number;
  to: LobbyPlayer;
  at: number;
}

export interface LiveReplay {
  matchId: number;
  code: string;
  script: ReplayScript;
  meName: string;
  enemyName: string;
  winnerText: string;
  eloLines: [string, string];
  startText: string;
  endText: string;
  durationSec: number;
}

export interface SessionState {
  net: NetStatus;
  hasServer: boolean;
  screen: Screen | null;
  user: LiveUser | null;
  profile: ProfileData | null;
  lobby: LobbyPlayer[];
  invites: LiveInvite[];
  outgoing: LiveOutgoing | null;
  rematchTo: LiveOpponent | null;
  match: LiveMatch | null;
  history: HistoryRow[] | null;
  leaderboard: { players: LeaderboardRow[]; me: LeaderboardRow | null } | null;
  replay: LiveReplay | null;
  toast: { text: string; kind: 'error' | 'info' } | null;
}

export const useSession = create<SessionState>(() => ({
  net: { state: bridge ? 'connecting' : 'offline' },
  hasServer: !!bridge,
  screen: null,
  user: null,
  profile: null,
  lobby: [],
  invites: [],
  outgoing: null,
  rematchTo: null,
  match: null,
  history: null,
  leaderboard: null,
  replay: null,
  toast: null,
}));

const get = () => useSession.getState();
const set = useSession.setState;

/** true khi màn hình nên hiện dữ liệu thật (đã đăng nhập qua server) */
export const isLive = () => !!get().user;

/* App.tsx đăng kí hàm chuyển màn go() ở đây */

let navigateFn: (s: Screen) => void = () => {};
export function setNavigator(fn: (s: Screen) => void) {
  navigateFn = fn;
}
const navigate = (s: Screen) => {
  set({ screen: s }); // cập nhật ngay: lời từ chối tự động có thể về trước khi React vẽ xong màn mới
  navigateFn(s);
};

let toastTimer: number | undefined;
export function showToast(text: string, kind: 'error' | 'info' = 'error') {
  set({ toast: { text, kind } });
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => set({ toast: null }), 4000);
}

/** Thông báo có thể tắt ở màn Cài đặt */
function notify(pref: keyof Prefs, text: string) {
  if (usePrefs.getState()[pref]) showToast(text, 'info');
}

const waitPhase = (m: LiveMatch): LivePhase => (m.isAi ? 'ai-thinking' : 'enemy');

function updateMatch(patch: Partial<LiveMatch> | ((m: LiveMatch) => Partial<LiveMatch>)) {
  const m = get().match;
  if (!m) return;
  const p = typeof patch === 'function' ? patch(m) : patch;
  set({ match: { ...m, ...p } });
}

/** Sau phase 'result' / 'timeout' chờ một chút rồi chuyển sang nextPhase */
function schedulePhase(matchId: number, delayMs: number) {
  window.setTimeout(() => {
    const m = get().match;
    if (!m || m.matchId !== matchId || m.result) return;
    if ((m.phase === 'result' || m.phase === 'timeout') && m.nextPhase) {
      updateMatch({ phase: m.nextPhase, nextPhase: null, lastShot: m.nextPhase === 'turn' ? null : m.lastShot });
    }
  }, delayMs);
}

const deadlineFrom = (ms: unknown) => (typeof ms === 'number' && ms > 0 ? Date.now() + ms : null);

/** Đặt lại hai đồng hồ (lượt và trận) theo số server gửi; paused = đứng yên */
const clocksFrom = (d: { turn_remaining_ms?: number; elapsed_ms?: number }, m: LiveMatch, paused: boolean) => ({
  turnDeadline: deadlineFrom(d.turn_remaining_ms),
  startedAt: typeof d.elapsed_ms === 'number' ? Date.now() - d.elapsed_ms : m.startedAt,
  frozenAt: paused ? Date.now() : null,
  downAt: null,
});

const pushLog = (log: LiveLogEntry[], e: LiveLogEntry) => [e, ...log].slice(0, 3);

function newMatch(d: { match_id: number; opponent?: Partial<LiveOpponent>; is_ai?: boolean; ai_level?: string | null }): LiveMatch {
  const isAi = !!d.is_ai;
  const aiLevel = d.ai_level ?? null;
  const aiName = aiLevel && AI_NAMES[aiLevel] ? `${AI_NAMES[aiLevel].name} · AI` : 'Máy · AI';
  return {
    matchId: d.match_id,
    code: matchCode(d.match_id, isAi),
    isAi,
    aiLevel,
    opponent: {
      user_id: d.opponent?.user_id ?? null,
      username: d.opponent?.username ?? (isAi ? aiName : 'Đối thủ'),
      elo: d.opponent?.elo ?? 0,
    },
    myFleet: {},
    placed: false,
    started: false,
    myShots: {},
    enemyShots: {},
    enemySunkFleet: {},
    moveNo: 0,
    myTurn: false,
    turnDeadline: null,
    phase: 'enemy',
    nextPhase: null,
    lastShot: null,
    log: [],
    opponentOnline: true,
    opponentDeadline: null,
    frozenAt: null,
    downAt: null,
    restored: false,
    startedAt: Date.now(),
    shots: 0,
    hits: 0,
    result: null,
  };
}

function countSunk(fleet: Fleet, shots: Shots) {
  return Object.values(fleet).filter((s) => s && shipCells(s).every(([c, r]) => shots[cellKey(c, r)] === 'hit')).length;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function handleServerMessage(msg: WireMessage) {
  if (resolvePending(msg)) return;
  const d: any = msg.data ?? {};
  const me = get().user;

  switch (msg.type) {
    case MSG.AUTH_RESUME: // bsnet tự gửi khi kết nối lại, resumeAfterReload() gửi khi tải lại trang
      if (msg.ok) {
        set({ user: { user_id: d.user_id, username: d.username, elo: d.elo } });
        notify('connection', 'Đã kết nối lại máy chủ.');
        if (!d.state || d.state === 'ONLINE') {
          const missedEnd = !!get().match && !get().match!.result;
          if (missedEnd) {
            set({ match: null });
            showToast('Trận đấu đã kết thúc khi bạn mất kết nối.', 'info');
          }
          if (missedEnd || get().screen === 'login') navigate('home2');
          refreshLobby();
          if (get().screen === 'matchmaking') findMatch(); // nối lại mạng thì vào lại hàng chờ
        }
      } else {
        const lost = !!get().match && !get().match!.result;
        resetSession();
        navigate('login');
        showToast(lost ? 'Bạn mất kết nối quá lâu nên trận đã kết thúc. Vui lòng đăng nhập lại.' : 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      }
      break;

    case EVT.SESSION_KICKED:
      resetSession();
      navigate('login');
      showToast('Tài khoản vừa đăng nhập ở nơi khác.');
      break;

    case EVT.LOBBY_UPDATE:
      set({ lobby: d.players ?? [] });
      break;

    case EVT.CHALLENGE_RECEIVED:
      receiveInvite(
        { kind: 'challenge', challenge_id: d.challenge_id, from_user_id: d.from_user_id, from_username: d.from_username, from_elo: d.from_elo, at: Date.now() },
        `${d.from_username} muốn thách đấu bạn!`,
      );
      break;

    case EVT.CHALLENGE_CANCELLED: {
      const out = get().outgoing;
      set((s) => ({ invites: s.invites.filter((i) => i.challenge_id !== d.challenge_id) }));
      if (out && out.challenge_id === d.challenge_id) {
        set({ outgoing: null });
        showToast(d.reason === 'DECLINED' ? `${out.to.username} đã từ chối lời mời.` : 'Lời mời đã bị hủy.', 'info');
        if (get().screen === 'challenge-sent') navigate('players');
      }
      break;
    }

    case EVT.REMATCH_RECEIVED:
      receiveInvite(
        { kind: 'rematch', match_id: d.match_id, from_user_id: d.from_user_id, from_username: d.from_username, from_elo: d.from_elo ?? 0, at: Date.now() },
        `${d.from_username} muốn đấu lại!`,
      );
      break;

    case EVT.REMATCH_CANCELLED: {
      // Lời xin đấu lại không còn: bị từ chối, người xin huỷ, hoặc người kia đã vào trận khác
      const inv = get().invites.find((i) => i.kind === 'rematch' && i.match_id === d.match_id);
      set((s) => ({ invites: s.invites.filter((i) => !(i.kind === 'rematch' && i.match_id === d.match_id)) }));
      const waiting = get().rematchTo;
      if (waiting && get().match?.matchId === d.match_id) {
        set({ rematchTo: null });
        showToast(
          d.reason === 'DECLINED'
            ? `${waiting.username} đã từ chối tái đấu.`
            : d.reason === 'OPPONENT_BUSY'
              ? `${waiting.username} đã vào trận khác.`
              : d.reason === 'OPPONENT_LEFT'
                ? `${waiting.username} đã rời sảnh.`
                : 'Lời mời tái đấu đã bị hủy.',
          'info',
        );
        if (get().screen === 'rematch-wait') leaveMatch('home2');
      } else if (inv && (d.reason === 'CANCELLED' || d.reason === 'OPPONENT_LEFT')) {
        notify(
          'challenge',
          d.reason === 'CANCELLED' ? `${inv.from_username} đã hủy lời mời tái đấu.` : `${inv.from_username} đã rời sảnh, lời mời tái đấu bị hủy.`,
        );
      }
      break;
    }

    case EVT.MATCH_START: {
      const m = newMatch(d);
      set((s) => ({
        match: m,
        outgoing: null,
        rematchTo: null,
        invites: s.invites.filter((i) => i.from_user_id !== m.opponent.user_id),
      }));
      navigate(m.isAi ? 'ai-setup' : 'match-found');
      break;
    }

    case EVT.MATCH_BEGIN: {
      const m = get().match;
      if (!m || m.matchId !== d.match_id) break;
      const myTurn = d.first_turn_user_id === me?.user_id;
      updateMatch({
        started: true,
        myTurn,
        phase: myTurn ? 'turn' : waitPhase(m),
        ...clocksFrom({ ...d, elapsed_ms: 0 }, m, !m.opponentOnline),
      });
      navigate(m.isAi ? 'ai-battle' : 'battle2');
      if (!m.isAi) notify('ready', `${m.opponent.username} đã sẵn sàng, trận đấu bắt đầu!`);
      break;
    }

    case EVT.FIRE_RESULT:
      applyFireResult(d);
      break;

    case EVT.TURN_TIMEOUT: {
      const m = get().match;
      if (!m || m.matchId !== d.match_id) break;
      const myTurn = d.next_turn_user_id === me?.user_id;
      const next: LivePhase = myTurn ? 'turn' : waitPhase(m);
      if (d.timed_out_user_id === me?.user_id) {
        updateMatch({ phase: 'timeout', nextPhase: next, myTurn, turnDeadline: deadlineFrom(d.turn_remaining_ms) });
        schedulePhase(m.matchId, 2000);
      } else {
        updateMatch({ phase: next, myTurn, turnDeadline: deadlineFrom(d.turn_remaining_ms) });
      }
      break;
    }

    case EVT.OPPONENT_DISCONNECTED:
      updateMatch((m) => ({ opponentOnline: false, opponentDeadline: deadlineFrom(d.reconnect_wait_sec * 1000), ...clocksFrom(d, m, true) }));
      notify('connection', `${get().match?.opponent.username ?? 'Đối thủ'} mất kết nối, trận tạm dừng.`);
      break;

    case EVT.OPPONENT_RECONNECTED:
      updateMatch((m) => ({ opponentOnline: true, opponentDeadline: null, ...clocksFrom(d, m, false) }));
      notify('connection', 'Đối thủ đã kết nối lại.');
      break;

    case EVT.MATCH_SYNC:
      applyMatchSync(d);
      break;

    case EVT.MATCH_END:
      applyMatchEnd(d as MatchEndData);
      break;

    default:
      if (msg.ok === false && msg.error) showToast(errorText(msg.error.code, msg.error.message));
  }
}

function applyFireResult(d: any) {
  const m = get().match;
  const me = get().user;
  if (!m || !me || m.matchId !== d.match_id) return;

  const key = cellKey(d.col, d.row);
  const res: 'hit' | 'miss' = d.result === 'MISS' ? 'miss' : 'hit';
  const mine = d.shooter_id === me.user_id;
  const myTurnNext = d.next_turn_user_id === me.user_id;
  const derived: LivePhase = myTurnNext ? 'turn' : waitPhase(m);
  const coord = coordLabel(d.col, d.row);
  playSound(d.result === 'SUNK' ? 'sunk' : res);

  if (mine) {
    const myShots = { ...m.myShots, [key]: res };
    const enemySunkFleet = { ...m.enemySunkFleet };
    if (d.result === 'SUNK' && d.sunk_ship) {
      const ship = wireToShip(d.sunk_ship as WireShip, Object.keys(enemySunkFleet) as ShipId[]);
      enemySunkFleet[ship.id] = ship;
      for (const [c, r] of shipCells(ship)) myShots[cellKey(c, r)] = 'hit';
    }
    const text = d.result === 'SUNK' ? 'Bạn đánh chìm một tàu!' : res === 'hit' ? 'Bạn bắn trúng rồi!' : 'Bạn bắn trượt';
    updateMatch({
      myShots,
      enemySunkFleet,
      moveNo: d.move_no,
      myTurn: myTurnNext,
      turnDeadline: deadlineFrom(d.turn_remaining_ms),
      shots: m.shots + 1,
      hits: m.hits + (res === 'hit' ? 1 : 0),
      lastShot: { col: d.col, row: d.row },
      phase: 'result',
      nextPhase: derived,
      log: pushLog(m.log, { coord, text, turn: d.move_no, tone: res === 'hit' ? 'player-hit' : 'miss' }),
    });
    schedulePhase(m.matchId, 1500);
  } else {
    const enemyShots = { ...m.enemyShots, [key]: res };
    const opp = m.opponent.username;
    const text = d.result === 'SUNK' ? `${opp} đánh chìm tàu bạn!` : res === 'hit' ? `${opp} bắn trúng!` : `${opp} bắn trượt`;
    const waiting = m.phase === 'result' || m.phase === 'timeout';
    updateMatch({
      enemyShots,
      moveNo: d.move_no,
      myTurn: myTurnNext,
      turnDeadline: deadlineFrom(d.turn_remaining_ms),
      ...(waiting ? { nextPhase: derived } : { phase: derived, lastShot: null }),
      log: pushLog(m.log, { coord, text, turn: d.move_no, tone: res === 'hit' ? 'enemy-hit' : 'miss' }),
    });
  }
}

function applyMatchSync(d: any) {
  const me = get().user;
  if (!me) return;
  const prev = get().match;
  const m = prev && prev.matchId === d.match_id ? prev : newMatch(d);

  const toShots = (list: Array<{ row: number; col: number; result: string }> | undefined): Shots =>
    Object.fromEntries((list ?? []).map((s) => [cellKey(s.col, s.row), s.result === 'MISS' ? 'miss' : 'hit']));

  const enemySunkFleet = wireToFleet(d.enemy_sunk_ships);
  const myShots = toShots(d.shots_on_enemy);
  const myTurn = d.next_turn_user_id === me.user_id;
  const playing = d.phase !== 'PLACING';
  const synced: LiveMatch = {
    ...m,
    opponent: d.opponent ? { ...m.opponent, ...d.opponent } : m.opponent,
    myFleet: d.my_ships?.length ? wireToFleet(d.my_ships) : m.myFleet,
    placed: d.placed ?? playing,
    started: playing,
    myShots,
    enemyShots: toShots(d.shots_on_me),
    enemySunkFleet,
    moveNo: d.move_no ?? m.moveNo,
    myTurn,
    phase: myTurn ? 'turn' : waitPhase(m),
    nextPhase: null,
    lastShot: null,
    ...clocksFrom(d, m, d.opponent_online === false),
    opponentOnline: d.opponent_online ?? true,
    opponentDeadline: deadlineFrom(d.opponent_wait_ms),
    restored: true,
    shots: Object.keys(myShots).length,
    hits: Object.values(myShots).filter((v) => v === 'hit').length,
  };
  set({ match: synced });
  if (playing) navigate(synced.isAi ? 'ai-battle' : 'battle2');
  else navigate(synced.isAi ? 'ai-setup' : 'setup2-empty');
}

function applyMatchEnd(d: MatchEndData) {
  const m = get().match;
  const me = get().user;
  if (!m || !me || m.matchId !== d.match_id) return;

  const won = d.winner_id === me.user_id;
  const saved = d.saved !== false;
  // Lưu lỗi thì server không cộng ELO, client cũng không được hiện ELO mới
  const delta = saved ? Number(d.elo_change?.[String(me.user_id)] ?? 0) : 0;
  const result: LiveResult = {
    end: d,
    won,
    saved,
    delta,
    eloBefore: me.elo,
    eloAfter: me.elo + delta,
    durationSec: Math.max(0, Math.round(((m.frozenAt ?? Date.now()) - m.startedAt) / 1000)),
    enemySunk: Object.keys(m.enemySunkFleet).length,
    mySunk: countSunk(m.myFleet, m.enemyShots),
    shots: m.shots,
    hits: m.hits,
  };
  set({ match: { ...m, result, phase: 'enemy', turnDeadline: null }, user: { ...me, elo: me.elo + delta }, history: null, leaderboard: null });

  // Chờ người chơi nhìn thấy phát bắn cuối rồi mới sang màn kết quả
  window.setTimeout(() => {
    if (get().match?.matchId !== m.matchId) return;
    playSound(won ? 'win' : 'lose');
    if (m.isAi) navigate(won ? 'ai-result' : 'defeat2');
    else if (!won && d.reason === 'SURRENDER') navigate('surrender-result');
    else navigate(won ? 'victory-saved' : 'defeat2');
  }, d.reason === 'ALL_SHIPS_SUNK' ? 1200 : 300);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** session_id giữ trong sessionStorage: còn khi tải lại trang, mất khi tắt app */
const SID_KEY = 'battleship.sid';

/** Tải lại trang làm mất user nhưng server vẫn giữ phiên -> xin lại phiên, khỏi đăng nhập lại */
function resumeAfterReload(net: NetStatus) {
  const session_id = sessionStorage.getItem(SID_KEY);
  if (net.state === 'connected' && session_id && !get().user) bridge?.send({ type: MSG.AUTH_RESUME, data: { session_id } });
}

function resetSession() {
  sessionStorage.removeItem(SID_KEY);
  set({
    user: null,
    profile: null,
    lobby: [],
    invites: [],
    outgoing: null,
    rematchTo: null,
    match: null,
    history: null,
    leaderboard: null,
    replay: null,
  });
}

/** Gắn store vào cầu nối. Gọi một lần trong App.tsx */
export function connectSession(): () => void {
  if (!bridge) return () => {};
  const onStatus = (net: NetStatus) => {
    set({ net });
    // Mình rớt mạng: dừng đồng hồ, MATCH_SYNC sẽ đặt lại khi vào lại trận
    if (net.state !== 'connected') updateMatch((m) => ({ frozenAt: m.frozenAt ?? Date.now(), downAt: m.downAt ?? Date.now() }));
    resumeAfterReload(net);
  };
  bridge.getStatus().then(onStatus);
  const offStatus = bridge.onStatus(onStatus);
  const offMessage = bridge.onMessage(handleServerMessage);
  // Vừa tắt "Lời thách đấu đến": từ chối luôn các lời mời đang chờ
  const offPrefs = usePrefs.subscribe((p) => {
    if (p.challenge) return;
    get().invites.forEach((inv) => void sendInviteAnswer(inv, false));
    set({ invites: [] });
  });
  return () => {
    offPrefs();
    offStatus();
    offMessage();
  };
}

export async function login(username: string, password: string) {
  const res = await request<LoginData>(MSG.AUTH_LOGIN, { username, password });
  if (res.ok) {
    sessionStorage.setItem(SID_KEY, res.data.session_id);
    set({ user: { user_id: res.data.user_id, username: res.data.username, elo: res.data.elo } });
    if (res.data.state === 'IN_GAME' || res.data.state === 'PLACING_SHIPS') {
      // Phiên cũ đang dở trận: server gửi tiếp MATCH_SYNC,
      // applyMatchSync sẽ chuyển sang màn trận đấu.
      showToast('Đang quay lại trận đấu dang dở...', 'info');
    } else {
      navigate('home2');
      refreshLobby();
    }
  }
  return res;
}

export async function register(username: string, password: string, confirm: string) {
  const res = await request<{ user_id: number }>(MSG.AUTH_REGISTER, { username, password, confirm_password: confirm });
  if (res.ok) await login(username, password);
  return res;
}

export async function logout() {
  if (get().user) await request(MSG.AUTH_LOGOUT);
  resetSession();
  navigate('login');
}

export async function refreshLobby() {
  const res = await request<{ players: LobbyPlayer[] }>(MSG.LOBBY_LIST);
  if (res.ok) set({ lobby: res.data.players ?? [] });
}

export async function fetchProfile() {
  const res = await request<ProfileData>(MSG.ACCOUNT_GET_PROFILE);
  if (res.ok) set({ profile: res.data });
}

export async function challenge(player: LobbyPlayer) {
  const res = await request<{ challenge_id: number }>(MSG.CHALLENGE_SEND, { to_user_id: player.user_id });
  if (!res.ok) {
    showToast(errorText(res.error.code, res.error.message));
    return;
  }
  set({ outgoing: { challenge_id: res.data.challenge_id, to: player, at: Date.now() } });
  navigate('challenge-sent');
}

/** Vào hàng chờ; server ghép được hai người thì gửi MATCH_START */
export async function findMatch() {
  const res = await request(MSG.MATCH_FIND);
  if (res.ok) return;
  showToast(errorText(res.error.code, res.error.message));
  if (get().screen === 'matchmaking') navigate('home2');
}

/** Rời hàng chờ; đã được ghép trận thì server bỏ qua */
export const cancelFind = () => void request(MSG.MATCH_FIND_CANCEL);

export async function cancelChallenge(to: Screen = 'players') {
  const out = get().outgoing;
  if (out) await request(MSG.CHALLENGE_CANCEL, { challenge_id: out.challenge_id });
  set({ outgoing: null });
  navigate(to);
}

function sendInviteAnswer(inv: LiveInvite, accept: boolean) {
  const type =
    inv.kind === 'rematch' ? (accept ? MSG.REMATCH_ACCEPT : MSG.REMATCH_DECLINE) : accept ? MSG.CHALLENGE_ACCEPT : MSG.CHALLENGE_DECLINE;
  const body = inv.kind === 'rematch' ? { match_id: inv.match_id } : { challenge_id: inv.challenge_id };
  return request(type, body);
}

/** Đã tắt "Lời thách đấu đến" trong Cài đặt thì tự động từ chối */
function receiveInvite(inv: LiveInvite, text: string) {
  if (!usePrefs.getState().challenge) {
    void sendInviteAnswer(inv, false);
    return;
  }
  set((s) => ({ invites: [...s.invites, inv] }));
  showToast(text, 'info');
}

export async function answerInvite(inv: LiveInvite, accept: boolean) {
  const res = await sendInviteAnswer(inv, accept);
  set((s) => ({ invites: s.invites.filter((i) => i !== inv) }));
  if (!res.ok) showToast(errorText(res.error.code, res.error.message));
  // Chấp nhận thành công -> server gửi MATCH_START, handleServerMessage tự chuyển màn
}

export async function createAiMatch(level: 'EASY' | 'MEDIUM' | 'HARD') {
  const res = await request(MSG.AI_MATCH_CREATE, { difficulty: level });
  if (!res.ok) showToast(errorText(res.error.code, res.error.message));
}

/** Gửi bố trí tàu. Trả về true nếu server chấp nhận. */
export async function placeShips(fleet: Fleet): Promise<boolean> {
  const m = get().match;
  if (!m) return false;
  const res = await request(MSG.MATCH_PLACE_SHIPS, { match_id: m.matchId, ships: fleetToWire(fleet) });
  if (!res.ok) {
    showToast(errorText(res.error.code, res.error.message));
    return false;
  }
  updateMatch({ myFleet: fleet, placed: true });
  return true;
}

/** Bắn vào (col, row). Trả về mã lỗi nếu server từ chối, null nếu ổn. */
export async function fire(col: number, row: number): Promise<string | null> {
  const m = get().match;
  if (!m || m.phase !== 'turn') return 'NOT_YOUR_TURN';
  updateMatch({ phase: 'processing', lastShot: { col, row } });
  const res = await request(MSG.GAME_FIRE, { match_id: m.matchId, move_no: m.moveNo + 1, row, col });
  if (!res.ok) {
    if (get().match?.phase === 'processing') updateMatch({ phase: 'turn', lastShot: null });
    showToast(errorText(res.error.code, res.error.message));
    return res.error.code;
  }
  return null;
}

export async function surrender() {
  const m = get().match;
  if (!m) return;
  const res = await request(MSG.MATCH_SURRENDER, { match_id: m.matchId });
  if (!res.ok) showToast(errorText(res.error.code, res.error.message));
}

/** Đấu lại: người - người gửi REMATCH_SEND, với máy thì tạo trận AI mới cùng độ khó */
export async function rematch() {
  const m = get().match;
  if (!m) return;
  if (m.isAi) {
    await createAiMatch((m.aiLevel as 'EASY' | 'MEDIUM' | 'HARD') ?? 'MEDIUM');
    return;
  }
  const res = await request(MSG.REMATCH_SEND, { match_id: m.matchId });
  if (!res.ok) {
    showToast(errorText(res.error.code, res.error.message));
    return;
  }
  set({ rematchTo: m.opponent });
  navigate('rematch-wait');
}

/** Hủy lời xin tái đấu đang chờ (báo server để đối thủ không còn thấy lời mời) rồi rời màn chờ */
export async function cancelRematch(to: Screen = 'home2') {
  const m = get().match;
  if (m && get().rematchTo) {
    const res = await request(MSG.REMATCH_CANCEL, { match_id: m.matchId });
    if (!res.ok) showToast(errorText(res.error.code, res.error.message));
  }
  leaveMatch(to);
}

export function leaveMatch(to: Screen = 'home2') {
  set({ match: null, rematchTo: null });
  navigate(to);
  refreshLobby();
}

export async function fetchHistory() {
  const res = await request<{ matches: HistoryRow[] }>(MSG.HISTORY_LIST);
  if (res.ok) set({ history: res.data.matches ?? [] });
  else showToast(errorText(res.error.code, res.error.message));
}

export async function fetchLeaderboard() {
  const res = await request<{ players: LeaderboardRow[]; me?: LeaderboardRow }>(MSG.LEADERBOARD_GET, { limit: 100 });
  if (res.ok) set({ leaderboard: { players: res.data.players ?? [], me: res.data.me ?? null } });
  else showToast(errorText(res.error.code, res.error.message));
}

/** Tải một trận đã lưu và mở màn xem lại */
export async function openReplay(matchId: number) {
  const me = get().user;
  const res = await request<ReplayData>(MSG.HISTORY_GET, { match_id: matchId });
  if (!res.ok || !me) {
    if (!res.ok) showToast(errorText(res.error.code, res.error.message));
    return;
  }
  set({ replay: buildReplay(res.data, me.user_id) });
  navigate('replay2-start');
}

function buildReplay(r: ReplayData, myId: number): LiveReplay {
  const iAmA = r.player_a_id === myId;
  const myFleet = wireToFleet(iAmA ? r.ships_a : r.ships_b);
  const enemyFleet = wireToFleet(iAmA ? r.ships_b : r.ships_a);
  const shots = r.moves
    .slice()
    .sort((a, b) => a.move_no - b.move_no)
    .map((mv) => ({
      by: (mv.shooter_id === myId ? 'me' : 'enemy') as 'me' | 'enemy',
      cell: coordLabel(mv.col, mv.row),
      result: (mv.result === 'MISS' ? 'miss' : 'hit') as 'hit' | 'miss',
    }));
  const n = Math.max(1, shots.length);
  const duration = Math.max(0, r.ended_at - r.started_at);
  const meName = iAmA ? r.player_a_name : r.player_b_name;
  const enemyName = iAmA ? r.player_b_name : r.player_a_name;
  const myDelta = iAmA ? r.elo_change_a : r.elo_change_b;
  const enemyDelta = iAmA ? r.elo_change_b : r.elo_change_a;
  const enemySunkCount = countSunk(enemyFleet, Object.fromEntries(shots.filter((s) => s.by === 'me').map((s) => [cellFromLabel(s.cell), s.result])));
  const mySunkCount = countSunk(myFleet, Object.fromEntries(shots.filter((s) => s.by === 'enemy').map((s) => [cellFromLabel(s.cell), s.result])));
  const winnerName = r.winner_id === myId ? meName : enemyName;
  const sign = (x: number) => (x > 0 ? `+${x}` : x < 0 ? `−${Math.abs(x)}` : '0');

  return {
    matchId: r.match_id,
    code: matchCode(r.match_id, r.is_ai),
    script: { myFleet, enemyFleet, shots, milestones: [[0, 0], [n, shots.length]], clock: [[0, 0], [n, duration]], totalTurns: n },
    meName,
    enemyName,
    winnerText: `${winnerName} thắng ${r.winner_id === myId ? enemySunkCount : mySunkCount} : ${r.winner_id === myId ? mySunkCount : enemySunkCount}`,
    eloLines: r.is_ai ? [`${meName}  Không tính ELO`, `${enemyName}`] : [`${meName}  ${sign(myDelta)} ELO`, `${enemyName}  ${sign(enemyDelta)} ELO`],
    startText: `Bắt đầu ${fullDateTime(r.started_at)}`,
    endText: `Kết thúc ${fullDateTime(r.ended_at)}`,
    durationSec: duration,
  };
}

const cellFromLabel = (label: string) => {
  const col = 'ABCDEFGHIJ'.indexOf(label[0]);
  return cellKey(col, Number(label.slice(1)) - 1);
};

/** Số tàu còn nổi của đối thủ (trong trận thật) */
export const enemyAfloat = (m: LiveMatch) => SHIPS.length - Object.keys(m.enemySunkFleet).length;
