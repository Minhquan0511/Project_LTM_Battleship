import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// CSP chặt chỉ cho bản build: bản dev cần script inline của Vite/React Refresh.
const productionCsp = (): Plugin => ({
  name: 'production-csp',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'self'; script-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; " +
          // cho phép cầu nối WebSocket tới mock server khi chạy bản build trên trình duyệt (?ws=...)
          "connect-src 'self' ws://127.0.0.1:* ws://localhost:*",
      },
      injectTo: 'head-prepend',
    },
  ],
});

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  plugins: [react(), productionCsp()],
  server: { port: 5173, strictPort: true },
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
  },
});
