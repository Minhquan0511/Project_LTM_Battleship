import { useEffect, useMemo, useState } from 'react';
import { icons } from '../assets';
import { fetchLeaderboard, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

const RANKS = [
  { rank: 1, name: 'Hải Đăng', elo: 2980, total: 420, wins: 318, losses: 102 },
  { rank: 2, name: 'Cá Mập Nhỏ', elo: 2840, total: 398, wins: 292, losses: 106 },
  { rank: 3, name: 'Mèo Biển', elo: 2760, total: 376, wins: 270, losses: 106 },
  { rank: 4, name: 'Bão Biển', elo: 2600, total: 350, wins: 245, losses: 105 },
  { rank: 5, name: 'Sóng Xanh', elo: 2480, total: 328, wins: 226, losses: 102 },
  { rank: 6, name: 'Thuyền Trưởng Bo', elo: 2350, total: 306, wins: 207, losses: 99 },
];
const ME = { rank: 42, name: 'Minh Anh · Bạn', elo: 1259, total: 136, wins: 84, losses: 52 };

const COLS = [14, 126, 506, 672, 850, 1004, 1142];
const HEAD = ['HẠNG', 'NGƯỜI CHƠI', 'ELO', 'TỔNG TRẬN', 'THẮNG', 'THUA', 'TỈ LỆ THẮNG'];

const rate = (w: number, t: number) => (t > 0 ? `${((w / t) * 100).toFixed(1)}%` : '—');

const PODIUM = [
  { rank: 2, name: 'Cá Mập Nhỏ', elo: 2840, tone: '#eae5ff', medal: '#fff', icon: 'crownSilver50' as const },
  { rank: 1, name: 'Hải Đăng', elo: 2980, tone: '#fff3cf', medal: '#ffd85a', icon: 'trophy50' as const },
  { rank: 3, name: 'Mèo Biển', elo: 2760, tone: '#ddf6f2', medal: '#fff', icon: 'crownSilver50' as const },
];

type RankRow = (typeof RANKS)[number];

/** "52 · Bảng xếp hạng toàn cầu" (toạ độ Figma tính từ khung, nội dung bắt đầu y 88) */
export function GlobalRankingScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const [query, setQuery] = useState('');
  const user = useSession((s) => s.user);
  const board = useSession((s) => s.leaderboard);
  useEffect(() => {
    if (live) fetchLeaderboard();
  }, [live]);

  const real = live && user;
  const ranks: RankRow[] = real
    ? (board?.players ?? []).map((p, i) => ({ rank: p.rank ?? i + 1, name: p.username, elo: p.elo, total: p.wins + p.losses, wins: p.wins, losses: p.losses }))
    : RANKS;
  const meRow: RankRow = real
    ? (() => {
        const m = board?.me ?? ranks.find((r) => r.name === user.username);
        if (m && 'username' in m)
          return { rank: m.rank ?? 0, name: `${m.username} · Bạn`, elo: m.elo, total: m.wins + m.losses, wins: m.wins, losses: m.losses };
        if (m) return { ...m, name: `${m.name} · Bạn` };
        return { rank: 0, name: `${user.username} · Bạn`, elo: user.elo, total: 0, wins: 0, losses: 0 };
      })()
    : ME;
  const podium = real
    ? [1, 0, 2].map((idx, i) => {
        const r = ranks[idx];
        return { ...PODIUM[i], rank: idx + 1, name: r?.name ?? '—', elo: r?.elo ?? 0 };
      })
    : PODIUM;
  const myRankText = `#${meRow.rank || '—'}  ·  ${meRow.elo} ELO`;
  // Khung bảng đủ chỗ cho 6 hàng, hàng cuối dành cho bạn
  const rows = useMemo(
    () => ranks.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6),
    [ranks, query],
  );

  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 28), ...type(11, 15), color: '#4d6d80' }}>
        CỘNG ĐỒNG / BẢNG XẾP HẠNG
      </p>
      <h1 className="abs" style={{ ...at(48, 46), ...type(36, 49, true) }}>
        Những huyền thoại biển xanh
      </h1>
      <p className="abs" style={{ ...at(48, 100), ...type(15, 20, false, 400), color: '#4d6d80' }}>
        Bảng xếp hạng toàn cầu · Cùng chinh phục đại dương!
      </p>
      <button type="button" className="v2-box" style={at(1152, 44, 240, 68, { background: '#ddf6f2', textAlign: 'left' })} onClick={() => onNavigate('profile2')}>
        <span className="abs" style={{ ...at(16, 8), ...type(11, 15) }}>
          HẠNG CỦA BẠN
        </span>
        <span className="abs" style={{ ...at(16, 26), ...type(22, 30, true), whiteSpace: 'pre' }}>
          {real ? myRankText : '#42  ·  1259 ELO'}
        </span>
      </button>

      {podium.map((p, i) => (
        <section key={p.rank} className="v2-box" style={at(48 + i * 456, 146, 432, 160, { background: p.tone })}>
          <span className="v2-box" style={at(18, 26, 90, 90, { background: p.medal })}>
            <img src={icons[p.icon]} width={50} height={50} alt="" style={at(18, 11)} />
            <span className="abs v2-center" style={{ ...at(18, 60, 50), ...type(14, 19) }}>
              {String(p.rank).padStart(2, '0')}
            </span>
          </span>
          <span className="abs" style={{ ...at(128, 20), ...type(11, 15), color: '#4d6d80' }}>
            HẠNG {p.rank} TOÀN CẦU
          </span>
          <span className="abs" style={{ ...at(128, 41), ...type(27, 36, true) }}>
            {p.name}
          </span>
          <span className="abs" style={{ ...at(128, 86), ...type(23, 31, true) }}>
            {p.elo} ELO
          </span>
        </section>
      ))}

      <section className="v2-box" style={at(48, 326, 1344, 490, { background: '#fff' })}>
        <h2 className="abs" style={{ ...at(22, 17), ...type(24, 32, true) }}>
          Bảng xếp hạng toàn cầu
        </h2>
        <label className="v2-search" style={at(936, 12, 382, 42)}>
          <img src={icons.search} width={20} height={20} alt="" style={at(10, 9)} />
          <input placeholder="Tìm người chơi..." value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm người chơi" style={type(15, 20, false, 400)} />
        </label>
        <div className="v2-row" style={at(14, 68, 1312, 40, { background: '#f0faff', borderRadius: 10, color: '#4d6d80' })}>
          {HEAD.map((h, i) => (
            <span key={h} className="abs" style={{ ...at(COLS[i], 12), ...type(11, 15) }}>
              {h}
            </span>
          ))}
        </div>
        {/* Bạn đã nằm trong bảng thì tô sáng hàng đó, không lặp thêm hàng cuối */}
        {(real && rows.some((r) => `${r.name} · Bạn` === meRow.name) ? rows : [...rows, meRow]).map((r, i) => {
          const me = r === meRow || (real && `${r.name} · Bạn` === meRow.name);
          const cells = [r.rank, r.name, r.elo, r.total, r.wins, r.losses, rate(r.wins, r.total)];
          return (
            <div
              key={r.name}
              className="v2-row"
              style={at(14, r === meRow ? 364 : 112 + i * 42, 1312, 40, { background: me ? '#ddf6f2' : i % 2 ? '#f5fafd' : '#fff', borderRadius: 10 })}
            >
              {cells.map((c, j) => (
                <span key={j} className="abs" style={{ ...at(COLS[j], 10), ...type(15, 20) }}>
                  {c}
                </span>
              ))}
            </div>
          );
        })}
        <p className="abs" style={{ ...at(22, 441), ...type(14, 19), color: '#4d6d80', whiteSpace: 'pre' }}>
          {real ? `Hạng hiện tại của bạn: ${myRankText}` : 'Hạng hiện tại của bạn: #42  ·  1259 ELO'}
        </p>
        <button type="button" className="v2-btn" style={at(1048, 430, 84, 40, { ...type(15, 20), borderRadius: 12 })} disabled>
          Trước
        </button>
        <button type="button" className="v2-btn is-primary" style={at(1144, 430, 64, 40, { ...type(15, 20), borderRadius: 12 })} aria-current="page">
          1
        </button>
        <button type="button" className="v2-btn" style={at(1220, 430, 98, 40, { ...type(15, 20), borderRadius: 12 })} disabled>
          Sau
        </button>
      </section>
    </div>
  );
}
