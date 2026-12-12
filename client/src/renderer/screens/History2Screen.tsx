import { useEffect, useMemo, useState } from 'react';
import { icons } from '../assets';
import { HISTORY, signed, STATS, type MatchRecord } from '../data/history';
import { formatClock } from '../game/battle';
import { matchCode, reasonText, shortDateTime } from '../net/convert';
import { fetchHistory, openReplay, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

type Filter = 'all' | 'win' | 'loss';
const COLS = [12, 156, 422, 626, 766, 932, 1120];
const HEAD = ['MÃ TRẬN', 'ĐỐI THỦ', 'NGÀY / GIỜ', 'KẾT QUẢ', 'THỜI LƯỢNG', 'THAY ĐỔI ELO', 'CHI TIẾT'];

/** "53 · Lịch sử đấu đầy đủ" - đã đăng nhập thì lấy HISTORY_LIST */
export function History2Screen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [newest, setNewest] = useState(true);
  const user = useSession((s) => s.user);
  const history = useSession((s) => s.history);
  useEffect(() => {
    if (live) fetchHistory();
  }, [live]);

  const real = live && !!user;
  const source: Array<MatchRecord & { matchId?: number }> = useMemo(
    () =>
      real
        ? (history ?? []).map((h) => ({
            matchId: h.match_id,
            code: matchCode(h.match_id, h.is_ai),
            opponent: h.opponent_name,
            when: shortDateTime(h.ended_at),
            outcome: h.winner_id === user!.user_id ? 'win' : 'loss',
            note: reasonText(h.reason),
            elo: h.is_ai ? null : h.elo_change,
            duration: formatClock(Math.max(0, h.ended_at - h.started_at)),
            ai: h.is_ai,
          }))
        : HISTORY,
    [real, history, user],
  );
  const wins = source.filter((m) => m.outcome === 'win').length;
  const stats = real ? { total: source.length, wins, losses: source.length - wins } : STATS;
  const STAT_CARDS = [
    { value: String(stats.total), label: 'Tổng trận', tone: '#eae5ff' },
    { value: String(stats.wins), label: 'Trận thắng', tone: '#ddf6f2' },
    { value: String(stats.losses), label: 'Trận thua', tone: '#ffe9e1' },
    { value: real ? (stats.total ? `${((stats.wins / stats.total) * 100).toFixed(1)}%` : '—') : '61.8%', label: 'Tỉ lệ thắng', tone: '#fff3cf' },
  ];

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = source.filter(
      (m) => (filter === 'all' || m.outcome === filter) && (m.code.toLowerCase().includes(q) || m.opponent.toLowerCase().includes(q)),
    );
    // Khung bảng đủ chỗ cho 6 hàng
    return (newest ? list : [...list].reverse()).slice(0, 6);
  }, [source, filter, query, newest]);

  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 28), ...type(11, 15), color: '#4d6d80' }}>
        TÀI KHOẢN / LỊCH SỬ ĐẤU
      </p>
      <h1 className="abs" style={{ ...at(48, 46), ...type(36, 49, true) }}>
        Mỗi trận đấu, một câu chuyện
      </h1>
      <p className="abs" style={{ ...at(48, 98), ...type(15, 20, false, 400), color: '#4d6d80' }}>
        Xem lại kết quả, đối thủ và thay đổi ELO sau mỗi lần ra khơi.
      </p>

      {STAT_CARDS.map((s, i) => (
        <div key={s.label} className="v2-box" style={at(48 + i * 342, 132, 318, 100, { background: s.tone })}>
          <span className="abs" style={{ ...at(20, 10), ...type(31, 42, true) }}>
            {s.value}
          </span>
          <span className="abs" style={{ ...at(20, 60), ...type(14, 19) }}>
            {s.label}
          </span>
        </div>
      ))}

      <section className="v2-box" style={at(48, 252, 1344, 564, { background: '#fff' })}>
        <label className="v2-search" style={at(18, 16, 440, 44)}>
          <img src={icons.search} width={20} height={20} alt="" style={at(10, 10)} />
          <input placeholder="Tìm mã trận hoặc đối thủ..." value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm mã trận hoặc đối thủ" style={type(14, 19, false, 400)} />
        </label>
        {(['all', 'win', 'loss'] as Filter[]).map((f, i) => (
          <button
            key={f}
            type="button"
            className="v2-btn"
            aria-pressed={filter === f}
            style={at(482 + i * 110, 18, 100, 40, { ...type(14, 19), borderRadius: 12, background: filter === f ? '#ddf6f2' : '#fff' })}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'Tất cả' : f === 'win' ? 'Thắng' : 'Thua'}
          </button>
        ))}
        <button type="button" className="v2-btn" style={at(1130, 18, 192, 40, { ...type(14, 19), borderRadius: 12 })} onClick={() => setNewest((v) => !v)}>
          {newest ? 'Mới nhất  ' : 'Cũ nhất  '}
          <span className="caret">▾</span>
        </button>

        <div className="v2-row" style={at(14, 78, 1312, 40, { background: '#f0faff', borderRadius: 10, color: '#4d6d80' })}>
          {HEAD.map((h, i) => (
            <span key={h} className="abs" style={{ ...at(COLS[i], 12), ...type(11, 15) }}>
              {h}
            </span>
          ))}
        </div>
        {rows.map((m, i) => (
          <div key={m.code} className="v2-row" style={at(14, 122 + i * 60, 1312, 56, { background: i % 2 ? '#fff' : '#f5fafd', borderRadius: 10 })}>
            <span className="abs" style={{ ...at(COLS[0], 18), ...type(15, 20) }}>
              {m.code}
            </span>
            <span className="abs" style={{ ...at(COLS[1], 18), ...type(16, 22) }}>
              {m.opponent.replace(' · ', ' ')}
            </span>
            <span className="abs" style={{ ...at(COLS[2], 18), ...type(14, 19, false, 400) }}>
              {m.when}
            </span>
            <span className="abs v2-center" style={{ ...at(COLS[3], 12, 104, 32), ...type(14, 19), paddingTop: 7, borderRadius: 10, background: m.outcome === 'win' ? '#ddf6f2' : '#ffe9e1' }}>
              {m.outcome === 'win' ? 'Thắng' : 'Thua'}
            </span>
            <span className="abs" style={{ ...at(COLS[4], 18), ...type(15, 20) }}>
              {m.duration}
            </span>
            {m.elo === null ? (
              <>
                <span className="abs" style={{ ...at(COLS[5], 5), ...type(15, 20), color: '#12665e' }}>
                  0 ELO
                </span>
                <span className="abs" style={{ ...at(COLS[5], 29), ...type(11, 15, false, 400), color: '#4d6d80' }}>
                  Không tính
                </span>
              </>
            ) : (
              <span className="abs" style={{ ...at(COLS[5], 18), ...type(15, 20), color: m.elo > 0 ? '#12665e' : undefined }}>
                {signed(m.elo)}
              </span>
            )}
            <button type="button" className="v2-btn" style={at(COLS[6], 9, 175, 38, { ...type(14, 19), borderRadius: 12 })} onClick={() => (m.matchId !== undefined ? openReplay(m.matchId) : onNavigate(m.code === 'BS2048' ? 'match-detail' : 'replay2-start'))}>
              Xem chi tiết
            </button>
          </div>
        ))}
        <p className="abs" style={{ ...at(22, 511), ...type(14, 19, false, 400), color: '#4d6d80' }}>
          {real && source.length === 0 ? 'Chưa có trận nào. Ra khơi trận đầu tiên thôi!' : `Hiển thị ${rows.length} trận gần nhất · Tổng cộng ${stats.total} trận`}
        </p>
        <button type="button" className="v2-btn" style={at(1010, 499, 90, 40, { ...type(14, 19), borderRadius: 12 })} disabled>
          Trước
        </button>
        <button type="button" className="v2-btn is-primary" style={at(1112, 499, 108, 40, { ...type(14, 19), borderRadius: 12 })} aria-current="page">
          {real ? '1 / 1' : '1 / 23'}
        </button>
        <button type="button" className="v2-btn" style={at(1232, 499, 90, 40, { ...type(14, 19), borderRadius: 12 })} title="Các trang cũ hơn chưa có dữ liệu ở bản thử nghiệm">
          Sau
        </button>
      </section>
    </div>
  );
}
