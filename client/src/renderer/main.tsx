import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Font đóng gói cục bộ (chạy offline trong Electron), đủ bộ ký tự tiếng Việt
import '@fontsource/baloo-2/800.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './styles/global.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
