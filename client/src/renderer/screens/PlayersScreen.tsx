import { useEffect, useMemo, useState } from 'react';
import { Button } from '../components/Button';
import { icons } from '../assets';
import { fmt, ONLINE_PLAYERS, ONLINE_TOTAL, type OnlinePlayer, type PlayerStatus } from '../data/players';
import type { LobbyPlayer, ServerPlayerState } from '../net/protocol';
import { challenge, refreshLobby, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './PlayersScreen.css';

const STATUS: Record<PlayerStatus, { label: string; sub: string }> = {
  ready: { label: 'Sẵn sàng', sub: 'Có thể nhận thách đấu' },
  waiting: { label: 'Đang mời', sub: 'Đang chờ đối thủ trả lời' },
  finding: { label: 'Đang tìm trận', sub: 'Đang chờ ghép ngẫu nhiên' },
  playing: { label: 'Đang đấu', sub: 'Đang bận trong trận' },
  placing: { label: 'Đang xếp tàu', sub: 'Đang bận trong trận' },
};

const statusOf = (state: ServerPlayerState): PlayerStatus =>
  state === 'ONLINE' ? 'ready' : state === 'CHALLENGING' ? 'waiting' : state === 'IN_QUEUE' ? 'finding' : state === 'PLACING_SHIPS' ? 'placing' : 'playing';

/** Màu huy hiệu và biểu tượng xoay vòng cho người chơi thật */
const BADGES = [
  { badge: '#def6f3', icon: icons.fleetCrown },
  { badge: '#fff1ce', icon: icons.fleetStar },
  { badge: '#eae7ff', icon: icons.fleetAnchor },
  { badge: '#e4f1fe', icon: icons.fleetCrown },
  { badge: '#ffe6db', icon: icons.fleetStar },
];

/** Màn Người chơi trực tuyến */
export function PlayersScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const [query, setQuery] = useState('');
  const user = useSession((s) => s.user);
  const lobby = useSession((s) => s.lobby);
  const inviteCount = useSession((s) => s.invites.length);

  useEffect(() => {
    if (live) refreshLobby();
  }, [live]);

  const source: Array<OnlinePlayer & { raw?: LobbyPlayer }> = useMemo(
    () =>
      live
        ? lobby
            .filter((p) => p.user_id !== user?.user_id)
            .sort((a, b) => Number(b.state === 'ONLINE') - Number(a.state === 'ONLINE') || b.elo - a.elo)
            .map((p, i) => ({
              name: p.username,
              elo: p.elo,
              status: statusOf(p.state),
              ...BADGES[i % BADGES.length],
              raw: p,
            }))
        : ONLINE_PLAYERS,
    [live, lobby, user],
  );
  const list = useMemo(
    () => source.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase())),
    [source, query],
  );
  const total = live ? source.length : ONLINE_TOTAL;
  const pickChallenge = (p: (typeof source)[number]) => (p.raw ? challenge(p.raw) : onNavigate('challenge-sent'));

  return (
    <div className="canvas">
      <header className="page-header" style={at(48, 0)}>
        <p className="eyebrow">{'SẢNH CHƠI  /  NGƯỜI CHƠI'}</p>
        <h1 className="display page-header__title">Thuyền trưởng nào muốn so tài?</h1>
        <p className="page-header__subtitle">Xem trạng thái, so điểm ELO và gửi lời thách đấu trực tiếp.</p>
      </header>
      <Button variant="secondary" width={232} height={44} radius={12} fontSize={14} style={at(1160, 50)} onClick={() => onNavigate('challenges')}>
        {`Lời mời đến  ·  ${live ? inviteCount : 3}`}
      </Button>

      <div className="players-tabs" style={at(48, 143, 960, 58)}>
        <span className="players-tabs__active" style={at(6, 6, 158, 42)}>
          Người chơi ({total})
        </span>
        {!live && (
          <button type="button" className="abs players-tabs__tab" style={at(196, 18)} onClick={() => onNavigate('lobby')}>
            Phòng chơi
          </button>
        )}
        <input
          className="players-tabs__search"
          style={at(545, 7, 400, 40)}
          placeholder="Tìm theo tên thuyền trưởng…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Tìm theo tên thuyền trưởng"
        />
      </div>

      <section className="panel players-list" style={at(48, 225, 960, 516)}>
        <span className="abs players-list__head" style={at(22, 20)}>
          THUYỀN TRƯỞNG
        </span>
        <span className="abs players-list__head" style={at(423, 20)}>
          ELO
        </span>
        <span className="abs players-list__head" style={at(531, 20)}>
          TRẠNG THÁI
        </span>
        <ol className="players-list__rows" style={at(10, 58, 940, 440)}>
          {list.map((p, i) => {
            const ready = p.status === 'ready';
            return (
              <li key={p.raw?.user_id ?? p.name} className={`players-row${i % 2 === 0 ? ' is-striped' : ''}`}>
                <span className="players-row__badge" style={{ background: p.badge }}>
                  <img src={p.icon} width={24} height={24} alt="" />
                </span>
                <span className="abs players-row__name" style={at(74, 14)}>
                  {p.name}
                </span>
                <span className="abs players-row__sub" style={at(74, 41)}>
                  {STATUS[p.status].sub}
                </span>
                <span className="abs players-row__elo" style={at(413, 25)}>
                  {fmt(p.elo)}
                </span>
                <span className={`players-row__status${ready ? ' is-ready' : ''}`} style={at(517, 21, 142, 30)}>
                  {STATUS[p.status].label}
                </span>
                {ready ? (
                  <Button variant="primary" width={182} height={44} radius={12} fontSize={14} style={at(742, 14)} onClick={() => pickChallenge(p)}>
                    Thách đấu
                  </Button>
                ) : (
                  <button type="button" className="players-row__busy" style={at(742, 14, 182, 44)} disabled>
                    Đang bận
                  </button>
                )}
              </li>
            );
          })}
          {list.length === 0 && (
            <li className="players-list__empty">
              {query ? `Không tìm thấy thuyền trưởng “${query}”.` : 'Chưa có thuyền trưởng nào khác online.'}
            </li>
          )}
        </ol>
      </section>
      <p className="abs players-live" style={at(50, 771)}>
        {'●  Danh sách tự cập nhật khi người chơi đổi trạng thái.'}
      </p>

      <aside className="players-me" style={at(1040, 143, 352, 232)}>
        <h2 className="abs display" style={at(22, 18, undefined, undefined, { fontSize: 27 })}>
          Bạn đã sẵn sàng!
        </h2>
        <span className="abs players-me__who" style={at(22, 72)}>
          {live && user ? user.username : 'Minh Anh · Bạc II'}
        </span>
        <span className="abs display" style={at(22, 107, undefined, undefined, { fontSize: 28 })}>
          {live && user ? `${fmt(user.elo)} ELO` : '1.240 ELO'}
        </span>
        <span className="abs players-me__online" style={at(22, 171)}>
          {'●  Online · Có thể nhận lời mời'}
        </span>
      </aside>

      <aside className="players-random" style={at(1040, 399, 352, 220)}>
        <h2 className="abs display" style={at(22, 18, undefined, undefined, { fontSize: 25 })}>
          Để biển chọn đối thủ
        </h2>
        <p className="abs players-random__text" style={at(22, 77)}>
          Ghép với người cũng đang tìm trận.
          <br />
          Có thể hủy trước khi ghép thành công.
        </p>
        <Button variant="primary" width={304} height={44} radius={12} fontSize={14} style={at(22, 147)} onClick={() => onNavigate('matchmaking')}>
          {'Tìm trận ngẫu nhiên  →'}
        </Button>
      </aside>

      <aside className="panel panel--soft" style={at(1040, 643, 352, 158)}>
        <h2 className="abs display" style={at(22, 17, undefined, undefined, { fontSize: 21 })}>
          Một lời mời, một đối thủ
        </h2>
        <p className="abs players-help" style={at(22, 64)}>
          Chỉ người đang sẵn sàng mới nhận
          <br />
          được lời thách đấu. Không gửi lặp
          <br />
          khi lời mời trước còn đang chờ.
        </p>
      </aside>
    </div>
  );
}
