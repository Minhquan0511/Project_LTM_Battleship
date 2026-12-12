import './Footer.css';

export function Footer({ onlineCount = 1284, soundOn = true }: { onlineCount?: number; soundOn?: boolean }) {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <span className="footer__brand">BATTLESHIP ONLINE</span>
        <span className="footer__muted">Ra khơi vui vẻ, chơi đẹp mỗi ngày!</span>
        <span className="footer__online">{`●  ${onlineCount.toLocaleString('vi-VN')} thuyền trưởng trực tuyến`}</span>
        <button type="button" className="footer__link">
          Hướng dẫn
        </button>
        <button type="button" className="footer__link">
          Âm thanh: {soundOn ? 'Bật' : 'Tắt'}
        </button>
      </div>
    </footer>
  );
}
