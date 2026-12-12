/**
 * preload.cjs - Cầu nối an toàn giữa React và Electron main.
 *
 * React chỉ thấy window.battleship với các hàm dưới đây,
 * không thấy socket, không thấy Node. Kiểu dữ liệu: src/renderer/net/bridge.ts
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
