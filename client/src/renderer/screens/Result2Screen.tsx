import { icons } from '../assets';
import { formatClock } from '../game/battle';
import { AI_NAMES } from '../net/convert';
import { leaveMatch, openReplay, rematch, useSession, type LiveMatch, type LiveUser } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './Result2Screen.css';

export type Result2Kind = 'win' | 'ai-win' | 'loss' | 'surrender';

interface Config {
  won: boolean;
  title: string;
  subtitle: string;
  mode: string;
  opponent: string;
  score: string;
  stats: [string, string, string, string];
  buttons: [string, string, string];
  next: [Screen, Screen, Screen];
}

const CONFIG: Record<Result2Kind, Config> = {
  win: {
    won: true,
    title: 'CHIẾN THẮNG!',
    subtitle: 'Bạn đã đánh chìm toàn bộ hạm đội của Kraken. Một trận đấu tuyệt vời!',
    mode: 'TRẬN ONLINE · BS2048 · ĐÃ KẾT THÚC',
    opponent: 'Kraken',
    score: '5   :   1',
    stats: ['09:48', '32', '53%', '4 / 5'],
    buttons: ['Tái đấu', 'Về sảnh', 'Xem lại trận đấu'],
    next: ['rematch-wait', 'home2-after-win', 'replay2-start'],
  },
  'ai-win': {
    won: true,
    title: 'CHIẾN THẮNG · HOA TIÊU AI',
    subtitle: 'Bạn đã thắng trận tập. Kết quả AI0086 đã được lưu vào lịch sử.',
    mode: 'TRẬN AI0086  ·  TRUNG BÌNH',
    opponent: 'Hoa tiêu · AI',
    score: '5   :   1',
    stats: ['07:36', '32', '53%', '4 / 5'],
    buttons: ['Đấu lại với AI', 'Về sảnh chơi', 'Xem lại trận AI'],
    next: ['ai-setup', 'home2', 'replay2-start'],
  },
  loss: {
    won: false,
    title: 'THẤT BẠI',
    subtitle: 'Kraken đã đánh chìm toàn bộ hạm đội của bạn. Đừng bỏ cuộc nhé!',
    mode: 'TRẬN ONLINE · BS2048 · ĐÃ KẾT THÚC',
    opponent: 'Kraken',
    score: '1   :   5',
    stats: ['09:48', '29', '28%', '0 / 5'],
    buttons: ['Tái đấu', 'Về sảnh', 'Xem lại trận đấu'],
    next: ['rematch-wait', 'home2', 'replay2-start'],
  },
  surrender: {
    won: false,
    title: 'THẤT BẠI',
    subtitle: 'Bạn đã đầu hàng BS2048. Máy chủ đã xác nhận và lưu kết quả thua.',
    mode: 'TRẬN ONLINE · BS2048 · ĐÃ KẾT THÚC',
    opponent: 'Kraken',
    score: '1   :   1',
    stats: ['06:42', '13', '31%', '4 / 5'],
    buttons: ['Tái đấu', 'Về sảnh', 'Xem lại trận đấu'],
    next: ['rematch-wait', 'home2', 'replay2-start'],
  },
};

const CONFETTI: Array<[number, number, number, number, string]> = [
  [196, 89.08, 18.605, 14, '#ffb098'],
  [331, 180.77, 13.289, 10, '#51d3cb'],
  [1130, 101.24, 21.263, 16, '#b7a5ee'],
  [1230, 216.35, 14.618, 11, '#ffd35a'],
  [162, 375.2, 11.96, 9, '#b7a5ee'],
  [1282, 431.77, 13.289, 10, '#51d3cb'],
  [267, 670.93, 15.947, 12, '#ffb098'],
  [1190, 705.62, 10.631, 8, '#ffd35a'],
];

const STAT_LABELS = ['Thời gian trận', 'Phát bắn', 'Tỉ lệ bắn trúng', 'Tàu sống sót'];

const fmtElo = (n: number) => n.toLocaleString('vi-VN');
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');

/** Dựng nội dung màn kết quả từ MATCH_END + số liệu trận do client đếm */
function liveConfig(m: LiveMatch, me: LiveUser): Config & { meName: string; eloSaved: string; eloDelta: string; eloRange: string; note: string; savedLine: string } {
  const r = m.result!;
  const opp = m.opponent.username;
  const reason = r.end.reason;
  const surrendered = !r.won && reason === 'SURRENDER';
  const aiInfo = m.aiLevel ? AI_NAMES[m.aiLevel] : null;
  const subtitle = r.won
    ? m.isAi
      ? `Bạn đã thắng trận tập. Kết quả ${m.code} đã được lưu vào lịch sử.`
      : reason === 'SURRENDER'
        ? `${opp} đã đầu hàng. Chiến thắng thuộc về bạn!`
        : reason === 'RECONNECT_TIMEOUT'
          ? `${opp} mất kết nối quá lâu. Bạn thắng trận này.`
          : reason === 'TURN_TIMEOUT_LIMIT'
            ? `${opp} quá giờ quá nhiều lượt. Bạn thắng trận này.`
            : `Bạn đã đánh chìm toàn bộ hạm đội của ${opp}. Một trận đấu tuyệt vời!`
    : surrendered
      ? `Bạn đã đầu hàng ${m.code}. Máy chủ đã xác nhận và lưu kết quả thua.`
      : reason === 'RECONNECT_TIMEOUT'
        ? 'Bạn mất kết nối quá thời gian cho phép. Kết quả đã được lưu.'
        : reason === 'TURN_TIMEOUT_LIMIT'
          ? 'Bạn đã quá giờ quá nhiều lượt. Kết quả đã được lưu.'
          : `${opp} đã đánh chìm toàn bộ hạm đội của bạn. Đừng bỏ cuộc nhé!`;
  const myScore = r.enemySunk;
  const theirScore = r.mySunk;
  const unsaved = !r.saved; // máy chủ lưu kết quả lỗi: ELO giữ nguyên
  const accuracy = r.shots ? `${Math.round((r.hits / r.shots) * 100)}%` : '0%';
  return {
    won: r.won,
    title: r.won ? (m.isAi ? `CHIẾN THẮNG · ${(aiInfo?.name ?? 'Máy').toUpperCase()} AI` : 'CHIẾN THẮNG!') : 'THẤT BẠI',
    subtitle: unsaved ? `${r.won ? 'Bạn thắng trận này' : 'Bạn thua trận này'}, nhưng máy chủ chưa lưu được kết quả nên ELO giữ nguyên.` : subtitle,
    mode: m.isAi ? `TRẬN ${m.code}  ·  ${(aiInfo?.level ?? '').toUpperCase()}` : `TRẬN ONLINE · ${m.code} · ĐÃ KẾT THÚC`,
    opponent: opp,
    score: `${myScore}   :   ${theirScore}`,
    stats: [formatClock(r.durationSec), String(r.shots), accuracy, `${5 - r.mySunk} / 5`],
    buttons: m.isAi ? ['Đấu lại với AI', 'Về sảnh chơi', 'Xem lại trận AI'] : ['Tái đấu', 'Về sảnh', 'Xem lại trận đấu'],
    next: ['rematch-wait', 'home2', 'replay2-start'],
    meName: me.username,
    eloSaved: m.isAi ? `${fmtElo(r.eloBefore)} → ${fmtElo(r.eloAfter)}  ·  0 ELO` : `${fmtElo(r.eloBefore)} → ${fmtElo(r.eloAfter)}  ·  ${signed(r.delta)} ELO`,
    eloDelta: `${signed(r.delta)} ELO`,
    eloRange: `${fmtElo(r.eloBefore)} → ${fmtElo(r.eloAfter)} ELO`,
    note: unsaved ? 'Máy chủ chưa lưu được kết quả · ELO giữ nguyên' : surrendered ? 'Lý do kết thúc: Đầu hàng' : m.isAi ? 'Trận AI không tính ELO.' : 'Kết quả trận đã được lưu.',
    savedLine: unsaved ? '⚠ Máy chủ chưa lưu được kết quả, ELO giữ nguyên.' : '✓ Đã lưu kết quả và diễn biến vào lịch sử.',
  };
}

/** Màn kết quả: chiến thắng, thất bại, trận AI, đầu hàng */
export function Result2Screen({ kind, onNavigate, live = false }: { kind: Result2Kind; onNavigate: (s: Screen) => void; live?: boolean }) {
  const user = useSession((s) => s.user);
  const match = useSession((s) => s.match);
  const real = live && user && match?.result ? liveConfig(match, user) : null;
  const c: Config = real ?? CONFIG[kind];
  const isAi = real ? match!.isAi : kind === 'ai-win';
  const meName = real?.meName ?? 'Minh Anh';
  const actions = real
    ? [() => rematch(), () => leaveMatch('home2'), () => openReplay(match!.matchId)]
    : c.next.map((to) => () => onNavigate(to));
  return (
    <div className="canvas r2">
      {c.won &&
        CONFETTI.map(([x, y, box, size, color], i) => (
          <span key={i} className="r2__confetti" style={{ left: x + (box - size) / 2, top: y + (box - size) / 2, width: size, height: size, background: color }} aria-hidden />
        ))}

      {c.won ? (
        <span className="r2__medal is-win" style={at(646, 24, 148, 148)}>
          <img src={icons.trophyCup} width={96} height={96} alt="" />
        </span>
      ) : (
        <span className="r2__medal is-loss" style={at(646, 24, 148, 148)}>
          <img src={icons.lifebuoy} width={88} height={88} alt="" />
        </span>
      )}
      <h1 className="abs display r2__title" style={at(48, 181, 1344, undefined, { textAlign: 'center' })}>
        {c.title}
      </h1>
      <p className="abs r2__sub" style={at(48, 246, 1344, undefined, { textAlign: 'center' })}>
        {c.subtitle}
      </p>

      <section className="panel r2__summary" style={at(272, 297, 896, 307)}>
        <span className="r2__mode" style={at(328, 16, 236, 28)}>
          {c.mode}
        </span>
        <span className={`abs display r2__name${c.won ? ' is-winner' : ''}`} style={at(53, 65)}>
          {meName}
        </span>
        <span className={`abs r2__tag${c.won ? ' is-winner' : ''}`} style={at(53, 106)}>
          {c.won ? 'NGƯỜI CHIẾN THẮNG' : 'HẸN PHỤC THÙ NHÉ!'}
        </span>
        <span className={`abs display r2__name${c.won ? '' : ' is-winner'}`} style={{ right: 53, top: 65 }}>
          {c.opponent}
        </span>
        <span className={`abs r2__tag${c.won ? ' is-muted' : ' is-winner'}`} style={{ right: 53, top: 106 }}>
          {c.won ? 'HẸN PHỤC THÙ NHÉ!' : 'NGƯỜI CHIẾN THẮNG'}
        </span>
        <span className="abs display r2__score" style={at(0, 56, 892, undefined, { textAlign: 'center' })}>
          {c.score}
        </span>
        <span className="abs r2__score-label" style={at(0, 120, 892, undefined, { textAlign: 'center' })}>
          CHIẾN HẠM ĐÃ ĐÁNH CHÌM
        </span>
        <hr className="r2__rule" style={at(26, 154, 840, 1)} />
        {c.stats.map((v, i) => (
          <div key={STAT_LABELS[i]} style={at(26 + i * 212, 179, 204, 100, { textAlign: 'center' })}>
            <span className="abs display r2__stat" style={at(0, 3, 204)}>
              {v}
            </span>
            <span className="abs r2__stat-label" style={at(0, 53, 204)}>
              {STAT_LABELS[i]}
            </span>
          </div>
        ))}
      </section>

      {c.won ? (
        <section className="r2__saved" style={at(272, 625, 896, 84)}>
          <span className="abs" style={{ ...at(22, 10), fontSize: 16 }}>
            {isAi ? 'TRẬN AI · KHÔNG TÍNH ELO' : 'KẾT QUẢ TỪ MÁY CHỦ'}
          </span>
          <span className="abs display" style={{ right: 22, top: 22, fontSize: 23, whiteSpace: 'pre' }}>
            {real ? real.eloSaved : isAi ? '1.240 → 1.240  ·  0 ELO' : '1.240 → 1.259  ·  +19 ELO'}
          </span>
          <span className="abs" style={{ ...at(22, 46), fontSize: 16 }}>
            {real ? real.savedLine : '✓ Đã lưu kết quả và diễn biến vào lịch sử.'}
          </span>
        </section>
      ) : (
        <section className="r2__elo" style={at(272, 625, 896, 84)}>
          <span className="abs display" style={{ ...at(22, 12), fontSize: 23 }}>
            Thay đổi ELO
          </span>
          <span className="abs r2__elo-note" style={at(22, 49)}>
            {real ? real.note : kind === 'surrender' ? 'Lý do kết thúc: Đầu hàng' : 'Kết quả trận đã được lưu.'}
          </span>
          <span className="r2__elo-box" style={at(419, 15, 189, 50)}>
            <span style={{ fontSize: 18, color: '#b8644d' }}>
              {real ? real.eloDelta : '−13 ELO'}
            </span>
          </span>
          <span className="r2__elo-box" style={at(626, 15, 244, 50)}>
            <span style={{ fontSize: 16, color: '#558f96' }}>
              {real ? real.eloRange : '1.240 → 1.227 ELO'}
            </span>
          </span>
        </section>
      )}

      {c.buttons.map((label, i) => (
        <button
          key={label}
          type="button"
          className={`r2__btn is-${['primary', 'plain', 'mint'][i]}`}
          style={at([362, 664, 904][i], 746, [282, 220, 174][i], 54)}
          onClick={actions[i]}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
