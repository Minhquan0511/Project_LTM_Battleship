/**
 * main.cjs - Electron main process.
 *
 * Giữ TcpClient và làm cầu nối giữa React (renderer) và socket:
 *   renderer --ipc 'net:send'--> main --TCP--> server
 *   server --TCP--> main --ipc 'net:message'--> renderer
 *
 * Địa chỉ server: biến môi trường BATTLESHIP_HOST / BATTLESHIP_PORT
 * (mặc định 127.0.0.1:5500).
 */
'use strict';

const path = require('node:path');
const { app, BrowserWindow, ipcMain } = require('electron');
const { TcpClient } = require('./net/tcpClient.cjs');

const SERVER_HOST = process.env.BATTLESHIP_HOST || '127.0.0.1';
const SERVER_PORT = Number(process.env.BATTLESHIP_PORT || 5500);
const DEV_URL = 'http://127.0.0.1:5173';
const isDev = process.argv.includes('--dev');

let mainWindow = null;
let tcp = null;
let lastStatus = { state: 'disconnected', detail: '' };

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    title: 'Battleship Online',
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, // React không truy cập được Node/Electron trực tiếp
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (isDev) {
    mainWindow.loadURL(DEV_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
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
  tcp = new TcpClient(SERVER_HOST, SERVER_PORT);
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
