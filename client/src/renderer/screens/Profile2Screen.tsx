import { useEffect } from 'react';
import { icons } from '../assets';
import { STATS } from '../data/history';
import { fetchProfile, logout, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

const BAR = 904;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

/** "54 · Hồ sơ người chơi" - đã đăng nhập thì lấy số liệu từ ACCOUNT_GET_PROFILE */
export function Profile2Screen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const user = useSession((s) => s.user);
  const profile = useSession((s) => s.profile);
  useEffect(() => {
    if (live) fetchProfile();
  }, [live]);

  const real = live && user;
  const wins = real ? (profile?.wins ?? 0) : STATS.wins;
  const losses = real ? (profile?.losses ?? 0) : STATS.losses;
  const total = real ? wins + losses : STATS.total;
  const elo = real ? user.elo : STATS.elo;
  const name = real ? user.username : 'Minh Anh';
  const login = real ? user.username : 'minhanh';
  const rank = real ? (profile?.rank ? `#${profile.rank}` : '—') : '#42';
  const winShare = total > 0 ? wins / total : 0.5;
  const TILES = [
    { value: String(total), label: 'Tổng trận', tone: '#eae5ff' },
    { value: String(wins), label: 'Trận thắng', tone: '#ddf6f2' },
    { value: String(losses), label: 'Trận thua', tone: '#ffe9e1' },
    { value: real ? (total ? pct(winShare) : '—') : '61.8%', label: 'Tỉ lệ thắng', tone: '#fff3cf' },
  ];
  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 28), ...type(11, 15), color: '#4d6d80' }}>
        TÀI KHOẢN / HỒ SƠ
      </p>
      <h1 className="abs" style={{ ...at(48, 46), ...type(36, 49, true) }}>
        Nhật ký của một thuyền trưởng
      </h1>
      <p className="abs" style={{ ...at(48, 98), ...type(15, 20, false, 400), color: '#4d6d80' }}>
        Thông tin tài khoản và thành tích của bạn trên biển xanh.
      </p>

      <section className="v2-box" style={at(48, 136, 368, 680, { background: '#ddf6f2' })}>
        <span className="v2-box" style={at(122, 26, 120, 120, { background: '#fff', borderRadius: 30 })}>
          <img src={icons.crownSilver80} width={80} height={80} alt="" style={at(18, 18)} />
        </span>
        <span className="abs v2-center" style={{ ...at(0, 168, 364), ...type(32, 43, true) }}>
          {name}
        </span>
        <span className="abs v2-center" style={{ ...at(0, 216, 364), ...type(16, 22), color: '#4d6d80' }}>
          @{login}
        </span>
        <span className="abs v2-center" style={{ ...at(122, 254, 120, 32), ...type(14, 19), background: '#fff', borderRadius: 16, paddingTop: 6, whiteSpace: 'pre' }}>
          {'●  Online'}
        </span>
        <div className="v2-box v2-center" style={at(22, 312, 320, 104, { background: '#fff' })}>
          <span className="abs" style={{ ...at(0, 8, 316), ...type(36, 49, true) }}>
            {elo}
          </span>
          <span className="abs" style={{ ...at(0, 63, 316), ...type(12, 16) }}>
            ELO HIỆN TẠI
          </span>
        </div>
        <button type="button" className="v2-box" style={at(22, 436, 320, 76, { background: '#fff3cf', textAlign: 'left' })} onClick={() => onNavigate('global-ranking')}>
          <span className="abs" style={{ ...at(16, 13), ...type(11, 15) }}>
            HẠNG TOÀN CẦU
          </span>
          <span className="abs" style={{ ...at(220, 12), ...type(29, 39, true) }}>
            {rank}
          </span>
        </button>
        <span className="abs v2-center" style={{ ...at(0, 534, 364), ...type(14, 19, false, 400), color: '#4d6d80' }}>
          {real ? 'Thuyền trưởng Battleship Online' : 'Thành viên từ 17/10/2026'}
        </span>
        <button type="button" className="v2-btn" style={at(22, 580, 154, 44, { ...type(15, 20), borderRadius: 12 })} onClick={() => onNavigate('history2')}>
          Lịch sử đấu
        </button>
        <button type="button" className="v2-btn" style={at(188, 580, 154, 44, { ...type(15, 20), borderRadius: 12 })} onClick={() => onNavigate('settings')}>
          Cài đặt
        </button>
      </section>

      <section className="v2-box" style={at(440, 136, 952, 196, { background: '#fff' })}>
        <h2 className="abs" style={{ ...at(22, 16), ...type(25, 34, true) }}>
          Thông tin tài khoản
        </h2>
        <span className="abs" style={{ ...at(22, 70), ...type(11, 15), color: '#4d6d80' }}>
          TÊN ĐĂNG NHẬP
        </span>
        <span className="abs" style={{ ...at(22, 92), ...type(20, 27) }}>
          {login}
        </span>
        <span className="abs" style={{ ...at(490, 70), ...type(11, 15), color: '#4d6d80' }}>
          TÊN HIỂN THỊ
        </span>
        <span className="abs" style={{ ...at(490, 92), ...type(20, 27) }}>
          {name}
        </span>
        <span className="abs" style={{ ...at(22, 148), ...type(13, 18, false, 400), color: '#4d6d80' }}>
          Chỉnh sửa hồ sơ chỉ khả dụng khi máy chủ hỗ trợ
        </span>
      </section>

      {TILES.map((t, i) => (
        <div key={t.label} className="v2-box v2-center" style={at(440 + i * 244, 352, 220, 116, { background: t.tone })}>
          <span className="abs" style={{ ...at(0, 13, 216), ...type(32, 43, true) }}>
            {t.value}
          </span>
          <span className="abs" style={{ ...at(0, 70, 216), ...type(14, 19) }}>
            {t.label}
          </span>
        </div>
      ))}

      <section className="v2-box" style={at(440, 488, 952, 208, { background: '#fff' })}>
        <h2 className="abs" style={{ ...at(22, 16), ...type(25, 34, true) }}>
          Thành tích thi đấu
        </h2>
        <span className="abs" style={{ ...at(22, 57), ...type(14, 19, false, 400), color: '#4d6d80' }}>
          {total} trận đã chơi
        </span>
        <div
          className="v2-box"
          style={at(22, 98, BAR, 40, { borderRadius: 12 })}
          role="img"
          aria-label={`Thắng ${wins} trận, thua ${losses} trận`}
        >
          <span style={at(-2, -2, BAR * winShare - 3.65, 40, { background: '#64ccbb' })} />
          <span style={at(BAR * winShare - 5.65, -2, BAR * (1 - winShare) + 3.65, 40, { background: '#d8c9fa' })} />
        </div>
        <span className="abs" style={{ ...at(22, 156), ...type(15, 20) }}>
          Thắng · {wins} trận ({real ? (total ? pct(winShare) : '—') : '61.8%'})
        </span>
        <span className="abs" style={{ ...at(486, 156, 440), ...type(15, 20), textAlign: 'right' }}>
          Thua · {losses} trận ({real ? (total ? pct(1 - winShare) : '—') : '38.2%'})
        </span>
      </section>

      <section className="v2-box" style={at(440, 716, 952, 100, { background: '#fff3cf' })}>
        <h2 className="abs" style={{ ...at(22, 13), ...type(23, 31, true) }}>
          Kết thúc chuyến đi hôm nay?
        </h2>
        <span className="abs" style={{ ...at(22, 56), ...type(14, 19, false, 400), color: '#4d6d80' }}>
          Hẹn gặp lại thuyền trưởng trong trận đấu tiếp theo!
        </span>
        <button type="button" className="v2-btn" style={at(742, 26, 184, 44, { ...type(15, 20), borderRadius: 12 })} onClick={() => (live ? logout() : onNavigate('login'))}>
          Đăng xuất
        </button>
      </section>
    </div>
  );
}
