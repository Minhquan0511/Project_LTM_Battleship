import { savePrefs, usePrefs } from '../prefs';
import './Footer.css';

/** onlineCount: null = chưa biết (chưa đăng nhập), không hiện */
export function Footer({ onlineCount = 1284 }: { onlineCount?: number | null }) {
  const prefs = usePrefs();
  const soundOn = prefs.sound || prefs.music;
  return (
    <footer className="footer">
      <div className="footer__inner">
        <span className="footer__brand">BATTLESHIP ONLINE</span>
        <span className="footer__muted">Ra khơi vui vẻ, chơi đẹp mỗi ngày!</span>
        <span className="footer__online">{onlineCount !== null && `●  ${onlineCount.toLocaleString('vi-VN')} thuyền trưởng trực tuyến`}</span>
        <button type="button" className="footer__link">
          Hướng dẫn
        </button>
        <button type="button" className="footer__link" onClick={() => savePrefs({ ...prefs, sound: !soundOn, music: !soundOn })}>
          Âm thanh: {soundOn ? 'Bật' : 'Tắt'}
        </button>
      </div>
    </footer>
  );
}
