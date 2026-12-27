/**
 * Server giả lập viết bằng Node, dùng cùng giao thức với server C (docs/protocol.md).
 * Dùng để chạy thử giao diện khi không bật server C.
 *
 * Chạy:  npm run mock            (TCP 5500 cho Electron, WebSocket 5501 cho trình duyệt)
 *
 * Biến môi trường:
 *   MOCK_PORT=5500  MOCK_WS_PORT=5501  TURN_SEC=30  RECONNECT_SEC=60  AI_DELAY_MS=900
 *   MOCK_BOT=kraken   tên bot tự nhận lời thách đấu và tự chơi ("" để tắt)
 *
 * Tài khoản có sẵn (mật khẩu 123456): kraken (bot), haidang, meobien.
 * Dữ liệu chỉ nằm trong bộ nhớ, tắt server là mất.
 */
'use strict';

const net = require('node:net');
const crypto = require('node:crypto');
const { WebSocketServer } = require('ws');

const TCP_PORT = Number(process.env.MOCK_PORT || 5500);
const WS_PORT = Number(process.env.MOCK_WS_PORT || 5501);
const TURN_SEC = Number(process.env.TURN_SEC || 30);
const RECONNECT_SEC = Number(process.env.RECONNECT_SEC || 60);
const AI_DELAY_MS = Number(process.env.AI_DELAY_MS || 900);
const BOT_NAME = process.env.MOCK_BOT ?? 'kraken';
const MAX_TURN_TIMEOUTS = 3;
const ELO_K = 32;
const FLEET = [5, 4, 3, 3, 2];
const SIZE = 10;
const MAX_PAYLOAD = 64 * 1024;
const AI_NAMES = { EASY: 'Tân binh', MEDIUM: 'Hoa tiêu', HARD: 'Đô đốc' };

const log = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);
const nowSec = () => Math.floor(Date.now() / 1000);

let nextUserId = 1;
let nextChallengeId = 1;
let nextMatchId = 1;

const users = new Map(); // username (chữ thường) -> user
const usersById = new Map();
const sessions = new Map(); // session_id -> session
const sessionByUser = new Map(); // user_id -> session
const challenges = new Map(); // challenge_id -> { id, from, to }
const matches = new Map(); // match_id -> match đang diễn ra
const finished = []; // các trận đã lưu (giống bảng Matches + Moves)
const rematchOffers = new Map(); // match_id -> { from, to }

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 10000, 32, 'sha256').toString('hex');
}

function createUser(username, password, elo = 1000) {
  const salt = crypto.randomBytes(16).toString('hex');
  const user = { id: nextUserId++, username, salt, hash: hashPassword(password, salt), elo, wins: 0, losses: 0 };
  users.set(username.toLowerCase(), user);
  usersById.set(user.id, user);
  return user;
}

// Tài khoản mẫu
createUser('kraken', '123456', 1315);
createUser('haidang', '123456', 1180);
createUser('meobien', '123456', 1090);

let nextConnId = 1;

class Conn {
  constructor(kind, sendRaw, closeRaw) {
    this.id = nextConnId++;
    this.kind = kind;
    this.sendRaw = sendRaw;
    this.closeRaw = closeRaw;
    this.session = null;
    this.closed = false;
  }
  send(obj) {
    if (!this.closed) this.sendRaw(obj);
  }
  close() {
    if (!this.closed) this.closeRaw();
  }
}

const reply = (c, type, reqId, data = {}) => c.send({ type, req_id: reqId, ok: true, data });
const fail = (c, type, reqId, code, message = code) => c.send({ type, req_id: reqId, ok: false, error: { code, message } });
const event = (c, type, data = {}) => c && c.send({ type, data });

/** Gửi sự kiện tới người chơi (nếu đang có kết nối) */
function toUser(userId, type, data) {
  const s = sessionByUser.get(userId);
  if (s && s.conn) event(s.conn, type, data);
}

function lobbyPlayers() {
  return [...sessions.values()]
    .filter((s) => s.conn || s.state === 'DISCONNECTED_IN_GAME')
    .map((s) => ({ user_id: s.user.id, username: s.user.username, elo: s.user.elo, state: s.state }));
}

function broadcastLobby() {
  const players = lobbyPlayers();
  for (const s of sessions.values()) if (s.conn) event(s.conn, 'LOBBY_UPDATE', { players });
}

function setState(s, state) {
  s.state = state;
}

function destroySession(s) {
  clearTimeout(s.graceTimer);
  clearTimeout(s.disconnectTimer);
  sessions.delete(s.sid);
  sessionByUser.delete(s.user.id);
  cancelChallengesOf(s.user.id, 'LEFT');
}

/** Huỷ mọi lời mời liên quan tới userId, báo cho phía còn lại */
function cancelChallengesOf(userId, reason, except = null) {
  for (const ch of [...challenges.values()]) {
    if (ch.id === except) continue;
    if (ch.from !== userId && ch.to !== userId) continue;
    challenges.delete(ch.id);
    const other = ch.from === userId ? ch.to : ch.from;
    toUser(other, 'CHALLENGE_CANCELLED', { challenge_id: ch.id, reason });
    toUser(userId, 'CHALLENGE_CANCELLED', { challenge_id: ch.id, reason });
    const sender = sessionByUser.get(ch.from);
    if (sender && sender.state === 'CHALLENGING' && ![...challenges.values()].some((x) => x.from === ch.from)) setState(sender, 'ONLINE');
  }
}

function onConnClosed(c) {
  c.closed = true;
  leaveSession(c);
}

/** Tách kết nối khỏi phiên (mất mạng hoặc đăng xuất) */
function leaveSession(c) {
  const s = c.session;
  if (!s || s.conn !== c) return;
  s.conn = null;
  c.session = null;
  log(`[conn ${c.id}] ${s.user.username} mat ket noi`);
  const m = s.matchId ? matches.get(s.matchId) : null;
  if (m && m.phase !== 'ENDED') {
    // Đang trong trận: giữ trận, tạm dừng đồng hồ, báo đối thủ, hết hạn thì xử thua
    setState(s, 'DISCONNECTED_IN_GAME');
    pauseMatch(m);
    const other = otherUserId(m, s.user.id);
    if (other) toUser(other, 'OPPONENT_DISCONNECTED', { match_id: m.id, reconnect_wait_sec: RECONNECT_SEC, turn_remaining_ms: remainingMs(m), elapsed_ms: elapsedMs(m) });
    s.reconnectUntil = Date.now() + RECONNECT_SEC * 1000;
    s.disconnectTimer = setTimeout(() => {
      const idx = m.players.indexOf(s.user.id);
      endMatch(m, 1 - idx, 'RECONNECT_TIMEOUT');
      destroySession(s);
      broadcastLobby();
    }, RECONNECT_SEC * 1000);
  } else {
    // Ở sảnh: huỷ lời mời và lời xin đấu lại ngay, giữ phiên một lúc để client kết nối lại được
    cancelChallengesOf(s.user.id, 'LEFT');
    clearRematchOffers(s.user.id, 'OPPONENT_LEFT');
    setState(s, 'ONLINE');
    s.graceTimer = setTimeout(() => destroySession(s), RECONNECT_SEC * 1000);
  }
  broadcastLobby();
}

/** Gắn kết nối mới vào phiên (đăng nhập lại / AUTH_RESUME) */
function attach(s, c) {
  if (s.conn && s.conn !== c) {
    s.conn.session = null;
    s.conn.close();
  }
  clearTimeout(s.graceTimer);
  clearTimeout(s.disconnectTimer);
  s.conn = c;
  c.session = s;
}

/** Sau khi kết nối lại giữa trận: chạy lại đồng hồ, báo đối thủ, gửi MATCH_SYNC */
function resumeInMatch(s) {
  const m = s.matchId ? matches.get(s.matchId) : null;
  if (!m || m.phase === 'ENDED') return;
  setState(s, m.phase === 'PLAYING' ? 'IN_GAME' : 'PLACING_SHIPS');
  const other = otherUserId(m, s.user.id);
  if (!m.players.some((uid) => uid && sessionByUser.get(uid)?.state === 'DISCONNECTED_IN_GAME')) resumeMatch(m);
  if (other) toUser(other, 'OPPONENT_RECONNECTED', { match_id: m.id, turn_remaining_ms: remainingMs(m), elapsed_ms: elapsedMs(m) });
  event(s.conn, 'MATCH_SYNC', matchSync(m, s.user.id));
}

const key = (r, c) => `${r},${c}`;

function shipCells(ship) {
  return Array.from({ length: ship.length }, (_, i) => (ship.dir === 'H' ? [ship.row, ship.col + i] : [ship.row + i, ship.col]));
}

/** Kiểm tra đội tàu client gửi lên. Trả mã lỗi hoặc null nếu hợp lệ. */
function validateFleet(ships) {
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return 'WRONG_FLEET';
  const lengths = ships.map((s) => s && s.length).sort((a, b) => b - a);
  if (lengths.some((l, i) => l !== FLEET[i])) return 'WRONG_FLEET';
  const used = new Set();
  for (const s of ships) {
    if (s.dir !== 'H' && s.dir !== 'V') return 'WRONG_FLEET';
    for (const [r, c] of shipCells(s)) {
      if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= SIZE || c >= SIZE) return 'SHIP_OUT_OF_BOARD';
      if (used.has(key(r, c))) return 'SHIP_OVERLAP';
      used.add(key(r, c));
    }
  }
  return null;
}

function makeBoard(ships) {
  const list = ships.map((s) => ({ length: s.length, row: s.row, col: s.col, dir: s.dir, hits: 0 }));
  const owner = new Map();
  list.forEach((s, i) => shipCells(s).forEach(([r, c]) => owner.set(key(r, c), i)));
  return { ships: list, owner, shots: new Map(), left: list.length };
}

function randomFleet() {
  for (;;) {
    const ships = [];
    const used = new Set();
    let ok = true;
    for (const length of FLEET) {
      let placed = false;
      for (let t = 0; t < 200 && !placed; t++) {
        const s = { length, dir: Math.random() < 0.5 ? 'H' : 'V', row: rand(SIZE), col: rand(SIZE) };
        const cells = shipCells(s);
        if (cells.every(([r, c]) => r < SIZE && c < SIZE && !used.has(key(r, c)))) {
          cells.forEach(([r, c]) => used.add(key(r, c)));
          ships.push(s);
          placed = true;
        }
      }
      if (!placed) ok = false;
    }
    if (ok) return ships;
  }
}

const rand = (n) => Math.floor(Math.random() * n);
const publicShip = (s) => ({ length: s.length, row: s.row, col: s.col, dir: s.dir });

/** Bắn vào bàn b. Trả { result, sunkShip } */
function applyShot(b, r, c) {
  const k = key(r, c);
  const idx = b.owner.get(k);
  if (idx === undefined) {
    b.shots.set(k, 'MISS');
    return { result: 'MISS' };
  }
  const ship = b.ships[idx];
  ship.hits++;
  if (ship.hits === ship.length) {
    b.left--;
    shipCells(ship).forEach(([sr, sc]) => b.shots.set(key(sr, sc), 'SUNK'));
    return { result: 'SUNK', sunkShip: publicShip(ship) };
  }
  b.shots.set(k, 'HIT');
  return { result: 'HIT' };
}

/** known: Map "r,c" -> MISS | HIT | SUNK (những gì AI đã biết về bàn đối thủ) */
function aiChoose(level, known, remainingLengths) {
  const free = (r, c) => r >= 0 && c >= 0 && r < SIZE && c < SIZE && !known.has(key(r, c));
  const all = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (free(r, c)) all.push([r, c]);
  if (level === 'EASY') return all[rand(all.length)];

  if (level === 'HARD') {
    // Bản đồ xác suất: đếm số cách đặt các tàu còn lại phủ lên mỗi ô
    const score = new Map();
    const hits = [...known].filter(([, v]) => v === 'HIT').map(([k]) => k);
    for (const len of remainingLengths) {
      for (let r = 0; r < SIZE; r++)
        for (let c = 0; c < SIZE; c++)
          for (const dir of ['H', 'V']) {
            const cells = shipCells({ length: len, row: r, col: c, dir });
            if (cells.some(([x, y]) => x >= SIZE || y >= SIZE || ['MISS', 'SUNK'].includes(known.get(key(x, y))))) continue;
            const covers = cells.filter(([x, y]) => hits.includes(key(x, y))).length;
            const w = 1 + covers * 20;
            for (const [x, y] of cells) if (free(x, y)) score.set(key(x, y), (score.get(key(x, y)) ?? 0) + w);
          }
    }
    let best = null;
    let bestScore = -1;
    for (const [k, v] of score) if (v > bestScore) [best, bestScore] = [k, v];
    if (best) return best.split(',').map(Number);
    return all[rand(all.length)];
  }

  // Mức MEDIUM: sau khi bắn trúng thì thử 4 ô kề
  const targets = [];
  for (const [k, v] of known) {
    if (v !== 'HIT') continue;
    const [r, c] = k.split(',').map(Number);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (free(r + dr, c + dc)) targets.push([r + dr, c + dc]);
  }
  if (targets.length) return targets[rand(targets.length)];
  const parity = all.filter(([r, c]) => (r + c) % 2 === 0);
  return (parity.length ? parity : all)[rand((parity.length ? parity : all).length)];
}

const otherUserId = (m, uid) => m.players.find((p) => p !== uid) ?? null;
const remainingMs = (m) => (m.paused ? m.pausedRemaining : m.turnDeadline ? Math.max(0, m.turnDeadline - Date.now()) : 0);
const turnUserId = (m) => m.players[m.turn];

function opponentInfo(m, uid) {
  if (m.isAi) return { user_id: null, username: `${AI_NAMES[m.aiLevel] ?? 'Máy'} · AI`, elo: 0 };
  const u = usersById.get(otherUserId(m, uid));
  return { user_id: u.id, username: u.username, elo: u.elo };
}

/** Ai đó vào trận mới: xoá lời xin đấu lại liên quan và báo người còn lại (giống server C) */
function clearRematchOffers(uid, reason = 'OPPONENT_BUSY') {
  for (const [id, o] of rematchOffers) {
    if (o.from !== uid && o.to !== uid) continue;
    rematchOffers.delete(id);
    toUser(o.from === uid ? o.to : o.from, 'REMATCH_CANCELLED', { match_id: id, reason });
  }
}

function createMatch(uidA, uidB, isAi = false, aiLevel = null) {
  clearRematchOffers(uidA);
  if (uidB) clearRematchOffers(uidB);
  const m = {
    id: nextMatchId++,
    isAi,
    aiLevel,
    players: [uidA, uidB],
    boards: [null, null], // boards[i] = bàn của người i
    turn: 0,
    moveNo: 0,
    moves: [],
    phase: 'PLACING',
    turnDeadline: null,
    turnTimer: null,
    paused: false,
    pausedRemaining: 0,
    timeouts: [0, 0],
    startedAt: nowSec(),
  };
  matches.set(m.id, m);
  if (isAi) m.boards[1] = makeBoard(randomFleet());

  for (const uid of m.players) {
    if (!uid) continue;
    const s = sessionByUser.get(uid);
    s.matchId = m.id;
    setState(s, 'PLACING_SHIPS');
    cancelChallengesOf(uid, 'BUSY');
    event(s.conn, 'MATCH_START', { match_id: m.id, opponent: opponentInfo(m, uid), is_ai: isAi, ai_level: aiLevel });
  }
  log(`[match ${m.id}] tao tran ${usersById.get(uidA).username} vs ${isAi ? `AI ${aiLevel}` : usersById.get(uidB).username}`);
  broadcastLobby();
  return m;
}

function beginMatch(m) {
  m.phase = 'PLAYING';
  m.beginAt = Date.now();
  m.turn = rand(2);
  for (const uid of m.players) if (uid) setState(sessionByUser.get(uid), 'IN_GAME');
  startTurn(m);
  for (const uid of m.players)
    if (uid) toUser(uid, 'MATCH_BEGIN', { match_id: m.id, first_turn_user_id: turnUserId(m), turn_remaining_ms: remainingMs(m) });
  broadcastLobby();
}

function startTurn(m) {
  clearTimeout(m.turnTimer);
  if (m.phase !== 'PLAYING') return;
  if (m.isAi && m.turn === 1) {
    m.turnDeadline = null;
    m.turnTimer = setTimeout(() => aiMove(m), AI_DELAY_MS);
    return;
  }
  m.turnDeadline = Date.now() + TURN_SEC * 1000;
  m.turnTimer = setTimeout(() => onTurnTimeout(m), TURN_SEC * 1000);
}

/** Thời gian đã đấu, không tính lúc xếp tàu và lúc tạm dừng */
const elapsedMs = (m) => (m.phase === 'PLAYING' ? (m.paused ? m.pausedAt : Date.now()) - m.beginAt : 0);

function pauseMatch(m) {
  if (m.paused || m.phase !== 'PLAYING') return;
  m.pausedRemaining = remainingMs(m) || TURN_SEC * 1000;
  m.paused = true;
  m.pausedAt = Date.now();
  clearTimeout(m.turnTimer);
}

function resumeMatch(m) {
  if (!m.paused) return;
  m.paused = false;
  m.beginAt += Date.now() - m.pausedAt;
  if (m.isAi && m.turn === 1) {
    m.turnTimer = setTimeout(() => aiMove(m), AI_DELAY_MS);
    return;
  }
  m.turnDeadline = Date.now() + m.pausedRemaining;
  m.turnTimer = setTimeout(() => onTurnTimeout(m), m.pausedRemaining);
}

function onTurnTimeout(m) {
  if (m.phase !== 'PLAYING' || m.paused) return;
  const idx = m.turn;
  m.timeouts[idx]++;
  if (m.timeouts[idx] >= MAX_TURN_TIMEOUTS) {
    endMatch(m, 1 - idx, 'TURN_TIMEOUT_LIMIT');
    return;
  }
  m.turn = 1 - m.turn;
  startTurn(m);
  for (const uid of m.players)
    if (uid)
      toUser(uid, 'TURN_TIMEOUT', {
        match_id: m.id,
        timed_out_user_id: m.players[idx],
        next_turn_user_id: turnUserId(m),
        turn_remaining_ms: remainingMs(m),
      });
}

/** Một phát bắn hợp lệ của người idx; cập nhật, báo cả hai, chuyển lượt hoặc kết thúc */
function doFire(m, idx, row, col) {
  const target = m.boards[1 - idx];
  const { result, sunkShip } = applyShot(target, row, col);
  m.moveNo++;
  m.moves.push({ move_no: m.moveNo, shooter_id: m.players[idx], row, col, result });
  m.timeouts[idx] = 0;

  const over = target.left === 0;
  if (!over) {
    m.turn = 1 - idx; // mỗi phát bắn đều đổi lượt
    startTurn(m);
  } else {
    clearTimeout(m.turnTimer);
  }
  const payload = {
    match_id: m.id,
    move_no: m.moveNo,
    shooter_id: m.players[idx],
    row,
    col,
    result,
    ...(sunkShip ? { sunk_ship: sunkShip } : {}),
    next_turn_user_id: over ? null : turnUserId(m),
    turn_remaining_ms: over ? 0 : remainingMs(m),
  };
  for (const uid of m.players) if (uid) toUser(uid, 'FIRE_RESULT', payload);
  if (over) endMatch(m, idx, 'ALL_SHIPS_SUNK');
}

function aiMove(m) {
  if (m.phase !== 'PLAYING' || m.paused || m.turn !== 1) return;
  const known = m.boards[0].shots;
  const remaining = m.boards[0].ships.filter((s) => s.hits < s.length).map((s) => s.length);
  const [row, col] = aiChoose(m.aiLevel, known, remaining);
  doFire(m, 1, row, col);
}

function endMatch(m, winnerIdx, reason) {
  if (m.phase === 'ENDED') return;
  m.phase = 'ENDED';
  clearTimeout(m.turnTimer);
  const winnerId = m.players[winnerIdx];
  const loserId = m.players[1 - winnerIdx];
  const eloChange = {};

  if (!m.isAi) {
    const w = usersById.get(winnerId);
    const l = usersById.get(loserId);
    const expected = 1 / (1 + Math.pow(10, (l.elo - w.elo) / 400));
    const gain = Math.round(ELO_K * (1 - expected));
    const loss = Math.min(gain, l.elo); // ELO không âm
    w.elo += gain;
    l.elo -= loss;
    w.wins++;
    l.losses++;
    eloChange[w.id] = gain;
    eloChange[l.id] = -loss;
  } else if (winnerId) {
    eloChange[winnerId] = 0;
  } else if (loserId) {
    eloChange[loserId] = 0;
  }

  const uA = usersById.get(m.players[0]);
  const uB = m.players[1] ? usersById.get(m.players[1]) : null;
  finished.push({
    match_id: m.id,
    is_ai: m.isAi,
    ai_level: m.aiLevel,
    player_a_id: m.players[0],
    player_b_id: m.players[1],
    player_a_name: uA.username,
    player_b_name: uB ? uB.username : `${AI_NAMES[m.aiLevel]} · AI`,
    ships_a: (m.boards[0]?.ships ?? []).map(publicShip),
    ships_b: (m.boards[1]?.ships ?? []).map(publicShip),
    moves: m.moves,
    winner_id: winnerId,
    reason,
    started_at: m.startedAt,
    ended_at: nowSec(),
    elo_change_a: eloChange[m.players[0]] ?? 0,
    elo_change_b: m.players[1] ? (eloChange[m.players[1]] ?? 0) : 0,
  });

  const end = { match_id: m.id, winner_id: winnerId, loser_id: loserId, reason, elo_change: eloChange, saved: true };
  for (const uid of m.players) {
    if (!uid) continue;
    toUser(uid, 'MATCH_END', end);
    const s = sessionByUser.get(uid);
    if (s) {
      s.matchId = null;
      s.lastMatchId = m.id;
      // Người đang mất kết nối: trận đã hết, xoá phiên để không kẹt ở sảnh (giống server C)
      if (!s.conn) destroySession(s);
      else setState(s, 'ONLINE');
    }
  }
  matches.delete(m.id);
  log(`[match ${m.id}] ket thuc: ${reason}, thang: ${winnerId ?? 'AI'}`);
  broadcastLobby();
}

function matchSync(m, uid) {
  const idx = m.players.indexOf(uid);
  const mine = m.boards[idx];
  const theirs = m.boards[1 - idx];
  const shotsList = (b) => (b ? [...b.shots].map(([k, v]) => ({ row: +k.split(',')[0], col: +k.split(',')[1], result: v })) : []);
  const other = otherUserId(m, uid);
  return {
    match_id: m.id,
    is_ai: m.isAi,
    ai_level: m.aiLevel,
    opponent: opponentInfo(m, uid),
    phase: m.phase === 'PLAYING' ? 'PLAYING' : 'PLACING',
    placed: !!mine,
    my_ships: mine ? mine.ships.map(publicShip) : [],
    shots_on_me: shotsList(mine),
    shots_on_enemy: shotsList(theirs),
    // Chỉ gửi tàu đã chìm của đối thủ, không gửi tàu chưa chìm
    enemy_sunk_ships: theirs ? theirs.ships.filter((s) => s.hits === s.length).map(publicShip) : [],
    move_no: m.moveNo,
    next_turn_user_id: m.phase === 'PLAYING' ? turnUserId(m) : null,
    turn_remaining_ms: remainingMs(m),
    opponent_online: m.isAi || !!(other && sessionByUser.get(other)?.conn),
    opponent_wait_ms: other && !sessionByUser.get(other)?.conn ? Math.max(0, sessionByUser.get(other).reconnectUntil - Date.now()) : 0,
    elapsed_ms: elapsedMs(m),
  };
}

const ROUTES = {
  PING: { auth: false, fn: (c, req) => c.send({ type: 'PONG', req_id: req.req_id, ok: true, data: { server_time: nowSec() } }) },
  ECHO: { auth: false, fn: (c, req) => reply(c, 'ECHO', req.req_id, req.data) },

  AUTH_REGISTER: {
    auth: false,
    fn(c, { req_id, data }) {
      const { username = '', password = '', confirm_password = '' } = data;
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username) || password.length < 6 || password !== confirm_password)
        return fail(c, 'AUTH_REGISTER', req_id, 'INVALID_ACCOUNT_DATA', 'Tên 3-20 kí tự, mật khẩu ≥ 6 kí tự và phải trùng khớp');
      if (users.has(username.toLowerCase())) return fail(c, 'AUTH_REGISTER', req_id, 'USERNAME_EXISTS');
      const u = createUser(username, password);
      log(`[conn ${c.id}] dang ki ${username}`);
      reply(c, 'AUTH_REGISTER', req_id, { user_id: u.id });
    },
  },

  AUTH_LOGIN: {
    auth: false,
    fn(c, { req_id, data }) {
      const u = users.get(String(data.username ?? '').toLowerCase());
      if (!u || hashPassword(String(data.password ?? ''), u.salt) !== u.hash) return fail(c, 'AUTH_LOGIN', req_id, 'INVALID_CREDENTIALS');
      let s = sessionByUser.get(u.id);
      if (c.session && c.session !== s) leaveSession(c);
      if (!s) {
        s = { sid: '', user: u, conn: null, state: 'ONLINE', matchId: null };
        sessionByUser.set(u.id, s);
      }
      // Đã có phiên: thiết bị mới thay thiết bị cũ, đổi session_id để bên cũ không giành lại
      if (s.conn && s.conn !== c) {
        event(s.conn, 'SESSION_KICKED', {});
        s.conn.session = null;
        s.conn = null;
      }
      if (!s.matchId) cancelChallengesOf(u.id, 'LEFT');
      sessions.delete(s.sid);
      s.sid = crypto.randomBytes(16).toString('hex');
      sessions.set(s.sid, s);
      attach(s, c);
      log(`[conn ${c.id}] ${u.username} dang nhap`);
      const m = s.matchId ? matches.get(s.matchId) : null;
      const out = { session_id: s.sid, user_id: u.id, username: u.username, elo: u.elo };
      if (m) out.state = m.phase === 'PLAYING' ? 'IN_GAME' : 'PLACING_SHIPS'; // nhận lại phiên giữa trận
      reply(c, 'AUTH_LOGIN', req_id, out);
      resumeInMatch(s); // nếu phiên cũ đang giữ trận
      broadcastLobby();
    },
  },

  AUTH_RESUME: {
    auth: false,
    fn(c, { req_id, data }) {
      const s = sessions.get(String(data.session_id ?? ''));
      if (!s) return fail(c, 'AUTH_RESUME', req_id, 'INVALID_SESSION');
      attach(s, c);
      log(`[conn ${c.id}] ${s.user.username} khoi phuc phien`);
      const m = s.matchId ? matches.get(s.matchId) : null;
      reply(c, 'AUTH_RESUME', req_id, {
        user_id: s.user.id,
        username: s.user.username,
        elo: s.user.elo,
        state: m ? (m.phase === 'PLAYING' ? 'IN_GAME' : 'PLACING_SHIPS') : 'ONLINE',
      });
      resumeInMatch(s);
      broadcastLobby();
    },
  },

  AUTH_LOGOUT: {
    fn(c, { req_id }) {
      leaveSession(c); // giữa trận thì giữ trận chờ đăng nhập lại
      reply(c, 'AUTH_LOGOUT', req_id);
    },
  },

  ACCOUNT_GET_PROFILE: {
    fn(c, { req_id }) {
      const u = c.session.user;
      reply(c, 'ACCOUNT_GET_PROFILE', req_id, { user_id: u.id, username: u.username, elo: u.elo, wins: u.wins, losses: u.losses, rank: rankOf(u) });
    },
  },

  LOBBY_LIST: { fn: (c, { req_id }) => reply(c, 'LOBBY_LIST', req_id, { players: lobbyPlayers() }) },

  CHALLENGE_SEND: {
    fn(c, { req_id, data }) {
      const me = c.session;
      const target = sessionByUser.get(Number(data.to_user_id));
      if (!['ONLINE', 'CHALLENGING'].includes(me.state)) return fail(c, 'CHALLENGE_SEND', req_id, 'INVALID_STATE');
      if (!target || !target.conn || target.state !== 'ONLINE' || target === me) return fail(c, 'CHALLENGE_SEND', req_id, 'PLAYER_NOT_AVAILABLE');
      if ([...challenges.values()].some((ch) => ch.from === me.user.id && ch.to === target.user.id))
        return fail(c, 'CHALLENGE_SEND', req_id, 'DUPLICATE_CHALLENGE');
      const ch = { id: nextChallengeId++, from: me.user.id, to: target.user.id };
      challenges.set(ch.id, ch);
      setState(me, 'CHALLENGING');
      reply(c, 'CHALLENGE_SEND', req_id, { challenge_id: ch.id });
      event(target.conn, 'CHALLENGE_RECEIVED', { challenge_id: ch.id, from_user_id: me.user.id, from_username: me.user.username, from_elo: me.user.elo });
      broadcastLobby();
    },
  },

  CHALLENGE_CANCEL: {
    fn(c, { req_id, data }) {
      const ch = challenges.get(Number(data.challenge_id));
      if (!ch || ch.from !== c.session.user.id) return fail(c, 'CHALLENGE_CANCEL', req_id, 'CHALLENGE_NOT_FOUND');
      challenges.delete(ch.id);
      if (![...challenges.values()].some((x) => x.from === ch.from)) setState(c.session, 'ONLINE');
      reply(c, 'CHALLENGE_CANCEL', req_id);
      toUser(ch.to, 'CHALLENGE_CANCELLED', { challenge_id: ch.id, reason: 'CANCELLED' });
      broadcastLobby();
    },
  },

  CHALLENGE_ACCEPT: {
    fn(c, { req_id, data }) {
      const me = c.session;
      const ch = challenges.get(Number(data.challenge_id));
      if (!ch || ch.to !== me.user.id) return fail(c, 'CHALLENGE_ACCEPT', req_id, 'CHALLENGE_NOT_FOUND');
      const sender = sessionByUser.get(ch.from);
      if (!sender || !sender.conn || !['ONLINE', 'CHALLENGING'].includes(sender.state) || !['ONLINE', 'CHALLENGING'].includes(me.state))
        return fail(c, 'CHALLENGE_ACCEPT', req_id, 'PLAYER_NOT_AVAILABLE');
      challenges.delete(ch.id);
      reply(c, 'CHALLENGE_ACCEPT', req_id);
      createMatch(ch.from, ch.to);
    },
  },

  CHALLENGE_DECLINE: {
    fn(c, { req_id, data }) {
      const ch = challenges.get(Number(data.challenge_id));
      if (!ch || ch.to !== c.session.user.id) return fail(c, 'CHALLENGE_DECLINE', req_id, 'CHALLENGE_NOT_FOUND');
      challenges.delete(ch.id);
      const sender = sessionByUser.get(ch.from);
      if (sender && sender.state === 'CHALLENGING' && ![...challenges.values()].some((x) => x.from === ch.from)) setState(sender, 'ONLINE');
      reply(c, 'CHALLENGE_DECLINE', req_id);
      toUser(ch.from, 'CHALLENGE_CANCELLED', { challenge_id: ch.id, reason: 'DECLINED' });
      broadcastLobby();
    },
  },

  MATCH_FIND: {
    fn(c, { req_id }) {
      const me = c.session;
      if (!['ONLINE', 'CHALLENGING'].includes(me.state)) return fail(c, 'MATCH_FIND', req_id, 'INVALID_STATE');
      const other = [...sessions.values()].find((s) => s.conn && s.state === 'IN_QUEUE');
      reply(c, 'MATCH_FIND', req_id);
      cancelChallengesOf(me.user.id, 'BUSY');
      setState(me, 'IN_QUEUE');
      if (other) createMatch(other.user.id, me.user.id);
      else broadcastLobby();
    },
  },

  MATCH_FIND_CANCEL: {
    fn(c, { req_id }) {
      reply(c, 'MATCH_FIND_CANCEL', req_id);
      if (c.session.state !== 'IN_QUEUE') return;
      setState(c.session, 'ONLINE');
      broadcastLobby();
    },
  },

  AI_MATCH_CREATE: {
    fn(c, { req_id, data }) {
      const level = String(data.difficulty ?? 'MEDIUM').toUpperCase();
      if (!AI_NAMES[level]) return fail(c, 'AI_MATCH_CREATE', req_id, 'INVALID_STATE', 'Độ khó không hợp lệ');
      if (!['ONLINE', 'CHALLENGING'].includes(c.session.state)) return fail(c, 'AI_MATCH_CREATE', req_id, 'INVALID_STATE');
      reply(c, 'AI_MATCH_CREATE', req_id);
      createMatch(c.session.user.id, null, true, level);
    },
  },

  LEADERBOARD_GET: {
    fn(c, { req_id, data }) {
      const limit = Math.min(100, Number(data.limit) || 50);
      const rows = [...usersById.values()]
        .sort((a, b) => b.elo - a.elo)
        .map((u, i) => ({ rank: i + 1, user_id: u.id, username: u.username, elo: u.elo, wins: u.wins, losses: u.losses }));
      reply(c, 'LEADERBOARD_GET', req_id, { players: rows.slice(0, limit), me: rows.find((r) => r.user_id === c.session.user.id) });
    },
  },

  MATCH_PLACE_SHIPS: {
    fn(c, { req_id, data }) {
      const me = c.session.user.id;
      const m = matches.get(Number(data.match_id));
      if (!m || !m.players.includes(me) || m.phase !== 'PLACING') return fail(c, 'MATCH_PLACE_SHIPS', req_id, 'NOT_IN_MATCH');
      const idx = m.players.indexOf(me);
      if (m.boards[idx]) return fail(c, 'MATCH_PLACE_SHIPS', req_id, 'INVALID_STATE', 'Đã gửi bố trí rồi');
      const err = validateFleet(data.ships);
      if (err) return fail(c, 'MATCH_PLACE_SHIPS', req_id, err);
      m.boards[idx] = makeBoard(data.ships);
      reply(c, 'MATCH_PLACE_SHIPS', req_id);
      if (m.boards[0] && m.boards[1]) beginMatch(m);
    },
  },

  GAME_FIRE: {
    fn(c, { req_id, data }) {
      const me = c.session.user.id;
      const m = matches.get(Number(data.match_id));
      if (!m || !m.players.includes(me) || m.phase !== 'PLAYING') return fail(c, 'GAME_FIRE', req_id, 'NOT_IN_MATCH');
      if (m.paused) return fail(c, 'GAME_FIRE', req_id, 'INVALID_STATE', 'Trận đang tạm dừng');
      const idx = m.players.indexOf(me);
      if (m.turn !== idx) return fail(c, 'GAME_FIRE', req_id, 'NOT_YOUR_TURN');
      if (Number(data.move_no) !== m.moveNo + 1) return fail(c, 'GAME_FIRE', req_id, 'WRONG_MOVE_NO');
      const row = Number(data.row);
      const col = Number(data.col);
      if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= SIZE || col >= SIZE)
        return fail(c, 'GAME_FIRE', req_id, 'OUT_OF_BOARD');
      if (m.boards[1 - idx].shots.has(key(row, col))) return fail(c, 'GAME_FIRE', req_id, 'CELL_ALREADY_SHOT');
      reply(c, 'GAME_FIRE', req_id);
      doFire(m, idx, row, col);
    },
  },

  MATCH_SURRENDER: {
    fn(c, { req_id, data }) {
      const me = c.session.user.id;
      const m = matches.get(Number(data.match_id));
      if (!m || !m.players.includes(me)) return fail(c, 'MATCH_SURRENDER', req_id, 'NOT_IN_MATCH');
      reply(c, 'MATCH_SURRENDER', req_id);
      endMatch(m, 1 - m.players.indexOf(me), 'SURRENDER');
    },
  },

  REMATCH_SEND: {
    fn(c, { req_id, data }) {
      const me = c.session;
      const rec = finished.find((f) => f.match_id === Number(data.match_id));
      if (!rec || rec.is_ai || ![rec.player_a_id, rec.player_b_id].includes(me.user.id)) return fail(c, 'REMATCH_SEND', req_id, 'MATCH_NOT_FOUND');
      const other = rec.player_a_id === me.user.id ? rec.player_b_id : rec.player_a_id;
      const os = sessionByUser.get(other);
      if (!os || !os.conn || os.state !== 'ONLINE') return fail(c, 'REMATCH_SEND', req_id, 'OPPONENT_LEFT', 'Đối thủ đã rời sảnh hoặc đang bận');
      rematchOffers.set(rec.match_id, { from: me.user.id, to: other });
      reply(c, 'REMATCH_SEND', req_id);
      event(os.conn, 'REMATCH_RECEIVED', { match_id: rec.match_id, from_user_id: me.user.id, from_username: me.user.username, from_elo: me.user.elo });
    },
  },

  REMATCH_ACCEPT: {
    fn(c, { req_id, data }) {
      const offer = rematchOffers.get(Number(data.match_id));
      if (!offer || offer.to !== c.session.user.id) return fail(c, 'REMATCH_ACCEPT', req_id, 'MATCH_NOT_FOUND');
      rematchOffers.delete(Number(data.match_id));
      const from = sessionByUser.get(offer.from);
      if (!from || !from.conn || from.state !== 'ONLINE') return fail(c, 'REMATCH_ACCEPT', req_id, 'OPPONENT_LEFT');
      reply(c, 'REMATCH_ACCEPT', req_id);
      createMatch(offer.from, offer.to);
    },
  },

  REMATCH_DECLINE: {
    fn(c, { req_id, data }) {
      const id = Number(data.match_id);
      const offer = rematchOffers.get(id);
      rematchOffers.delete(id);
      reply(c, 'REMATCH_DECLINE', req_id);
      if (offer && offer.to === c.session.user.id) toUser(offer.from, 'REMATCH_CANCELLED', { match_id: id, reason: 'DECLINED' });
    },
  },

  REMATCH_CANCEL: {
    fn(c, { req_id, data }) {
      const id = Number(data.match_id);
      const offer = rematchOffers.get(id);
      const mine = offer && offer.from === c.session.user.id;
      if (mine) rematchOffers.delete(id);
      reply(c, 'REMATCH_CANCEL', req_id);
      if (mine) toUser(offer.to, 'REMATCH_CANCELLED', { match_id: id, reason: 'CANCELLED' });
    },
  },

  HISTORY_LIST: {
    fn(c, { req_id }) {
      const me = c.session.user.id;
      const list = finished
        .filter((f) => f.player_a_id === me || f.player_b_id === me)
        .slice()
        .reverse()
        .map((f) => {
          const iAmA = f.player_a_id === me;
          return {
            match_id: f.match_id,
            opponent_name: iAmA ? f.player_b_name : f.player_a_name,
            is_ai: f.is_ai,
            winner_id: f.winner_id,
            reason: f.reason,
            started_at: f.started_at,
            ended_at: f.ended_at,
            elo_change: iAmA ? f.elo_change_a : f.elo_change_b,
          };
        });
      reply(c, 'HISTORY_LIST', req_id, { matches: list });
    },
  },

  HISTORY_GET: {
    fn(c, { req_id, data }) {
      const me = c.session.user.id;
      const f = finished.find((x) => x.match_id === Number(data.match_id));
      if (!f || (f.player_a_id !== me && f.player_b_id !== me)) return fail(c, 'HISTORY_GET', req_id, 'MATCH_NOT_FOUND');
      reply(c, 'HISTORY_GET', req_id, f);
    },
  },
};

function rankOf(u) {
  return [...usersById.values()].sort((a, b) => b.elo - a.elo).indexOf(u) + 1;
}

function handle(c, text) {
  let msg;
  try {
    msg = typeof text === 'string' ? JSON.parse(text) : text;
  } catch {
    return fail(c, 'ERROR', undefined, 'BAD_JSON', 'JSON sai định dạng');
  }
  if (!msg || typeof msg !== 'object') return fail(c, 'ERROR', undefined, 'BAD_JSON');
  const reqId = typeof msg.req_id === 'number' ? msg.req_id : undefined;
  if (typeof msg.type !== 'string' || !msg.type) return fail(c, 'ERROR', reqId, 'MISSING_TYPE');
  const route = ROUTES[msg.type];
  if (!route) return fail(c, msg.type, reqId, 'UNKNOWN_TYPE');
  if (route.auth !== false && !c.session) return fail(c, msg.type, reqId, 'NOT_LOGGED_IN');
  if (msg.type !== 'PING') log(`[conn ${c.id}] <- ${msg.type}`);
  try {
    route.fn(c, { req_id: reqId, data: msg.data && typeof msg.data === 'object' ? msg.data : {} });
  } catch (err) {
    console.error(err);
    fail(c, msg.type, reqId, 'SERVER_ERROR', String(err.message));
  }
}

const tcpServer = net.createServer((socket) => {
  socket.setNoDelay(true);
  let buf = Buffer.alloc(0);
  const c = new Conn(
    'tcp',
    (obj) => {
      const payload = Buffer.from(JSON.stringify(obj), 'utf8');
      const header = Buffer.alloc(4);
      header.writeUInt32BE(payload.length, 0);
      socket.write(Buffer.concat([header, payload]));
    },
    () => socket.destroy(),
  );
  log(`[conn ${c.id}] TCP ket noi tu ${socket.remoteAddress}:${socket.remotePort}`);
  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 4) {
      const len = buf.readUInt32BE(0);
      if (len === 0 || len > MAX_PAYLOAD) {
        fail(c, 'ERROR', undefined, 'MESSAGE_TOO_LARGE');
        socket.end();
        return;
      }
      if (buf.length < 4 + len) break;
      const text = buf.subarray(4, 4 + len).toString('utf8');
      buf = buf.subarray(4 + len);
      handle(c, text);
    }
  });
  socket.on('close', () => onConnClosed(c));
  socket.on('error', () => {});
});

tcpServer.listen(TCP_PORT, () => log(`Mock server TCP dang nghe cong ${TCP_PORT} (cho app Electron)`));

const wss = new WebSocketServer({ port: WS_PORT });
wss.on('connection', (ws) => {
  const c = new Conn('ws', (obj) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(obj)), () => ws.close());
  log(`[conn ${c.id}] WebSocket ket noi`);
  ws.on('message', (data) => handle(c, String(data)));
  ws.on('close', () => onConnClosed(c));
});
wss.on('listening', () => log(`Mock server WebSocket dang nghe cong ${WS_PORT} (cho npm run dev:web)`));

/* Bot tự nhận lời thách đấu và tự chơi, để thử trận 2 người */

function startBot(name) {
  const user = users.get(name.toLowerCase());
  if (!user) return;
  const ctx = { matchId: null, shots: new Set() };
  const later = (fn, ms = 1200) => setTimeout(fn, ms);
  let reqId = 1;
  const botConn = new Conn('bot', (msg) => onBotMessage(msg), () => {});
  const send = (type, data = {}) => handle(botConn, { type, req_id: reqId++, data });

  function fireRandom(moveNo) {
    let r;
    let c;
    do {
      r = rand(SIZE);
      c = rand(SIZE);
    } while (ctx.shots.has(key(r, c)));
    ctx.shots.add(key(r, c));
    send('GAME_FIRE', { match_id: ctx.matchId, move_no: moveNo, row: r, col: c });
  }

  function onBotMessage(msg) {
    const d = msg.data ?? {};
    switch (msg.type) {
      case 'CHALLENGE_RECEIVED':
        later(() => send('CHALLENGE_ACCEPT', { challenge_id: d.challenge_id }), 1500);
        break;
      case 'REMATCH_RECEIVED':
        later(() => send('REMATCH_ACCEPT', { match_id: d.match_id }), 1500);
        break;
      case 'MATCH_START':
        ctx.matchId = d.match_id;
        ctx.shots = new Set();
        later(() => send('MATCH_PLACE_SHIPS', { match_id: d.match_id, ships: randomFleet() }), 1500);
        break;
      case 'MATCH_BEGIN':
        if (d.first_turn_user_id === user.id) later(() => fireRandom(1));
        break;
      case 'FIRE_RESULT':
      case 'TURN_TIMEOUT':
        if (d.next_turn_user_id === user.id) {
          const m = matches.get(d.match_id);
          if (m) later(() => fireRandom(m.moveNo + 1), AI_DELAY_MS + 300);
        }
        break;
      case 'OPPONENT_RECONNECTED': {
        const m = matches.get(d.match_id);
        if (m && turnUserId(m) === user.id) later(() => fireRandom(m.moveNo + 1));
        break;
      }
      default:
    }
  }

  send('AUTH_LOGIN', { username: name, password: '123456' });
  log(`Bot "${name}" da vao sanh: tu nhan loi thach dau va tu choi`);
}

if (BOT_NAME) startBot(BOT_NAME);
