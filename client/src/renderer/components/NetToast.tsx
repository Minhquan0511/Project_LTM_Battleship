import { useSession } from '../net/session';
import { usePrefs } from '../prefs';
import './NetToast.css';

/**
 * Thông báo nổi góc dưới (lỗi / thông tin từ máy chủ) và dải báo mất kết nối.
 * Không có trong Figma; dùng màu và bo góc từ tokens.css cho đồng bộ.
 */
export function NetToast() {
  const toast = useSession((s) => s.toast);
  const net = useSession((s) => s.net);
  const hasServer = useSession((s) => s.hasServer);
  const inBattle = useSession((s) => !!s.match?.started && !s.match.result);

  const notify = usePrefs((p) => p.connection);

  // Trong trận đã có lớp phủ "Mất kết nối" riêng
  const showBanner = notify && hasServer && net.state !== 'connected' && !inBattle;

  return (
    <>
      {showBanner && (
        <div className="net-banner" role="status">
          {net.state === 'connecting' ? 'Đang kết nối tới máy chủ…' : `Mất kết nối máy chủ${net.detail ? ` · ${net.detail}` : ''}`}
        </div>
      )}
      {toast && (
        <div className={`net-toast is-${toast.kind}`} role="alert">
          {toast.text}
        </div>
      )}
    </>
  );
}
