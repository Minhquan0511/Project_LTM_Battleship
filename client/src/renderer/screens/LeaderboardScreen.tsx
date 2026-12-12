import { useState } from 'react';
import { icons } from '../assets';
import type { Screen } from '../screenIds';
import { Button } from '../components/Button';
import './LeaderboardScreen.css';

type Scope = 'global' | 'friends' | 'vietnam';

const SCOPES: Array<{ id: Scope; label: string }> = [
  { id: 'global', label: 'Toàn cầu' },
  { id: 'friends', label: 'Bạn bè' },
  { id: 'vietnam', label: 'Việt Nam' },
];

// Bục vinh quang hiển thị theo thứ tự 2 – 1 – 3
const PODIUM = [
  { rank: 2, name: 'Cá Mập Nhỏ', points: 2840, height: 181, tone: '#e6f2fc', badge: '#b4d6eb' },
  { rank: 1, name: 'Hải Đăng', points: 2980, height: 204, tone: '#fff1ce', badge: '#ffd35a' },
  { rank: 3, name: 'Mèo Biển', points: 2760, height: 168, tone: '#ffe6db', badge: '#f2ad83' },
];

const ROWS = [
  { rank: 4, name: 'Bão Biển', tier: 'Bạch Kim II', wins: 182, points: 2600 },
  { rank: 5, name: 'Sóng Xanh', tier: 'Bạch Kim III', wins: 175, points: 2480 },
  { rank: 6, name: 'Thuyền Trưởng Bo', tier: 'Vàng I', wins: 162, points: 2350 },
  { rank: 7, name: 'Bạch Tuộc', tier: 'Vàng I', wins: 153, points: 2250 },
  { rank: 8, name: 'San Hô', tier: 'Vàng II', wins: 145, points: 2140 },
];

const ME = { rank: 42, name: 'Minh Anh', tier: 'Bạc II', wins: 84, points: 1259, nextTier: 'Bạc I', nextAt: 1400 };

const fmt = (n: number) => n.toLocaleString('vi-VN');
const pad = (n: number) => String(n).padStart(2, '0');

export function LeaderboardScreen({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const [scope, setScope] = useState<Scope>('global');
  // Thanh tiến độ trong Figma tô 238 / 332px cho 1.259 / 1.400 điểm
  const progress = 238;

  return (
    <div className="lb">
      <div className="lb__head">
        <header className="page-header">
          <p className="eyebrow">{'CỘNG ĐỒNG  /  BẢNG XẾP HẠNG'}</p>
          <h1 className="display page-header__title">Những huyền thoại biển xanh</h1>
          <p className="page-header__subtitle">Ra khơi, chinh phục và ghi tên mình lên bản đồ!</p>
        </header>
        <div className="lb__season">
          <span className="lb__season-name">MÙA 06 · ĐẢO KHO BÁU</span>
          <span className="lb__season-left">Còn 12 ngày 08 giờ</span>
        </div>
      </div>

      <div className="lb__body">
        <div className="lb__main">
          <div className="lb__scopes">
            <div className="lb__tabs" role="tablist">
              {SCOPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={scope === s.id}
                  className={`lb__tab${scope === s.id ? ' is-active' : ''}`}
                  onClick={() => setScope(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <button type="button" className="lb__season-select">
              {'Mùa giải 06  ⌄'}
            </button>
          </div>

          <ol className="podium" aria-label="Top 3">
            {PODIUM.map((p) => (
              <li key={p.rank} className="podium__card" style={{ height: p.height, background: p.tone }}>
                <span className="podium__rank">{pad(p.rank)}</span>
                <span className="podium__badge" style={{ background: p.badge }}>
                  <img src={icons.crown} width={34} height={34} alt="" />
                </span>
                <span className="display podium__name">{p.name}</span>
                <span className="podium__points">{fmt(p.points)} điểm</span>
              </li>
            ))}
          </ol>

          <table className="ranking">
            <thead>
              <tr>
                <th>HẠNG</th>
                <th>THUYỀN TRƯỞNG</th>
                <th>CẤP BẬC</th>
                <th>TRẬN THẮNG</th>
                <th>ĐIỂM</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.rank}>
                  <td className="ranking__rank">{pad(r.rank)}</td>
                  <td className="ranking__name">{r.name}</td>
                  <td className="ranking__tier">{r.tier}</td>
                  <td className="ranking__wins">{r.wins}</td>
                  <td className="ranking__points">{fmt(r.points)}</td>
                </tr>
              ))}
              <tr className="is-me">
                <td className="ranking__rank">{ME.rank}</td>
                <td className="ranking__name">{`${ME.name}  ·  Bạn`}</td>
                <td className="ranking__tier">{ME.tier}</td>
                <td className="ranking__wins">{ME.wins}</td>
                <td className="ranking__points">{fmt(ME.points)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <aside className="lb__side">
          <section className="season-reward">
            <img src={icons.trophy} width={72} height={72} alt="" />
            <h2 className="display season-reward__title">Vinh quang chờ bạn!</h2>
            <p className="season-reward__text">Top 10 nhận huy hiệu độc quyền</p>
            <p className="season-reward__text season-reward__text--second">và rương thưởng 2.000 xu.</p>
            <span className="season-reward__pill">{'★   TOP 10 · 2.000 xu'}</span>
          </section>

          <section className="journey">
            <h2 className="display journey__title">Hành trình của bạn</h2>
            <div className="journey__who">
              <span className="journey__badge">
                <img src={icons.crownSilver} width={32} height={32} alt="" />
              </span>
              <span className="journey__id">
                <span className="display journey__name">{ME.name}</span>
                <span className="journey__rank muted">
                  {ME.tier} · Hạng #{ME.rank}
                </span>
              </span>
            </div>
            <hr className="journey__divider" />
            <div className="journey__score">
              <span className="muted">Điểm xếp hạng</span>
              <span className="journey__score-value">
                {fmt(ME.points)} / {fmt(ME.nextAt)}
              </span>
            </div>
            <div className="journey__bar" role="progressbar" aria-valuemin={0} aria-valuemax={ME.nextAt} aria-valuenow={ME.points}>
              <span style={{ width: progress }} />
            </div>
            <p className="journey__hint muted">
              Còn {ME.nextAt - ME.points} điểm để lên {ME.nextTier}
            </p>
            <Button variant="primary" width={332} height={48} radius={14} className="journey__cta" onClick={() => onNavigate('lobby')}>
              {'Ra khơi leo hạng  →'}
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}
