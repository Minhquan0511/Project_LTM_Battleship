/**
 * rematch-flow-test.cjs - Kiểm thử tái đấu và dọn phiên sau trận, qua TCP thật.
 * Chạy được với server C hoặc mock server (cổng 5500):  npm run test:rematch
 *
 *   1. Từ chối tái đấu -> người xin nhận REMATCH_CANCELLED (DECLINED)
 *   2. Hủy yêu cầu tái đấu -> server xoá lời xin thật, đối thủ nhận REMATCH_CANCELLED (CANCELLED)
 *   3. Người được xin vào trận khác -> người xin nhận REMATCH_CANCELLED (OPPONENT_BUSY)
 *   4. Trận kết thúc khi một người đang mất kết nối -> người đó biến khỏi danh sách sảnh
 *   5. MATCH_END có saved = true khi lưu thành công
 *   6. Người xin đấu lại đăng xuất -> người kia nhận REMATCH_CANCELLED (OPPONENT_LEFT)
 */
'use strict';

const net = require('node:net');
const { encodeFrame, FrameDecoder } = require('./framing.cjs');

const HOST = process.env.BATTLESHIP_HOST || '127.0.0.1';
const PORT = Number(process.env.BATTLESHIP_PORT || 5500);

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

/** Một người chơi: socket + hộp thư */
function player() {
  return new Promise((resolve) => {
    const sock = net.createConnection({ host: HOST, port: PORT });
    const dec = new FrameDecoder();
    const p = { sock, inbox: [], nextReq: 1, user: null };
    sock.on('data', (b) => p.inbox.push(...dec.push(b)));
    sock.on('error', () => {});
    p.waitFor = async (pred, ms = 3000) => {
      const t0 = Date.now();
      for (;;) {
        const i = p.inbox.findIndex(pred);
        if (i >= 0) return p.inbox.splice(i, 1)[0];
        if (Date.now() - t0 > ms) return null;
        await sleep(20);
      }
    };
    p.req = async (type, data = {}) => {
      const req_id = p.nextReq++;
      sock.write(encodeFrame({ type, req_id, data }));
      return (await p.waitFor((m) => m.type === type && m.req_id === req_id)) || { ok: false, error: { code: 'TIMEOUT' } };
    };
    p.event = (type, ms) => p.waitFor((m) => m.type === type && m.req_id === undefined, ms);
    sock.on('connect', () => resolve(p));
  });
}

async function login(name) {
  const p = await player();
  await p.req('AUTH_REGISTER', { username: name, password: '123456', confirm_password: '123456' });
  const r = await p.req('AUTH_LOGIN', { username: name, password: '123456' });
  p.user = r.data;
  return p;
}

const FLEET = [
  { length: 5, row: 0, col: 0, dir: 'H' },
  { length: 4, row: 2, col: 0, dir: 'H' },
  { length: 3, row: 4, col: 0, dir: 'H' },
  { length: 3, row: 6, col: 0, dir: 'H' },
  { length: 2, row: 8, col: 0, dir: 'H' },
];

/** a thách đấu b, b nhận, hai bên xếp tàu. Trả về match_id */
async function startMatch(a, b) {
  a.inbox.length = 0;
  b.inbox.length = 0;
  await a.req('CHALLENGE_SEND', { to_user_id: b.user.user_id });
  const cr = await b.event('CHALLENGE_RECEIVED');
  await b.req('CHALLENGE_ACCEPT', { challenge_id: cr?.data.challenge_id });
  const ms = await a.event('MATCH_START');
  await b.event('MATCH_START');
  const id = ms?.data.match_id;
  await a.req('MATCH_PLACE_SHIPS', { match_id: id, ships: FLEET });
  await b.req('MATCH_PLACE_SHIPS', { match_id: id, ships: FLEET });
  await a.event('MATCH_BEGIN');
  await b.event('MATCH_BEGIN');
  return id;
}

async function main() {
  const tag = Date.now() % 100000;
  const A = await login(`rma${tag}`);
  const B = await login(`rmb${tag}`);
  const C = await login(`rmc${tag}`);

  console.log('Tran 1: B dau hang');
  let mid = await startMatch(A, B);
  await B.req('MATCH_SURRENDER', { match_id: mid });
  const end = await A.event('MATCH_END');
  check('MATCH_END co saved = true', end?.data.saved === true, end);
  await B.event('MATCH_END');

  console.log('1. Tu choi tai dau');
  await B.req('REMATCH_SEND', { match_id: mid });
  check('A nhan REMATCH_RECEIVED', await A.event('REMATCH_RECEIVED'));
  await A.req('REMATCH_DECLINE', { match_id: mid });
  const dec = await B.event('REMATCH_CANCELLED');
  check('B duoc bao REMATCH_CANCELLED (DECLINED)', dec?.data.reason === 'DECLINED', dec);

  console.log('2. Huy yeu cau tai dau');
  await B.req('REMATCH_SEND', { match_id: mid });
  await A.event('REMATCH_RECEIVED');
  const cancel = await B.req('REMATCH_CANCEL', { match_id: mid });
  check('REMATCH_CANCEL ok', cancel.ok, cancel);
  const can = await A.event('REMATCH_CANCELLED');
  check('A duoc bao REMATCH_CANCELLED (CANCELLED)', can?.data.reason === 'CANCELLED', can);
  const acc = await A.req('REMATCH_ACCEPT', { match_id: mid });
  check('loi xin da bi xoa that tren server', acc.ok === false && acc.error.code === 'MATCH_NOT_FOUND', acc);

  console.log('3. Nguoi duoc xin vao tran khac');
  await B.req('REMATCH_SEND', { match_id: mid });
  await A.event('REMATCH_RECEIVED');
  const mid2 = await startMatch(C, A);
  const busy = await B.event('REMATCH_CANCELLED');
  check('B duoc bao REMATCH_CANCELLED (OPPONENT_BUSY)', busy?.data.reason === 'OPPONENT_BUSY', busy);
  await C.req('MATCH_SURRENDER', { match_id: mid2 });
  await A.event('MATCH_END');

  console.log('4. Tran ket thuc khi doi thu dang mat ket noi');
  mid = await startMatch(A, B);
  A.sock.destroy(); // A rớt mạng giữa trận
  check('B nhan OPPONENT_DISCONNECTED', await B.event('OPPONENT_DISCONNECTED'));
  await B.req('MATCH_SURRENDER', { match_id: mid });
  check('B nhan MATCH_END', await B.event('MATCH_END'));
  await sleep(200);
  const lobby = await B.req('LOBBY_LIST', {});
  const names = (lobby.data?.players ?? []).map((p) => p.username);
  check('A khong con ket trong danh sach sanh', lobby.ok && !names.includes(A.user.username), names);
  const again = await player();
  const relog = await again.req('AUTH_LOGIN', { username: A.user.username, password: '123456' });
  check('A dang nhap lai binh thuong', relog.ok, relog);

  console.log('5. Nguoi xin tai dau dang xuat');
  mid = await startMatch(C, B);
  await B.req('MATCH_SURRENDER', { match_id: mid });
  await C.event('MATCH_END');
  await B.event('MATCH_END');
  await C.req('REMATCH_SEND', { match_id: mid });
  await B.event('REMATCH_RECEIVED');
  await C.req('AUTH_LOGOUT', {});
  const left = await B.event('REMATCH_CANCELLED');
  check('B duoc bao REMATCH_CANCELLED (OPPONENT_LEFT)', left?.data.reason === 'OPPONENT_LEFT', left);

  for (const p of [B, C, again]) p.sock.destroy();
  console.log(`\n${passed}/${passed + failed} PASS`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
