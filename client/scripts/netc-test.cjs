/**
 * Kiểm thử chương trình mạng bsnet qua lớp CNetClient mà Electron dùng.
 *
 * Cần server (server C hoặc mock server) đang chạy ở 127.0.0.1:5500, rồi:
 *   npm run build:netc && npm run test:netc
 *
 * Người chơi A đi qua một proxy TCP để test cắt được kết nối của riêng A:
 *   A: bsnet -> proxy (5599) -> server (5500)
 *   B: bsnet -> server (5500)
 *
 * Kiểm tra: đăng nhập, PING tự động, tự kết nối lại và vào lại trận khi bị cắt mạng
 * hoặc "rút dây", đóng stdin thì thoát, đăng nhập lại sau khi tắt app giữa trận.
 */
'use strict';

const net = require('node:net');
const { CNetClient } = require('../electron/net/cNetClient.cjs');

const HOST = process.env.BATTLESHIP_HOST || '127.0.0.1';
const PORT = Number(process.env.BATTLESHIP_PORT || 5500);
const PROXY_PORT = 5599;

const FLEET = [
  { length: 5, row: 0, col: 0, dir: 'H' },
  { length: 4, row: 2, col: 0, dir: 'H' },
  { length: 3, row: 4, col: 0, dir: 'H' },
  { length: 3, row: 6, col: 0, dir: 'H' },
  { length: 2, row: 8, col: 0, dir: 'H' },
];

let passed = 0;
let failed = 0;
function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  PASS ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name}`, detail === undefined ? '' : JSON.stringify(detail));
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Proxy TCP có thể cắt kết nối */

function startProxy() {
  const pairs = [];
  let blackhole = false;
  const server = net.createServer((client) => {
    const upstream = net.connect(PORT, HOST);
    const pair = { client, upstream };
    pairs.push(pair);
    // Chế độ "rút dây": nhận nhưng không chuyển tiếp, không đóng
    client.on('data', (d) => { if (!blackhole) upstream.write(d); });
    upstream.on('data', (d) => { if (!blackhole) client.write(d); });
    const end = () => { client.destroy(); upstream.destroy(); };
    client.on('close', end);
    upstream.on('close', end);
    client.on('error', () => {});
    upstream.on('error', () => {});
  });
  return new Promise((resolve) => {
    server.listen(PROXY_PORT, '127.0.0.1', () => resolve({
      cut() { for (const p of pairs.splice(0)) { p.client.destroy(); p.upstream.destroy(); } },
      // Kết nối cũ vẫn bị treo, chỉ kết nối mới được chuyển tiếp
      unplug() {
        blackhole = true;
        const stale = pairs.splice(0);
        server.removeAllListeners('connection');
        server.on('connection', (client) => {
          const upstream = net.connect(PORT, HOST);
          pairs.push({ client, upstream });
          client.pipe(upstream);
          upstream.pipe(client);
          client.on('error', () => {});
          upstream.on('error', () => {});
        });
        return stale;
      },
      close() { server.close(); },
    }));
  });
}

/* Bọc CNetClient để test chờ được từng bản tin */

function makePlayer(name, port) {
  const c = new CNetClient(HOST, port);
  const p = { name, c, inbox: [], statuses: [], pongs: 0, nextReq: 1 };
  c.on('message', (m) => {
    if (m.type === 'PONG') p.pongs++;
    p.inbox.push(m);
  });
  c.on('status', (s) => p.statuses.push(s));

  p.waitFor = async (pred, timeoutMs = 5000) => {
    const start = Date.now();
    for (;;) {
      const i = p.inbox.findIndex(pred);
      if (i >= 0) return p.inbox.splice(i, 1)[0];
      if (Date.now() - start > timeoutMs) return null;
      await sleep(20);
    }
  };
  p.waitStatus = async (pred, timeoutMs) => {
    const start = Date.now();
    for (;;) {
      const i = p.statuses.findIndex(pred);
      if (i >= 0) return p.statuses.splice(0, i + 1)[i];
      if (Date.now() - start > timeoutMs) return null;
      await sleep(20);
    }
  };
  p.request = async (type, data) => {
    const req_id = p.nextReq++;
    if (!c.send({ type, req_id, data })) return { ok: false, error: { code: 'NOT_CONNECTED' } };
    const r = await p.waitFor((m) => m.type === type && m.req_id === req_id);
    return r || { ok: false, error: { code: 'TIMEOUT' } };
  };
  p.event = (type, timeoutMs) => p.waitFor((m) => m.type === type && m.req_id === undefined, timeoutMs);
  return p;
}

async function main() {
  const proxy = await startProxy();
  const a = makePlayer('A', PROXY_PORT);
  const b = makePlayer('B', PORT);
  a.c.connect();
  b.c.connect();

  console.log('Ket noi qua bsnet');
  check('A connected', await a.waitStatus((s) => s.state === 'connected', 5000));
  check('B connected', await b.waitStatus((s) => s.state === 'connected', 5000));

  console.log('Dang ki, dang nhap');
  const suffix = Date.now() % 100000;
  const ua = `netca${suffix}`;
  const ub = `netcb${suffix}`;
  await a.request('AUTH_REGISTER', { username: ua, password: '123456', confirm_password: '123456' });
  await b.request('AUTH_REGISTER', { username: ub, password: '123456', confirm_password: '123456' });
  const la = await a.request('AUTH_LOGIN', { username: ua, password: '123456' });
  const lb = await b.request('AUTH_LOGIN', { username: ub, password: '123456' });
  check('A dang nhap, co session_id', la.ok && typeof la.data.session_id === 'string', la);
  check('B dang nhap', lb.ok, lb);
  const idA = la.data?.user_id;
  const idB = lb.data?.user_id;

  console.log('PING / PONG (cho 6 giay)');
  await sleep(6000);
  check('PONG khong duoc chuyen len giao dien', a.pongs === 0 && b.pongs === 0, { a: a.pongs, b: b.pongs });
  check('co ping (RTT)', a.statuses.some((s) => s.ping >= 0) && b.statuses.some((s) => s.ping >= 0));
  check('van ket noi sau 6 giay', a.c.connected && b.c.connected);

  console.log('Vao tran');
  const cs = await a.request('CHALLENGE_SEND', { to_user_id: idB });
  const cr = await b.event('CHALLENGE_RECEIVED');
  check('B nhan loi thach dau', cs.ok && cr, { cs, cr });
  await b.request('CHALLENGE_ACCEPT', { challenge_id: cr?.data.challenge_id });
  const ms = await a.event('MATCH_START');
  await b.event('MATCH_START');
  const matchId = ms?.data.match_id;
  await a.request('MATCH_PLACE_SHIPS', { match_id: matchId, ships: FLEET });
  await b.request('MATCH_PLACE_SHIPS', { match_id: matchId, ships: FLEET });
  check('MATCH_BEGIN', await a.event('MATCH_BEGIN'));
  await b.event('MATCH_BEGIN');

  console.log('Cat ket noi A (server dong socket)');
  proxy.cut();
  check('A bao mat ket noi', await a.waitStatus((s) => s.state === 'disconnected', 3000));
  check('B nhan OPPONENT_DISCONNECTED', await b.event('OPPONENT_DISCONNECTED', 3000));
  check('A tu ket noi lai', await a.waitStatus((s) => s.state === 'connected', 5000));
  const resume = await a.waitFor((m) => m.type === 'AUTH_RESUME', 3000);
  check('bsnet tu gui AUTH_RESUME, server tra ok', resume?.ok && resume.data.user_id === idA, resume);
  const sync = await a.event('MATCH_SYNC', 3000);
  check('A nhan MATCH_SYNC dung tran', sync?.data.match_id === matchId, sync);
  check('B nhan OPPONENT_RECONNECTED', await b.event('OPPONENT_RECONNECTED', 3000));
  const h = await a.request('HISTORY_LIST', {});
  check('gui tiep binh thuong sau khi noi lai', h.ok, h);

  console.log('Rut day: socket con mo nhung khong co du lieu (cho toi 20 giay)');
  const stale = proxy.unplug();
  const dead = await a.waitStatus((s) => s.state === 'disconnected' && s.detail.includes('qua lau'), 20000);
  check('bsnet tu phat hien sau 15 giay khong nhan duoc gi', dead, a.statuses);
  check('A tu ket noi lai lan 2', await a.waitStatus((s) => s.state === 'connected', 5000));
  const resume2 = await a.waitFor((m) => m.type === 'AUTH_RESUME', 3000);
  check('AUTH_RESUME lan 2 ok (server tach socket cu)', resume2?.ok, resume2);
  check('MATCH_SYNC lan 2', await a.event('MATCH_SYNC', 3000));
  for (const p of stale) { p.client.destroy(); p.upstream.destroy(); }

  console.log('Dang nhap trong khi phien cu con ket noi');
  const x = makePlayer('X', PORT);
  x.c.connect();
  await x.waitStatus((s) => s.state === 'connected', 5000);
  let lx = await x.request('AUTH_LOGIN', { username: ua, password: '123456' });
  check('thiet bi moi vao luon, state IN_GAME', lx.ok && lx.data.state === 'IN_GAME', lx);
  check('thiet bi moi nhan MATCH_SYNC', (await x.event('MATCH_SYNC', 3000))?.data.match_id === matchId);
  check('thiet bi cu nhan SESSION_KICKED', await a.event('SESSION_KICKED', 3000));
  proxy.cut();
  await a.waitStatus((s) => s.state === 'disconnected', 3000);
  check('thiet bi cu noi lai mang', await a.waitStatus((s) => s.state === 'connected', 5000));
  check('nhung khong gui AUTH_RESUME', !(await a.waitFor((m) => m.type === 'AUTH_RESUME', 1000)));

  console.log('Dang xuat giua tran roi dang nhap lai');
  b.inbox.length = 0;
  await x.request('AUTH_LOGOUT');
  check('B nhan OPPONENT_DISCONNECTED', await b.event('OPPONENT_DISCONNECTED', 3000));
  lx = await a.request('AUTH_LOGIN', { username: ua, password: '123456' });
  check('dang nhap lai vao dung tran', lx.data?.state === 'IN_GAME' && (await a.event('MATCH_SYNC', 3000))?.data.match_id === matchId, lx);
  lx = await a.request('AUTH_LOGIN', { username: ua, password: '123456' });
  check('dang nhap lai tren cung ket noi (tai lai trang)', lx.data?.state === 'IN_GAME', lx);

  console.log('Tat han app A giua tran, mo app moi dang nhap lai');
  b.inbox.length = 0;
  const exited = new Promise((r) => a.c.child.once('exit', () => r(true)));
  a.c.close();
  check('bsnet thoat khi dong stdin', await Promise.race([exited, sleep(2000).then(() => false)]));
  check('B nhan OPPONENT_DISCONNECTED', await b.event('OPPONENT_DISCONNECTED', 3000));
  lx = await x.request('AUTH_LOGIN', { username: ua, password: '123456' });
  check('dang nhap lai nhan lai phien: ok, state IN_GAME, co session_id',
    lx.ok && lx.data.state === 'IN_GAME' && typeof lx.data.session_id === 'string' && lx.data.user_id === idA, lx);
  const sync3 = await x.event('MATCH_SYNC', 3000);
  check('app moi nhan MATCH_SYNC dung tran', sync3?.data.match_id === matchId, sync3);
  check('B nhan OPPONENT_RECONNECTED', await b.event('OPPONENT_RECONNECTED', 3000));
  const hx = await x.request('HISTORY_LIST', {});
  check('app moi gui tiep binh thuong', hx.ok, hx);
  const lb2 = await x.request('AUTH_LOGIN', { username: ub, password: '123456' });
  check('doi sang tai khoan B: vao luon, B cu bi day ra', lb2.ok && lb2.data.user_id === idB && (await b.event('SESSION_KICKED', 3000)), lb2);
  x.c.close();
  b.c.close();
  proxy.close();

  console.log(`\n${passed}/${passed + failed} PASS`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
