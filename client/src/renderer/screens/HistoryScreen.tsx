import { useMemo, useState } from 'react';
import { AccountTabs } from '../components/AccountTabs';
import { HISTORY, signed, STATS } from '../data/history';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './HistoryScreen.css';

type Filter = 'all' | 'win' | 'loss' | 'ai';
const FILTERS: Array<{ id: Filter; label: string; x: number }> = [
  { id: 'all', label: 'Tất cả trận', x: 18 },
  { id: 'win', label: 'Thắng', x: 171 },
  { id: 'loss', label: 'Thua', x: 272 },
  { id: 'ai', label: 'Đấu máy', x: 364 },
];

/** "15 · Lịch sử trận đấu" */
export function HistoryScreen({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const rows = useMemo(
    () => HISTORY.filter((m) => filter === 'all' || (filter === 'ai' ? m.ai : m.outcome === filter)),
    [filter],
  );

  return (
    <div className="canvas">
      <header className="page-header" style={at(48, 0)}>
        <p className="eyebrow">{'TÀI KHOẢN  /  LỊCH SỬ'}</p>
        <h1 className="display page-header__title">Mỗi trận đấu, một câu chuyện</h1>
        <p className="page-header__subtitle">Xem kết quả, thay đổi ELO và phát lại từng nước đi đã được lưu.</p>
      </header>
      <AccountTabs active="history" onNavigate={onNavigate} />

      {[
        { title: `${STATS.total} trận`, sub: `${STATS.wins} thắng · ${STATS.losses} thua`, tone: '#e4f1fe' },
        { title: STATS.winRate, sub: 'Tỉ lệ chiến thắng', tone: '#def6f3' },
        { title: '1.259 ELO', sub: '+19 trong trận gần nhất', tone: '#fff1ce' },
      ].map((s, i) => (
        <div key={s.sub} className="history-stat" style={at(48 + i * 456, 216, 432, 95, { background: s.tone })}>
          <span className="abs display" style={at(22, 10, undefined, undefined, { fontSize: 28 })}>
            {s.title}
          </span>
          <span className="abs history-stat__sub" style={at(22, 60)}>
            {s.sub}
          </span>
        </div>
      ))}

      <div className="history-filter" style={at(48, 335, 1344, 52)} role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            className={`abs history-filter__tab${filter === f.id ? ' is-active' : ''}`}
            style={at(f.x, 15)}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
        <span className="abs history-filter__month" style={at(1162, 15)}>
          {'Tháng 11 / 2026  ⌄'}
        </span>
      </div>

      <section className="panel history-table" style={at(48, 411, 1344, 389)}>
        {[
          ['ĐỐI THỦ / MÃ TRẬN', 22],
          ['THỜI GIAN', 358],
          ['KẾT QUẢ', 581],
          ['THAY ĐỔI ELO', 797],
          ['ĐỘ DÀI', 999],
        ].map(([label, x]) => (
          <span key={label} className="abs history-table__head" style={at(x as number, 18)}>
            {label}
          </span>
        ))}
        {rows.map((m, i) => {
          const y = 50 + i * 53;
          const tone = m.outcome === 'win' ? 'is-win' : 'is-loss';
          return (
            <div key={m.code} className={`history-row${i % 2 === 0 ? ' is-striped' : ''}`} style={at(8, y, 1324, 50)}>
              <span className="abs history-row__name" style={at(14, 6)}>
                {m.opponent}
              </span>
              <span className="abs history-row__code" style={at(14, 29)}>
                {m.code}
              </span>
              <span className="abs history-row__muted" style={at(350, 16, undefined, undefined, { fontSize: 13 })}>
                {m.when}
              </span>
              <span className={`abs history-row__result ${tone}`} style={at(573, 16)}>
                {m.outcome === 'win' ? 'Thắng' : `Thua · ${m.note}`}
              </span>
              <span className={`abs history-row__elo ${m.elo === null ? 'is-none' : tone}`} style={at(789, 16)}>
                {m.elo === null ? 'Không tính' : signed(m.elo)}
              </span>
              <span className="abs history-row__muted" style={at(991, 16)}>
                {m.duration}
              </span>
              <button type="button" className="history-row__replay" style={at(1118, 7, 192, 38)} onClick={() => onNavigate('replay')}>
                {'Xem lại  →'}
              </button>
            </div>
          );
        })}
      </section>
    </div>
  );
}
