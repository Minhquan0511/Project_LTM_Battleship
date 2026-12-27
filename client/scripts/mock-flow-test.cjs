/**
 * Kiểm thử cả luồng chơi qua TCP, không cần giao diện: đăng kí, thách đấu, xếp tàu,
 * bắn hết trận, xem lịch sử, xếp hạng, mất kết nối rồi vào lại, đầu hàng.
 *
 * Chạy npm run mock ở một cửa sổ, rồi npm run test:mock ở cửa sổ khác.
 * Chạy với server C:  BATTLESHIP_PORT=5500 npm run test:mock
 */
'use strict';

const net = require('node:net');
const { encodeFrame, FrameDecoder } = require('./framing.cjs');

const HOST = process.env.BATTLESHIP_HOST || '127.0.0.1';
const PORT = Number(process.env.BATTLESHIP_PORT || 5500);
const suffix = Date.now().toString(36).slice(-5);

class TestClient {
  constructor(name) {
    this.name = name;
    this.reqId = 1;
    this.pending = new Map();
    this.events = [];
    this.waiters = [];
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.socket = net.createConnection({ host: HOST, port: PORT }, resolve);
      this.socket.once('error', reject);
      const dec = new FrameDecoder();
      this.socket.on('data', (chunk) => {
        for (const msg of dec.push(chunk)) this.onMessage(msg);
      });
    });
  }
  onMessage(msg) {
    if (typeof msg.req_id === 'number' && this.pending.has(msg.req_id)) {
      this.pending.get(msg.req_id)(msg);
      this.pending.delete(msg.req_id);
      return;
    }
    this.events.push(msg);
    this.waiters = this.waiters.filter((w) => !w(msg));
  }
  request(type, data = {}) {
    const id = this.reqId++;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`${this.name}: ${type} khong co phan hoi`)), 4000);
      this.pending.set(id, (m) => {
        clearTimeout(t);
        resolve(m);
      });
      this.socket.write(encodeFrame({ type, req_id: id, data }));
    });
  }
  /** Chờ sự kiện type (có thể kèm điều kiện), kể cả sự kiện đã đến trước đó */
  waitEvent(type, pred = () => true, ms = 5000) {
    const idx = this.events.findIndex((e) => e.type === type && pred(e.data ?? {}));
    if (idx >= 0) return Promise.resolve(this.events.splice(idx, 1)[0]);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`${this.name}: khong nhan duoc ${type}`)), ms);
      this.waiters.push((m) => {
        if (m.type !== type || !pred(m.data ?? {})) return false;
        clearTimeout(t);
        this.events.splice(this.events.indexOf(m), 1);
        resolve(m);
        return true;
      });
    });
  }
  close() {
    this.socket.destroy();
  }
}

let passed = 0;
let failed = 0;
function check(name, cond, got) {
  if (cond) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}\n        nhan duoc: ${JSON.stringify(got)?.slice(0, 300)}`);
  }
}

const FLEET = [
  { length: 5, row: 0, col: 0, dir: 'H' },
  { length: 4, row: 2, col: 0, dir: 'H' },
  { length: 3, row: 4, col: 0, dir: 'H' },
  { length: 3, row: 6, col: 0, dir: 'H' },
  { length: 2, row: 8, col: 0, dir: 'H' },
];
const SHIP_CELLS = FLEET.flatMap((s) => Array.from({ length: s.length }, (_, i) => [s.row, s.col + i]));

async function main() {
  const a = new TestClient('A');
  const b = new TestClient('B');
  await a.connect();
  await b.connect();
  const ua = `tram_${suffix}`;
  const ub = `quan_${suffix}`;

  console.log('Tai khoan');
  let r = await a.request('AUTH_REGISTER', { username: ua, password: '123456', confirm_password: '123456' });
  check('dang ki A', r.ok, r);
  r = await a.request('AUTH_REGISTER', { username: ua, password: '123456', confirm_password: '123456' });
  check('dang ki trung ten -> USERNAME_EXISTS', r.error?.code === 'USERNAME_EXISTS', r);
  r = await a.request('AUTH_REGISTER', { username: 'x', password: '1', confirm_password: '2' });
  check('du lieu sai -> INVALID_ACCOUNT_DATA', r.error?.code === 'INVALID_ACCOUNT_DATA', r);
  await b.request('AUTH_REGISTER', { username: ub, password: '123456', confirm_password: '123456' });
  r = await a.request('AUTH_LOGIN', { username: ua, password: 'sai' });
  check('sai mat khau -> INVALID_CREDENTIALS', r.error?.code === 'INVALID_CREDENTIALS', r);
  let la = await a.request('AUTH_LOGIN', { username: ua, password: '123456' });
  check('dang nhap A co session_id', la.ok && la.data.session_id, la);
  const lb = await b.request('AUTH_LOGIN', { username: ub, password: '123456' });
  if (!la.ok || !lb.ok) {
    throw new Error(`dang nhap that bai (${la.error?.code ?? lb.error?.code}) - server chua cai dat AUTH_REGISTER / AUTH_LOGIN?`);
  }
  const idA = la.data.user_id;
  const idB = lb.data.user_id;
  const c2 = new TestClient('A2');
  await c2.connect();
  r = await c2.request('AUTH_LOGIN', { username: ua, password: '123456' });
  check('dang nhap o thiet bi moi -> vao luon', r.ok && r.data.user_id === idA, r);
  await a.waitEvent('SESSION_KICKED');
  r = await a.request('AUTH_RESUME', { session_id: la.data.session_id });
  check('thiet bi cu khong gianh lai duoc phien', r.error?.code === 'INVALID_SESSION', r);
  la = await a.request('AUTH_LOGIN', { username: ua, password: '123456' });
  await c2.waitEvent('SESSION_KICKED');
  c2.close();

  console.log('Sanh va thach dau');
  r = await a.request('LOBBY_LIST');
  check('LOBBY_LIST co B', r.ok && r.data.players.some((p) => p.user_id === idB && p.state === 'ONLINE'), r);
  r = await a.request('CHALLENGE_SEND', { to_user_id: idB });
  check('gui loi moi', r.ok && r.data.challenge_id, r);
  let ev = await b.waitEvent('CHALLENGE_RECEIVED');
  check('B nhan CHALLENGE_RECEIVED', ev.data.from_user_id === idA, ev);
  r = await a.request('CHALLENGE_SEND', { to_user_id: idB });
  check('gui trung -> DUPLICATE_CHALLENGE', r.error?.code === 'DUPLICATE_CHALLENGE', r);
  await b.request('CHALLENGE_DECLINE', { challenge_id: ev.data.challenge_id });
  ev = await a.waitEvent('CHALLENGE_CANCELLED');
  check('A biet bi tu choi (reason DECLINED)', ev.data.reason === 'DECLINED', ev);

  r = await a.request('CHALLENGE_SEND', { to_user_id: idB });
  ev = await b.waitEvent('CHALLENGE_RECEIVED');
  r = await b.request('CHALLENGE_ACCEPT', { challenge_id: ev.data.challenge_id });
  check('B chap nhan', r.ok, r);
  const sa = await a.waitEvent('MATCH_START');
  const sb = await b.waitEvent('MATCH_START');
  check('ca hai nhan MATCH_START cung match_id', sa.data.match_id === sb.data.match_id && sa.data.opponent.user_id === idB, [sa, sb]);
  const matchId = sa.data.match_id;

  console.log('Xep tau');
  r = await a.request('MATCH_PLACE_SHIPS', { match_id: matchId, ships: FLEET.slice(0, 4) });
  check('thieu tau -> WRONG_FLEET', r.error?.code === 'WRONG_FLEET', r);
  r = await a.request('MATCH_PLACE_SHIPS', { match_id: matchId, ships: FLEET.map((s, i) => (i === 1 ? { ...s, row: 0 } : s)) });
  check('chong tau -> SHIP_OVERLAP', r.error?.code === 'SHIP_OVERLAP', r);
  r = await a.request('MATCH_PLACE_SHIPS', { match_id: matchId, ships: FLEET.map((s, i) => (i === 0 ? { ...s, col: 7 } : s)) });
  check('ra ngoai -> SHIP_OUT_OF_BOARD', r.error?.code === 'SHIP_OUT_OF_BOARD', r);
  r = await a.request('MATCH_PLACE_SHIPS', { match_id: matchId, ships: FLEET });
  check('A xep tau hop le', r.ok, r);
  r = await b.request('MATCH_PLACE_SHIPS', { match_id: matchId, ships: FLEET });
  const begin = await a.waitEvent('MATCH_BEGIN');
  await b.waitEvent('MATCH_BEGIN');
  check('MATCH_BEGIN co nguoi di truoc', [idA, idB].includes(begin.data.first_turn_user_id), begin);

  console.log('Ban');
  // Người đi trước bắn trúng hết tàu đối thủ, người kia luôn bắn trượt
  let turn = begin.data.first_turn_user_id;
  const winner = turn === idA ? a : b;
  const loser = turn === idA ? b : a;
  const winnerId = turn;
  let move = 1;
  let wi = 0;
  let li = 0;
  r = await loser.request('GAME_FIRE', { match_id: matchId, move_no: 1, row: 9, col: 9 });
  check('sai luot -> NOT_YOUR_TURN', r.error?.code === 'NOT_YOUR_TURN', r);
  r = await winner.request('GAME_FIRE', { match_id: matchId, move_no: 5, row: 0, col: 0 });
  check('lech move_no -> WRONG_MOVE_NO', r.error?.code === 'WRONG_MOVE_NO', r);
  r = await winner.request('GAME_FIRE', { match_id: matchId, move_no: 1, row: 10, col: 0 });
  check('ngoai ban -> OUT_OF_BOARD', r.error?.code === 'OUT_OF_BOARD', r);

  let end = null;
  let sawSunk = false;
  while (!end) {
    const shooter = turn === winnerId ? winner : loser;
    // người thua bắn các hàng lẻ (không có tàu) nên luôn trượt
    const [row, col] = turn === winnerId ? SHIP_CELLS[wi++] : [1 + 2 * Math.floor(li / 10), li++ % 10];
    r = await shooter.request('GAME_FIRE', { match_id: matchId, move_no: move, row, col });
    if (!r.ok) {
      check(`ban hop le #${move}`, false, r);
      break;
    }
    const fa = await a.waitEvent('FIRE_RESULT', (d) => d.move_no === move);
    await b.waitEvent('FIRE_RESULT', (d) => d.move_no === move);
    if (fa.data.result === 'SUNK') {
      sawSunk = sawSunk || !!fa.data.sunk_ship;
    }
    move++;
    if (fa.data.next_turn_user_id === null) {
      end = await a.waitEvent('MATCH_END');
      await b.waitEvent('MATCH_END');
    } else {
      turn = fa.data.next_turn_user_id;
    }
  }
  check('FIRE_RESULT co sunk_ship khi chim', sawSunk);
  check('MATCH_END dung nguoi thang, ALL_SHIPS_SUNK', end && end.data.winner_id === winnerId && end.data.reason === 'ALL_SHIPS_SUNK', end);
  check('ELO nguoi thang tang', end && end.data.elo_change[String(winnerId)] > 0, end);

  console.log('Lich su, xem lai, xep hang');
  r = await a.request('HISTORY_LIST');
  check('HISTORY_LIST co tran vua choi', r.ok && r.data.matches.some((x) => x.match_id === matchId), r);
  r = await a.request('HISTORY_GET', { match_id: matchId });
  check('HISTORY_GET co du nuoc di + vi tri tau', r.ok && r.data.moves.length === move - 1 && r.data.ships_a.length === 5, r);
  r = await a.request('LEADERBOARD_GET', { limit: 10 });
  check('LEADERBOARD_GET co me', r.ok && r.data.me && r.data.players.length > 0, r);

  console.log('Tai dau');
  r = await loser.request('REMATCH_SEND', { match_id: matchId });
  check('gui tai dau', r.ok, r);
  ev = await winner.waitEvent('REMATCH_RECEIVED');
  await winner.request('REMATCH_ACCEPT', { match_id: matchId });
  const rs = await a.waitEvent('MATCH_START');
  await b.waitEvent('MATCH_START');
  check('tai dau tao tran moi', rs.data.match_id !== matchId, rs);
  await a.request('MATCH_PLACE_SHIPS', { match_id: rs.data.match_id, ships: FLEET });
  await b.request('MATCH_PLACE_SHIPS', { match_id: rs.data.match_id, ships: FLEET });
  await a.waitEvent('MATCH_BEGIN');

  console.log('Mat ket noi va AUTH_RESUME');
  a.close();
  ev = await b.waitEvent('OPPONENT_DISCONNECTED');
  check('B nhan OPPONENT_DISCONNECTED', ev.data.match_id === rs.data.match_id, ev);
  const a2 = new TestClient('A-moi');
  await a2.connect();
  r = await a2.request('AUTH_RESUME', { session_id: la.data.session_id });
  check('AUTH_RESUME thanh cong', r.ok && r.data.state === 'IN_GAME', r);
  const sync = await a2.waitEvent('MATCH_SYNC');
  check('MATCH_SYNC co tau cua minh, khong lo tau doi thu', sync.data.my_ships.length === 5 && sync.data.enemy_sunk_ships.length === 0, sync);
  await b.waitEvent('OPPONENT_RECONNECTED');
  r = await a2.request('MATCH_SURRENDER', { match_id: rs.data.match_id });
  end = await b.waitEvent('MATCH_END');
  check('dau hang -> B thang, SURRENDER', end.data.winner_id === idB && end.data.reason === 'SURRENDER', end);

  console.log('Tim tran ngau nhien');
  await a2.request('MATCH_FIND');
  r = await b.request('LOBBY_LIST');
  check('A vao hang cho', r.data.players.find((p) => p.user_id === idA).state === 'IN_QUEUE', r);
  r = await b.request('CHALLENGE_SEND', { to_user_id: idA });
  check('khong moi duoc nguoi dang tim tran', r.error?.code === 'PLAYER_NOT_AVAILABLE', r);
  await a2.request('MATCH_FIND_CANCEL');
  await b.request('MATCH_FIND');
  r = await a2.request('LOBBY_LIST');
  check('A huy thi khong bi ghep', r.data.players.find((p) => p.user_id === idB).state === 'IN_QUEUE', r);
  await a2.request('MATCH_FIND');
  const fa = await a2.waitEvent('MATCH_START');
  const fb = await b.waitEvent('MATCH_START');
  check('ca hai cung tim -> vao chung tran', fa.data.match_id === fb.data.match_id && fa.data.opponent.user_id === idB, [fa, fb]);
  r = await a2.request('MATCH_FIND_CANCEL');
  check('huy sau khi da ghep -> van o trong tran', r.ok, r);
  r = await a2.request('MATCH_SURRENDER', { match_id: fa.data.match_id });
  check('tran ghep van con', r.ok, r);
  await a2.waitEvent('MATCH_END', (d) => d.match_id === fa.data.match_id);

  console.log('Dau voi may');
  r = await a2.request('AI_MATCH_CREATE', { difficulty: 'EASY' });
  const ai = await a2.waitEvent('MATCH_START');
  check('MATCH_START tran AI', ai.data.is_ai === true && ai.data.opponent.user_id === null, ai);
  await a2.request('MATCH_PLACE_SHIPS', { match_id: ai.data.match_id, ships: FLEET });
  const aib = await a2.waitEvent('MATCH_BEGIN');
  check('tran AI bat dau', aib.data.match_id === ai.data.match_id, aib);
  await a2.request('MATCH_SURRENDER', { match_id: ai.data.match_id });
  end = await a2.waitEvent('MATCH_END', (d) => d.match_id === ai.data.match_id);
  check('tran AI khong doi ELO', end.data.elo_change[String(idA)] === 0, end);

  console.log(`\n${passed}/${passed + failed} PASS`);
  a2.close();
  b.close();
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('Loi:', err.message);
  console.log(`\n${passed}/${passed + failed} PASS (dung giua chung)`);
  process.exit(1);
});
