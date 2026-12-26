/**
 * Tiến trình chính của Electron: mở cửa sổ, chạy chương trình mạng bsnet (viết bằng C)
 * và chuyển bản tin giữa giao diện với server:
 *   renderer --'net:send'--> main --stdin--> bsnet --TCP--> server
 *   server --TCP--> bsnet --stdout--> main --'net:message'--> renderer
 *
 * Địa chỉ server lấy từ biến môi trường BATTLESHIP_HOST / BATTLESHIP_PORT
 * (mặc định 127.0.0.1:5500).
 */
'use strict';

const path = require('node:path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { CNetClient } = require('./net/cNetClient.cjs');

// Kích thước theo thiết kế Figma: 1440 × 1000
const DESIGN_WIDTH = 1440;
const DESIGN_HEIGHT = 1000;

const SERVER_HOST = process.env.BATTLESHIP_HOST || '127.0.0.1';
const SERVER_PORT = Number(process.env.BATTLESHIP_PORT || 5500);

// Chạy trong WSL: tắt tăng tốc đồ hoạ, nếu không cửa sổ có thể trắng hoặc không hiện
// (WSLg báo [WARN:COPY MODE]). Phải gọi trước khi app sẵn sàng.
if (process.env.WSL_DISTRO_NAME) {
  app.disableHardwareAcceleration();
}

let mainWindow = null;
let tcp = null;
let lastStatus = { state: 'disconnected', detail: '', host: SERVER_HOST, port: SERVER_PORT };

function createWindow() {
  mainWindow = new BrowserWindow({
    width: DESIGN_WIDTH,
    height: DESIGN_HEIGHT,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#f0faff',
    title: 'Battleship Online',
    useContentSize: true,
    autoHideMenuBar: true, // ẩn thanh menu File / Edit / View… (bấm Alt để hiện), vẫn giữ phím tắt Ctrl+R, Ctrl+Shift+I
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, // React không truy cập được Node/Electron trực tiếp
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Mở liên kết ngoài bằng trình duyệt mặc định, không mở cửa sổ mới trong app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/** Gửi sự kiện sang renderer nếu cửa sổ còn mở */
function toRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function setupNetwork() {
  tcp = new CNetClient(SERVER_HOST, SERVER_PORT);
  tcp.on('status', (status) => {
    lastStatus = status;
    toRenderer('net:status', status);
  });
  tcp.on('message', (msg) => toRenderer('net:message', msg));
  tcp.connect();

  // renderer gửi bản tin lên server
  ipcMain.handle('net:send', (_event, msg) => {
    if (!msg || typeof msg.type !== 'string') return false;
    return tcp.send(msg);
  });

  // renderer hỏi trạng thái hiện tại (khi vừa tải xong trang)
  ipcMain.handle('net:get-status', () => lastStatus);
}

app.whenReady().then(() => {
  setupNetwork();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (tcp) tcp.close();
  if (process.platform !== 'darwin') app.quit();
});
