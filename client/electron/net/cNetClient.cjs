/**
 * cNetClient.cjs - Cầu nối giữa Electron main và chương trình mạng viết bằng C (netc/bin/bsnet).
 *
 * Toàn bộ phần mạng (socket TCP, select(), tách bản tin 4 byte + JSON, PING,
 * tự kết nối lại, AUTH_RESUME) nằm trong bsnet. File này chỉ:
 *   - chạy bsnet như một tiến trình con: bsnet <host> <port>
 *   - ghi bản tin cần gửi vào stdin của bsnet, mỗi bản tin một dòng JSON
 *   - đọc stdout của bsnet theo từng dòng và phát sự kiện cho main.cjs
 *
 * Sự kiện phát ra (giống bản cũ, main.cjs không phải đổi gì):
 *   'status'  ({ state: 'connecting'|'connected'|'disconnected', detail, host, port })
 *   'message' (object JSON từ server; PONG đã bị bsnet lọc bỏ)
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

  #emitStatus(state, detail = '') {
    this.connected = state === 'connected';
    this.emit('status', { state, detail, host: this.host, port: this.port });
  }

  #spawn() {
    const child = spawn(this.binPath, [this.host, String(this.port)], {
      stdio: ['pipe', 'pipe', 'inherit'], // stderr của bsnet in thẳng ra terminal
    });
    this.child = child;

    // Mỗi dòng stdout là một JSON: {"kind":"status",...} hoặc {"kind":"message","msg":{...}}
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
