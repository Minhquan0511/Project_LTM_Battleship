/**
 * Cầu nối giữa Electron và chương trình mạng bsnet (viết bằng C).
 *
 * Chạy bsnet như một tiến trình con, ghi bản tin cần gửi vào stdin của nó
 * (mỗi dòng một JSON) và đọc bản tin nhận được từ stdout.
 *
 * Sự kiện phát ra:
 *   'status'  ({ state: 'connecting'|'connected'|'disconnected', detail, host, port, ping })
 *             ping = thời gian phản hồi (ms), chưa đo được thì không có
 *   'message' (object JSON từ server)
 *
 * Đường dẫn bsnet: biến môi trường BATTLESHIP_NETC, mặc định client/netc/bin/bsnet.
 */
'use strict';

const path = require('node:path');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');

const DEFAULT_BIN = path.join(__dirname, '..', '..', 'netc', 'bin', 'bsnet');
const RESTART_DELAY_MS = 1000;

class CNetClient extends EventEmitter {
  constructor(host, port, binPath = process.env.BATTLESHIP_NETC || DEFAULT_BIN) {
    super();
    this.host = host;
    this.port = port;
    this.binPath = binPath;
    this.child = null;
    this.connected = false;
    this.closing = false;
    this.restartTimer = null;
  }

  connect() {
    this.closing = false;
    this.#spawn();
  }

  /** Thoát app: đóng stdin, bsnet tự đóng socket và kết thúc */
  close() {
    this.closing = true;
    clearTimeout(this.restartTimer);
    if (this.child) this.child.stdin.end();
  }

  /** Gửi một bản tin. Trả về false nếu chưa kết nối tới server. */
  send(msg) {
    if (!this.connected || !this.child) return false;
    this.child.stdin.write(JSON.stringify(msg) + '\n');
    return true;
  }

  #emitStatus(state, detail = '', ping = undefined) {
    this.connected = state === 'connected';
    this.emit('status', { state, detail, host: this.host, port: this.port, ping });
  }

  #spawn() {
    const child = spawn(this.binPath, [this.host, String(this.port)], {
      stdio: ['pipe', 'pipe', 'inherit'], // stderr của bsnet in thẳng ra terminal
    });
    this.child = child;

    // Mỗi dòng stdout là một JSON: {"kind":"status",...} {"kind":"message","msg":{...}} hoặc {"kind":"ping","ms":24}
    readline.createInterface({ input: child.stdout }).on('line', (line) => {
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        console.error('[netc] dong khong phai JSON:', line);
        return;
      }
      if (obj.kind === 'status') {
        this.#emitStatus(obj.state, obj.detail);
      } else if (obj.kind === 'ping') {
        this.#emitStatus('connected', '', obj.ms);
      } else if (obj.kind === 'message') {
        this.emit('message', obj.msg);
      }
    });

    child.stdin.on('error', () => {}); // bsnet đã thoát, lỗi ghi được xử lí ở 'exit'

    child.on('error', (err) => {
      // Thường là chưa build bsnet (ENOENT)
      this.#emitStatus('disconnected', `khong chay duoc bsnet (${err.code}): cd client/netc && make`);
    });

    child.on('exit', () => {
      this.child = null;
      if (this.closing) return;
      // bsnet dừng bất thường -> chạy lại
      this.#emitStatus('disconnected', 'tien trinh mang dung, chay lai sau 1s');
      this.restartTimer = setTimeout(() => this.#spawn(), RESTART_DELAY_MS);
    });
  }
}

module.exports = { CNetClient };
