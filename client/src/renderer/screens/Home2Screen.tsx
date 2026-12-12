import { useEffect, useMemo, useState } from 'react';
import { icons } from '../assets';
import { HeroShip } from '../components/HeroShip';
import type { LobbyPlayer, ServerPlayerState } from '../net/protocol';
import { challenge, refreshLobby, showToast, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './Home2Screen.css';

type Availability = 'online' | 'waiting' | 'playing' | 'offline';

const STATUS: Record<Availability, string> = {
  online: 'Online · Có thể thách đấu',
  waiting: 'Đang chờ · Chưa thể mời',
  playing: 'Đang thi đấu · Chưa thể mời',
  offline: 'Offline · Chưa thể mời',
};

/** Trạng thái trên server -> trạng thái hiển thị trong sảnh */
export function availabilityOf(state: ServerPlayerState): Availability {
  switch (state) {
    case 'ONLINE':
      return 'online';
    case 'IN_QUEUE':
    case 'CHALLENGING':
      return 'waiting';
    case 'OFFLINE':
      return 'offline';
    default:
      return 'playing';
  }
}

const MODES = [
  { title: 'Tìm trận ngẫu nhiên', desc: 'Ghép đối thủ đang sẵn sàng từ máy chủ.', action: 'Tìm trận ngay  →', tone: '#ddf6f2', icon: icons.modeQuick, to: 'matchmaking' },
  { title: 'Mời đối thủ', desc: 'Chọn một thuyền trưởng trong danh sách.', action: 'Chọn đối thủ  →', tone: '#fff3cf', icon: icons.modeFriends, to: 'players' },
  { title: 'Đấu với AI', desc: 'Luyện chiến thuật cùng đối thủ máy.', action: 'Bắt đầu đấu AI  →', tone: '#eae7ff', icon: icons.modeAi, to: 'ai-difficulty' },
] as const;

/**
 * "24 · Sảnh chính đầy đủ" và "66 · Về sảnh sau chiến thắng".
 */
export function Home2Screen({ onNavigate, afterWin = false, live = false }: { onNavigate: (s: Screen) => void; afterWin?: boolean; live?: boolean }) {
  const [query, setQuery] = useState('');
  const [sortDesc, setSortDesc] = useState(true);
  const user = useSession((s) => s.user);
  const lobby = useSession((s) => s.lobby);
  const inviteCount = useSession((s) => s.invites.length);

  useEffect(() => {
    if (live) refreshLobby();
  }, [live]);

  const players = useMemo(() => {
    const list: Array<{ name: string; elo: number; status: Availability; raw?: LobbyPlayer }> = live
      ? lobby
          .filter((p) => p.user_id !== user?.user_id)
          .map((p) => ({ name: p.username, elo: p.elo, status: availabilityOf(p.state), raw: p }))
          // người có thể thách đấu lên đầu, sau đó theo ELO
          .sort((a, b) => Number(b.status === 'online') - Number(a.status === 'online') || b.elo - a.elo)
      : [
          { name: 'Kraken', elo: afterWin ? 1296 : 1315, status: 'online' },
          { name: 'Cánh Buồm', elo: 1260, status: 'waiting' },
          { name: 'Hải Đăng', elo: 2980, status: 'playing' },
          { name: 'Mèo Biển', elo: 2760, status: 'offline' },
        ];
    const q = query.trim().toLowerCase();
    const filtered = list.filter((p) => p.name.toLowerCase().includes(q));
    // Thiết kế giữ người có thể thách đấu lên đầu; nút sắp xếp đảo thứ tự ELO cho các hàng còn lại
    // Khung danh sách chỉ đủ chỗ cho 4 hàng
    return (sortDesc ? filtered : [...filtered].reverse()).slice(0, 4);
  }, [afterWin, query, sortDesc, live, lobby, user]);

  const name = live && user ? user.username : 'Minh Anh';
  const openMode = (to: Screen) => {
    // Ghép trận ngẫu nhiên chưa có trong bảng tính năng của server
    if (live && to === 'matchmaking') showToast('Máy chủ chưa hỗ trợ ghép trận ngẫu nhiên. Hãy mời một đối thủ nhé!', 'info');
    else onNavigate(to);
  };

  return (
    <div className="canvas">
      <p className="abs h2-crumb" style={at(48, 24)}>
        {afterWin ? 'SẢNH CHÍNH  /  SẴN SÀNG RA KHƠI' : 'SẢNH CHÍNH  /  SẴN SÀNG RA KHƠI'}
      </p>
      <h1 className="abs display h2-title" style={at(48, 54)}>
        {afterWin ? `Thắng đẹp lắm, ${name}!` : `Chào ${name}, biển xanh đang đợi!`}
      </h1>
      <p className="abs h2-sub" style={at(48, 108)}>
        {afterWin
          ? 'BS2048 đã lưu  ·  +19 ELO  ·  Sẵn sàng cho chuyến ra khơi tiếp theo.'
          : `ELO ${live && user ? user.elo : 1240}  ·  Chọn cách chơi và bắt đầu cuộc so tài tiếp theo.`}
      </p>
      <HeroShip variant="mini" width={167.4} height={110.7} className="h2-art" />

      {MODES.map((m, i) => (
        <section key={m.title} className="h2-mode" style={at(48 + i * 456, 160, 432, 208, { background: m.tone })}>
          <span className="h2-mode__badge">
            <img src={m.icon} width={28} height={28} alt="" />
          </span>
          <h2 className="abs display h2-mode__title" style={at(88, 26)}>
            {m.title}
          </h2>
          <p className="abs h2-text" style={at(18, 92)}>
            {m.desc}
          </p>
          <button type="button" className="h2-btn" style={at(18, 140, 392, 44)} onClick={() => openMode(m.to)}>
            {m.action}
          </button>
        </section>
      ))}

      <section className="panel" style={at(48, 392, 1344, 414)}>
        <h2 className="abs display h2-list__title" style={at(22, 16)}>
          Tìm đối thủ đang online
        </h2>
        <p className="abs h2-text" style={at(932, 26)}>
          Cập nhật theo thời gian thực
        </p>
        <input
          className="h2-search"
          style={at(22, 72, 650, 48)}
          placeholder="Tìm theo tên người chơi…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm theo tên người chơi"
        />
        <button type="button" className="h2-btn" style={at(692, 74, 312, 44)} onClick={() => setSortDesc((v) => !v)}>
          {'Sắp xếp theo ELO  '}
          <span className="caret">{sortDesc ? '▾' : '▴'}</span>
        </button>
        <button type="button" className="h2-btn" style={at(1020, 74, 298, 44, { background: '#fff3cf' })} onClick={() => onNavigate('challenges')}>
          {`${live ? inviteCount : 3} lời mời đang chờ  →`}
        </button>
        {players.map((p, i) => (
          <div key={p.name} className="h2-row" style={at(22, 142 + i * 64, 1296, 58, { background: i % 2 ? '#f0faff' : '#ffffff' })}>
            <span className="h2-avatar" style={at(10, 11)}>
              <img src={icons.captain} width={22} height={22} alt="" />
            </span>
            <span className="abs display h2-row__name" style={at(62, 17)}>
              {p.name}
            </span>
            <span className="abs h2-text" style={at(332, 18)}>
              ELO {p.elo}
            </span>
            <span className="abs h2-text" style={at(530, 18)}>
              {STATUS[p.status]}
            </span>
            {p.status === 'online' ? (
              <button
                type="button"
                className="h2-btn"
                style={at(1050, 7, 230, 44, { background: '#ffd85a' })}
                onClick={() => (p.raw ? challenge(p.raw) : onNavigate('challenge-sent'))}
              >
                Thách đấu {p.name}
              </button>
            ) : (
              <button type="button" className="h2-btn is-disabled" style={at(1050, 7, 230, 44)} disabled>
                Không khả dụng
              </button>
            )}
          </div>
        ))}
        {live && players.length === 0 && (
          <p className="abs h2-text" style={at(22, 160)}>
            {query ? `Không tìm thấy thuyền trưởng “${query}”.` : 'Chưa có thuyền trưởng nào khác online. Mở thêm một cửa sổ app để thử nhé!'}
          </p>
        )}
      </section>
    </div>
  );
}
