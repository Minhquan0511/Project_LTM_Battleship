import './FooterV2.css';

/** Chân trang phiên bản 2: chữ 16px, đường phân cách 2px. */
export function FooterV2({ status = 'Kết nối máy chủ ổn định' }: { status?: string }) {
  return (
    <footer className="footer2">
      <span className="footer2__brand">BATTLESHIP ONLINE</span>
      <span className="footer2__tagline">Ra khơi vui vẻ, chơi đẹp mỗi ngày!</span>
      <span className="footer2__status">{status}</span>
    </footer>
  );
}
