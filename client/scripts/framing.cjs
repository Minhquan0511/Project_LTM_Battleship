/**
 * framing.cjs - Đóng gói / tách bản tin "4 byte độ dài (big-endian) + JSON".
 *
 * Dùng cho các script kiểm thử (net-smoke-test, mock-flow-test) nói chuyện thẳng với server.
 * Phải khớp với server/src/net/framing.c và netc/src/conn.c.
 */
'use strict';

const FRAME_HEADER_SIZE = 4;
const MAX_PAYLOAD_SIZE = 64 * 1024; // giống MAX_PAYLOAD_SIZE bên server

/** Đóng gói một object thành Buffer để gửi qua socket */
function encodeFrame(obj) {
  const payload = Buffer.from(JSON.stringify(obj), 'utf8');
  if (payload.length === 0 || payload.length > MAX_PAYLOAD_SIZE) {
    throw new Error(`Ban tin qua lon: ${payload.length} byte`);
  }
  const header = Buffer.alloc(FRAME_HEADER_SIZE);
  header.writeUInt32BE(payload.length, 0); // network byte order = big-endian
  return Buffer.concat([header, payload]);
}

/**
 * Gom dữ liệu TCP và cắt ra từng bản tin hoàn chỉnh.
 *
 *   const decoder = new FrameDecoder();
 *   socket.on('data', (chunk) => {
 *     for (const msg of decoder.push(chunk)) { ... }
 *   });
 */
class FrameDecoder {
  constructor() {
    this.buffer = Buffer.alloc(0);
  }

  /** Thêm chunk mới, trả về mảng các object JSON đã tách được */
  push(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    const messages = [];

    while (this.buffer.length >= FRAME_HEADER_SIZE) {
      const payloadLen = this.buffer.readUInt32BE(0);
      if (payloadLen === 0 || payloadLen > MAX_PAYLOAD_SIZE) {
        throw new Error(`Do dai ban tin khong hop le: ${payloadLen}`);
      }
      const frameLen = FRAME_HEADER_SIZE + payloadLen;
      if (this.buffer.length < frameLen) {
        break; // chưa nhận đủ, chờ chunk tiếp theo
      }

      const text = this.buffer.subarray(FRAME_HEADER_SIZE, frameLen).toString('utf8');
      this.buffer = this.buffer.subarray(frameLen);
      try {
        messages.push(JSON.parse(text));
      } catch (err) {
        console.error('[framing] JSON tu server sai dinh dang:', text);
      }
    }
    return messages;
  }

  reset() {
    this.buffer = Buffer.alloc(0);
  }
}

module.exports = { encodeFrame, FrameDecoder, FRAME_HEADER_SIZE, MAX_PAYLOAD_SIZE };
