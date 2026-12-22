/**
 * Cầu nối an toàn giữa React và Electron.
 * React chỉ gọi được các hàm trong window.battleship dưới đây,
 * không truy cập được socket hay Node.
 */
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('battleship', {
  platform: process.platform,

  /** Gửi bản tin lên server. Trả về Promise<boolean> (false nếu chưa kết nối). */
  send: (msg) => ipcRenderer.invoke('net:send', msg),

  /** Lấy trạng thái kết nối hiện tại */
  getStatus: () => ipcRenderer.invoke('net:get-status'),

  /** Đăng kí nhận bản tin từ server. Trả về hàm huỷ đăng kí. */
  onMessage: (callback) => {
    const listener = (_event, msg) => callback(msg);
    ipcRenderer.on('net:message', listener);
    return () => ipcRenderer.removeListener('net:message', listener);
  },

  /** Đăng kí nhận thay đổi trạng thái kết nối. Trả về hàm huỷ đăng kí. */
  onStatus: (callback) => {
    const listener = (_event, status) => callback(status);
    ipcRenderer.on('net:status', listener);
    return () => ipcRenderer.removeListener('net:status', listener);
  },
});
