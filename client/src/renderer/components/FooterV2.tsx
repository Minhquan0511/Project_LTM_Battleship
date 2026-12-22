import { NetLabel } from './NetLabel';
import './FooterV2.css';

/** Chân trang chữ 16px, đường phân cách 2px */
export function FooterV2({ status = 'Kết nối máy chủ ổn định', ping, off }: { status?: string; ping?: number; off?: boolean }) {
  return (
    <footer className="footer2">
      <span className="footer2__brand">BATTLESHIP ONLINE</span>
      <span className="footer2__tagline">Ra khơi vui vẻ, chơi đẹp mỗi ngày!</span>
      <span className="footer2__status">
        <NetLabel text={status} ping={ping} off={off} />
      </span>
    </footer>
  );
}
