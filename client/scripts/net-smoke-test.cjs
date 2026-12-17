/**
 * net-smoke-test.cjs - Kiểm tra nhanh giao thức với server C (không cần Electron).
 *
 * Chạy server trước (cd server && make run), rồi:  npm run test:net
 *
 * Kiểm tra:
 *   1. PING -> PONG
 *   2. ECHO trả lại đúng dữ liệu (có tiếng Việt)
 *   3. Bản tin bị chia nhỏ: gửi từng byte một
 *   4. Hai bản tin dính liền trong một lần write
 *   5. JSON sai -> BAD_JSON, type lạ -> UNKNOWN_TYPE, chưa đăng nhập -> NOT_LOGGED_IN
 */
'use strict';

const net = require('node:net');
const { encodeFrame, FrameDecoder } = require('../electron/net/framing.cjs');

const HOST = process.env.BATTLESHIP_HOST || '127.0.0.1';
const PORT = Number(process.env.BATTLESHIP_PORT || 5500);

const socket = net.createConnection({ host: HOST, port: PORT });
const decoder = new FrameDecoder();
const waiters = []; // các hàm chờ bản tin tiếp theo
const inbox = [];

socket.on('data', (chunk) => {
  for (const msg of decoder.push(chunk)) {
    const w = waiters.shift();
    if (w) w(msg);
    else inbox.push(msg);
  }
});

function nextMessage() {
  if (inbox.length) return Promise.resolve(inbox.shift());
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('qua thoi gian cho phan hoi')), 3000);
    waiters.push((msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
  });
}

/** Gửi raw JSON string (để test JSON sai) */
function rawFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32BE(payload.length, 0);
  return Buffer.concat([header, payload]);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Ket noi rieng: kiem tra dong thoi, FIN va header khong hop le.
function exchange(frame, finish = false) {
  return new Promise((resolve, reject) => {
    const s = net.createConnection({ host: HOST, port: PORT });
    const d = new FrameDecoder();
    s.setTimeout(5000, () => s.destroy(new Error('timeout')));
    s.on('error', reject);
    s.on('connect', () => finish ? s.end(frame) : s.write(frame));
    s.on('data', chunk => {
      try {
        const messages = d.push(chunk);
        if (messages.length) { resolve(messages[0]); s.destroy(); }
      } catch (err) { s.destroy(err); }
    });
    s.on('close', () => reject(new Error('closed before response')));
  });
}
let passed = 0;
let failed = 0;

function check(name, cond, got) {
  if (cond) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}\n        nhan duoc: ${JSON.stringify(got)}`);
  }
}

async function run() {
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('error', reject);
  });
  console.log(`Da ket noi ${HOST}:${PORT}`);

  socket.write(encodeFrame({ type: 'PING', req_id: 1 }));
  let m = await nextMessage();
  check('PING -> PONG', m.type === 'PONG' && m.req_id === 1 && m.ok === true, m);

  const data = { text: 'Bắn tàu 🚢', n: 42 };
  socket.write(encodeFrame({ type: 'ECHO', req_id: 2, data }));
  m = await nextMessage();
  check('ECHO tra lai dung du lieu', m.ok && JSON.stringify(m.data) === JSON.stringify(data), m);

  const frame = encodeFrame({ type: 'ECHO', req_id: 3, data: { split: true } });
  for (const byte of frame) {
    socket.write(Buffer.from([byte]));
    await sleep(2);
  }
  m = await nextMessage();
  check('ban tin bi chia nho tung byte', m.req_id === 3 && m.data.split === true, m);

  socket.write(Buffer.concat([
    encodeFrame({ type: 'ECHO', req_id: 4, data: {} }),
    encodeFrame({ type: 'ECHO', req_id: 5, data: {} }),
  ]));
  const a = await nextMessage();
  const b = await nextMessage();
  check('hai ban tin dinh lien', a.req_id === 4 && b.req_id === 5, [a, b]);

  socket.write(rawFrame('{khong phai json'));
  m = await nextMessage();
  check('JSON sai -> BAD_JSON', m.ok === false && m.error.code === 'BAD_JSON', m);

  socket.write(encodeFrame({ type: 'KHONG_CO', req_id: 6 }));
  m = await nextMessage();
  check('type la -> UNKNOWN_TYPE', m.error?.code === 'UNKNOWN_TYPE' && m.req_id === 6, m);

  socket.write(encodeFrame({ type: 'LOBBY_LIST', req_id: 7 }));
  m = await nextMessage();
  check('chua dang nhap -> NOT_LOGGED_IN', m.error?.code === 'NOT_LOGGED_IN', m);

  for (const text of ['{"type":"PING"} garbage', '{"type":"PING"}\0', '[]']) {
    socket.write(rawFrame(text));
    m = await nextMessage();
    check('tu choi JSON khong hop le: ' + JSON.stringify(text), m.error?.code === 'BAD_JSON', m);
  }

  const big = 'x'.repeat(60000);
  socket.write(rawFrame(JSON.stringify({ type: 'ECHO', data: { text: big } })));
  m = await nextMessage();
  check('payload 60 KB', m.data?.text === big, m.type);

  for (const length of [0, 65537]) {
    const header = Buffer.alloc(4);
    header.writeUInt32BE(length);
    m = await exchange(header);
    check('tu choi do dai ' + length, m.error?.code === 'MESSAGE_TOO_LARGE', m);
  }

  m = await exchange(encodeFrame({ type: 'PING', req_id: 80 }), true);
  check('gui FIN van nhan duoc phan hoi', m.type === 'PONG' && m.req_id === 80, m);

  const replies = await Promise.all(Array.from({ length: 100 }, (_, i) =>
    exchange(encodeFrame({ type: 'ECHO', req_id: i, data: { i } }))));
  check('100 client TCP dong thoi', replies.every((r, i) => r.req_id === i && r.data?.i === i), replies.length);

  console.log(`\n${passed}/${passed + failed} PASS`);
  socket.end();
  process.exit(failed === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error('Loi:', err.message);
  process.exit(1);
});
