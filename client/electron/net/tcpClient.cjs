/**
 * tcpClient.cjs - Giữ kết nối TCP tới server C (chạy trong Electron main process).
 *
 * Nhiệm vụ:
 *   - kết nối, tự kết nối lại khi mất mạng (chờ tăng dần 1s, 2s, 4s ... tối đa 10s)
 *   - PING mỗi 5 giây; quá 15 giây không nhận được gì -> coi như mất kết nối
 *   - giữ session_id sau khi đăng nhập; kết nối lại thì tự gửi AUTH_RESUME (mục 19)
 *
 * Sự kiện phát ra:
 *   'status'  ({ state: 'connecting'|'connected'|'disconnected', detail })
 *   'message' (object JSON từ server; PONG không được chuyển lên)
 */
'use strict';

const net = require('node:net');
const { EventEmitter } = require('node:events');
const { encodeFrame, FrameDecoder } = require('./framing.cjs');

const PING_INTERVAL_MS = 5000;
const DEAD_AFTER_MS = 15000;
const RECONNECT_MIN_MS = 1000;
const RECONNECT_MAX_MS = 10000;

class TcpClient extends EventEmitter {
  constructor(host, port) {
    super();
    this.host = host;
    this.port = port;
    this.socket = null;
    this.decoder = new FrameDecoder();
    this.connected = false;
    this.manualClose = false;
    this.reconnectDelay = RECONNECT_MIN_MS;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.lastRecvAt = 0;
    this.sessionId = null; // được đặt khi AUTH_LOGIN thành công
    this.internalReqId = 1_000_000; // req_id cho bản tin do main tự gửi (PING, RESUME)
  }

  connect() {
    this.manualClose = false;
    this.#openSocket();
  }

  /** Đóng hẳn (khi thoát app) - không tự kết nối lại */
  close() {
    this.manualClose = true;
    clearTimeout(this.reconnectTimer);
    this.#stopPing();
    if (this.socket) this.socket.destroy();
  }

  /** Gửi một bản tin. Trả về false nếu chưa kết nối. */
  send(msg) {
    if (!this.connected) return false;
    try {
      this.socket.write(encodeFrame(msg));
      return true;
    } catch (err) {
      console.error('[tcp] gui that bai:', err.message);
      return false;
    }
  }

  #setStatus(state, detail = '') {
    this.emit('status', { state, detail, host: this.host, port: this.port });
  }

  #openSocket() {
    this.decoder.reset();
    this.#setStatus('connecting');

    const socket = net.createConnection({ host: this.host, port: this.port });
    this.socket = socket;
    socket.setNoDelay(true); // gửi ngay, không gom gói (game theo lượt cần phản hồi nhanh)

    socket.on('connect', () => {
      this.connected = true;
      this.reconnectDelay = RECONNECT_MIN_MS;
      this.lastRecvAt = Date.now();
      this.#setStatus('connected');
      this.#startPing();

      // Đã đăng nhập trước đó -> xin khôi phục phiên (mục 19)
      if (this.sessionId) {
        this.send({
          type: 'AUTH_RESUME',
          req_id: this.internalReqId++,
          data: { session_id: this.sessionId },
        });
      }
    });

    socket.on('data', (chunk) => {
      this.lastRecvAt = Date.now();
      let messages;
      try {
        messages = this.decoder.push(chunk);
      } catch (err) {
        console.error('[tcp] loi tach ban tin:', err.message);
        socket.destroy();
        return;
      }
      for (const msg of messages) this.#onMessage(msg);
    });

    socket.on('error', (err) => {
      // 'close' sẽ được gọi ngay sau, xử lí kết nối lại ở đó
      this.#setStatus('disconnected', err.code || err.message);
    });

    socket.on('close', () => {
      const wasConnected = this.connected;
      this.connected = false;
      this.#stopPing();
      if (wasConnected) this.#setStatus('disconnected', 'mat ket noi');
      if (!this.manualClose) this.#scheduleReconnect();
    });
  }

  #onMessage(msg) {
    if (msg.type === 'PONG') return; // chỉ dùng để giữ kết nối

    // Ghi nhớ / xoá session_id để kết nối lại được
    if (msg.type === 'AUTH_LOGIN' && msg.ok && msg.data?.session_id) {
      this.sessionId = msg.data.session_id;
    } else if (msg.type === 'AUTH_LOGOUT' && msg.ok) {
      this.sessionId = null;
    } else if (msg.type === 'AUTH_RESUME' && !msg.ok) {
      this.sessionId = null; // phiên đã hết hạn -> phải đăng nhập lại
    }

    this.emit('message', msg);
  }

  #scheduleReconnect() {
    clearTimeout(this.reconnectTimer);
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, RECONNECT_MAX_MS);
    this.#setStatus('disconnected', `thu lai sau ${Math.round(delay / 1000)}s`);
    this.reconnectTimer = setTimeout(() => this.#openSocket(), delay);
  }

  #startPing() {
    this.#stopPing();
    this.pingTimer = setInterval(() => {
      if (Date.now() - this.lastRecvAt > DEAD_AFTER_MS) {
        console.warn('[tcp] khong nhan duoc gi qua lau, dong socket');
        this.socket.destroy(); // -> 'close' -> kết nối lại
        return;
      }
      this.send({ type: 'PING', req_id: this.internalReqId++ });
    }, PING_INTERVAL_MS);
  }

  #stopPing() {
    clearInterval(this.pingTimer);
    this.pingTimer = null;
  }
}

module.exports = { TcpClient };
