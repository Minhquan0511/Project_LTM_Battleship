import { useState } from 'react';
import { icons } from '../assets';
import { logout, useSession } from '../net/session';
import { savePrefs, usePrefs, type Prefs } from '../prefs';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

const OPTIONS = [
  { id: 'sound', title: 'Hiệu ứng âm thanh', text: 'Âm thanh bắn trúng, bắn trượt và kết thúc trận.' },
  { id: 'music', title: 'Nhạc nền', text: 'Phát nhạc nhẹ trong lúc chiến đấu.' },
  { id: 'challenge', title: 'Lời thách đấu đến', text: 'Hiện thông báo khi có người mời bạn so tài. Khi tắt, lời mời được tự động từ chối.' },
  { id: 'ready', title: 'Trận đấu sẵn sàng', text: 'Báo khi máy chủ xác nhận đối thủ đã sẵn sàng.' },
  { id: 'connection', title: 'Trạng thái kết nối', text: 'Báo khi mất kết nối hoặc khôi phục kết nối.' },
] as const;

/** Màn Cài đặt, lưu trên máy (localStorage) khi bấm Áp dụng */
export function SettingsScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const user = useSession((s) => s.user);
  const saved = usePrefs();
  const [prefs, setPrefs] = useState<Prefs>(saved);
  const dirty = OPTIONS.some((o) => prefs[o.id] !== saved[o.id]);
  const [justSaved, setJustSaved] = useState(false);

  const apply = () => {
    savePrefs(prefs);
    setJustSaved(true);
  };

  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 26), ...type(16, 22), whiteSpace: 'pre' }}>
        {'TÀI KHOẢN  /  CÀI ĐẶT TRÊN THIẾT BỊ'}
      </p>
      <h1 className="abs" style={{ ...at(48, 64), ...type(36, 42, true) }}>
        Một chút tùy chỉnh trước khi ra khơi
      </h1>
      <p className="abs" style={{ ...at(48, 118), ...type(18, 24) }}>
        Chỉ áp dụng trong thiết bị này. Không thay đổi thiết lập trên máy chủ.
      </p>

      <nav className="v2-box" style={at(48, 180, 304, 610, { background: '#eae7ff' })} aria-label="Menu tài khoản">
        <span className="v2-avatar" style={at(22, 22, 61.2, 61.2, { borderRadius: 20.4, padding: 11.9 })}>
          <img src={icons.captain37} width={37.4} height={37.4} alt="" />
        </span>
        <span className="abs" style={{ ...at(102, 26), ...type(26, 32, true) }}>
          {live && user ? user.username : 'Minh Anh'}
        </span>
        <span className="abs" style={{ ...at(102, 68), ...type(16, 22) }}>
          Thiết lập trên thiết bị
        </span>
        <button type="button" className="v2-btn" style={at(18, 146, 264, 50, type(16, 22))} onClick={() => onNavigate(live ? 'challenges' : 'notifications')}>
          Thông báo
        </button>
        <button type="button" className="v2-btn" style={at(18, 212, 264, 50, { ...type(16, 22), background: '#ddf6f2' })} aria-current="page">
          Cài đặt
        </button>
        <button type="button" className="v2-btn" style={at(18, 278, 264, 50, { ...type(16, 22), background: '#ffe5df' })} onClick={() => (live ? logout() : onNavigate('login'))}>
          Đăng xuất
        </button>
        <p className="v2-wrap" style={{ ...at(22, 356, 256), ...type(16, 22) }}>
          Đăng xuất sẽ kết thúc phiên đăng nhập hiện tại.
        </p>
        <button type="button" className="v2-btn" style={at(18, 528, 264, 50, type(16, 22))} onClick={() => onNavigate('home2')}>
          Quay lại
        </button>
      </nav>

      <section className="v2-box" style={at(376, 180, 1016, 610, { background: '#fff' })}>
        <h2 className="abs" style={{ ...at(26, 20), ...type(30, 36, true) }}>
          {'Âm thanh & thông báo'}
        </h2>
        {OPTIONS.map((o, i) => (
          <div key={o.id} className="v2-row" style={at(22, 86 + i * 86, 968, 78, { background: i % 2 ? '#f0faff' : '#fff', borderRadius: 16 })}>
            <span className="abs" style={{ ...at(16, 10), ...type(22, 28, true) }}>
              {o.title}
            </span>
            <span className="abs" style={{ ...at(16, 44), ...type(16, 22) }}>
              {o.text}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={prefs[o.id]}
              aria-label={o.title}
              className="v2-btn v2-toggle"
              style={at(842, 16, 108, 46, { ...type(16, 22), borderRadius: 12, background: prefs[o.id] ? '#ddf6f2' : '#fff' })}
              onClick={() => {
                setPrefs((p) => ({ ...p, [o.id]: !p[o.id] }));
                setJustSaved(false);
              }}
            >
              {prefs[o.id] ? 'Bật  ●' : 'Tắt  ○'}
            </button>
          </div>
        ))}
        <p className="abs" style={{ ...at(26, 548), ...type(16, 22) }} aria-live="polite">
          {justSaved && !dirty ? 'Đã lưu thiết lập trên thiết bị này.' : 'Thay đổi chỉ được lưu cục bộ sau khi áp dụng.'}
        </p>
        <button type="button" className="v2-btn is-primary" style={at(592, 534, 392, 50, type(16, 22))} onClick={apply}>
          Áp dụng trên thiết bị này
        </button>
      </section>
    </div>
  );
}
