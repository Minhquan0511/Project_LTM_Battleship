import { useMemo, useState } from 'react';
import { icons } from '../assets';
import type { Screen } from '../screenIds';
import { Button } from '../components/Button';
import './LobbyScreen.css';

type RoomKind = 'Thân thiện' | 'Xếp hạng' | 'Phòng riêng';

interface Room {
  code: string;
  name: string;
  host: string;
  kind: RoomKind;
  players: number;
  flag: string | null; // ký tự trên cờ, null = biểu tượng mỏ neo
  tone: string;
  friend?: boolean;
}

const ROOMS: Room[] = [
  { code: 'BS-2048', name: 'Biển xanh vẫy gọi', host: 'Minh Anh', kind: 'Thân thiện', players: 1, flag: '⚑', tone: '#def6f3' },
  { code: 'BS-1976', name: 'Thuyền ai nấy lái', host: 'Cá Mập Nhỏ', kind: 'Xếp hạng', players: 1, flag: '★', tone: '#fff1ce' },
  { code: 'BS-2103', name: 'Hội bạn ra khơi', host: 'Mèo Biển', kind: 'Phòng riêng', players: 1, flag: null, tone: '#eae7ff', friend: true },
  { code: 'BS-1890', name: 'Sóng gió một chút', host: 'Hải Đăng', kind: 'Thân thiện', players: 2, flag: '≋', tone: '#e4f1fe', friend: true },
];

type Filter = 'all' | 'waiting' | 'friends';

const TABS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Tất cả (24)' },
  { id: 'waiting', label: 'Đang chờ (18)' },
  { id: 'friends', label: 'Bạn bè' },
];

const PAGES = ['‹', '1', '2', '3', '…', '6', '›'];

export function LobbyScreen({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [code, setCode] = useState('');

  const rooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ROOMS.filter((r) => {
      if (filter === 'waiting' && r.players >= 2) return false;
      if (filter === 'friends' && !r.friend) return false;
      return !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q);
    });
  }, [filter, query]);

  const codeValid = code.trim().length === 6;

  return (
    <div className="lobby">
      <div className="lobby__head">
        <header className="page-header">
          <p className="eyebrow">{'TRANG CHỦ  /  SẢNH CHƠI'}</p>
          <h1 className="display page-header__title">Chọn một vùng biển, lên đường!</h1>
          <p className="page-header__subtitle">Tham gia phòng đang chờ hoặc rủ bạn bè lập kèo riêng.</p>
        </header>
        <Button variant="primary" width={212} height={48} className="lobby__create" onClick={() => onNavigate('room')}>
          {'＋  Tạo phòng mới'}
        </Button>
      </div>

      <div className="lobby__body">
        <section className="lobby__rooms" aria-label="Danh sách phòng">
          <div className="lobby__filters">
            <div className="lobby__tabs" role="tablist">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === tab.id}
                  className={`lobby__tab${filter === tab.id ? ' is-active' : ''}`}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <label className="lobby__search">
              <span aria-hidden="true">{'⌕   '}</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm tên phòng hoặc mã phòng" aria-label="Tìm phòng" />
            </label>
          </div>

          <div className="lobby__columns" aria-hidden="true">
            <span>PHÒNG CHƠI</span>
            <span>CHẾ ĐỘ</span>
            <span>NGƯỜI CHƠI</span>
          </div>

          <ul className="lobby__list">
            {rooms.map((room) => {
              const full = room.players >= 2;
              return (
                <li key={room.code} className="room">
                  <span className="room__flag" style={{ background: room.tone }}>
                    {room.flag ?? <img src={icons.roomAnchor} width={28} height={28} alt="" className="room__flag-icon" />}
                  </span>
                  <span className="room__info">
                    <span className="room__name">{room.name}</span>
                    <span className="room__meta">
                      #{room.code} · {room.host}
                    </span>
                  </span>
                  <span className="room__kind" style={{ background: room.tone }}>
                    {room.kind}
                  </span>
                  <span className="room__players">
                    <span className="room__count">
                      {room.players} / 2
                    </span>
                    <span className={full ? 'room__status' : 'room__status is-open'}>{full ? 'Đủ người' : 'Đang chờ'}</span>
                  </span>
                  <Button
                    variant={full ? 'muted' : 'secondary'}
                    width={172}
                    height={48}
                    disabled={full}
                    onClick={() => onNavigate('room')}
                  >
                    {full ? 'Đang đấu' : room.kind === 'Phòng riêng' ? 'Nhập mã' : 'Vào phòng'}
                  </Button>
                </li>
              );
            })}
            {rooms.length === 0 && <li className="lobby__empty">Không tìm thấy phòng phù hợp.</li>}
          </ul>

          <nav className="lobby__pager" aria-label="Phân trang">
            <span className="muted">Hiển thị {rooms.length} trong 24 phòng</span>
            <span className="lobby__pages">
              {PAGES.map((p) => (
                <button key={p} type="button" className={`lobby__page${p === '1' ? ' is-active' : ''}`} aria-current={p === '1' ? 'page' : undefined}>
                  {p}
                </button>
              ))}
            </span>
          </nav>
        </section>

        <aside className="lobby__side">
          <section className="lobby-card lobby-card--quick">
            <img src={icons.bolt} width={30} height={30} alt="" />
            <h2 className="display lobby-card__title-lg">Không muốn chờ?</h2>
            <p className="lobby-card__quick-text">
              Tự động ghép với đối thủ ngang trình.
              <br />
              Sẵn sàng là vào trận!
            </p>
            <Button variant="primary" width={304} height={48} className="lobby-card__quick-btn" onClick={() => onNavigate('matchmaking')}>
              {'Tìm đối thủ ngay  →'}
            </Button>
          </section>

          <section className="lobby-card lobby-card--mission">
            <h2 className="display lobby-card__title-md">Nhiệm vụ hôm nay</h2>
            <div className="mission__row">
              <span className="mission__task">Thắng 3 trận đấu</span>
              <span className="mission__progress-text">1 / 3</span>
            </div>
            <div className="mission__bar" role="progressbar" aria-valuemin={0} aria-valuemax={3} aria-valuenow={1}>
              <span className="mission__fill" />
            </div>
            <div className="mission__reward">
              <span className="muted">Phần thưởng</span>
              <span className="mission__coins">{'★  +150 xu'}</span>
            </div>
          </section>

          <section className="lobby-card lobby-card--code">
            <h2 className="display lobby-card__title-sm">Đã có mã từ bạn bè?</h2>
            <form
              className="code__row"
              onSubmit={(e) => {
                e.preventDefault();
                if (codeValid) onNavigate('room');
              }}
            >
              <input
                className="code__input"
                value={code}
                maxLength={6}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="Nhập mã phòng"
                aria-label="Mã phòng"
              />
              <Button type="submit" variant="secondary" width={96} height={48} disabled={!codeValid && code.length > 0}>
                Vào
              </Button>
            </form>
            <p className="code__hint">Mã phòng gồm 6 ký tự.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
