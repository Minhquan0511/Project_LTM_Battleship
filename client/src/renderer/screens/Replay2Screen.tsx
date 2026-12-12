import type { PointerEvent } from 'react';
import { icons } from '../assets';
import { FleetBoard } from '../components/FleetBoard';
import { formatClock } from '../game/battle';
import { shipCells, type Fleet, type ShipId } from '../game/fleet';
import { REPLAY_V2, type ReplayScript } from '../game/replay';
import { useSession } from '../net/session';
import { useReplay } from '../game/useReplay';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';
import './Replay2Screen.css';

const TRACK = 460;
const COLS = 'ABCDEFGHIJ';

const shipSpan = (fleet: Fleet, id: ShipId) => {
  const cells = shipCells(fleet[id]!);
  const label = ([c, r]: [number, number]) => `${COLS[c]}${r + 1}`;
  return `${label(cells[0])}–${label(cells[cells.length - 1])}`;
};

/**
 * "57 · Xem lại · Đầu trận", "58 · Đang phát", "65 · Tạm dừng", "59 · Cuối trận".
 */
export function Replay2Screen({
  onNavigate,
  initialTurn,
  autoplay = false,
  live = false,
}: {
  onNavigate: (s: Screen) => void;
  initialTurn: number;
  autoplay?: boolean;
  /** Dữ liệu thật: trận lấy bằng HISTORY_GET (session.openReplay) */
  live?: boolean;
}) {
  const replay = useSession((s) => s.replay);
  const real = live && replay ? replay : null;
  const script: ReplayScript = real ? real.script : REPLAY_V2;
  const NAME = { me: real ? real.meName : 'Minh Anh', enemy: real ? real.enemyName : 'Kraken' };
  const code = real ? real.code : 'BS2048';
  const summary: Array<[string, number]> = real
    ? [
        [`KẾT QUẢ ĐÃ LƯU · ${code}`, 10],
        [real.eloLines[0], 70],
        [real.eloLines[1], 94],
        [real.startText, 126],
        [real.endText, 150],
        [`Thời lượng ${formatClock(real.durationSec)}`, 176],
      ]
    : [
        ['KẾT QUẢ ĐÃ LƯU · BS2048', 10],
        ['Minh Anh  1240 → 1259 (+19)', 70],
        ['Kraken  1315 → 1296 (−19)', 94],
        ['Bắt đầu 29/11/2026 14:32:12', 126],
        ['Kết thúc 29/11/2026 14:42:00', 150],
        ['Thời lượng 09:48', 176],
      ];
  // Đang phát với nhịp chậm để người xem kịp theo dõi
  const r = useReplay(script, initialTurn, autoplay, real ? 900 : 1600);
  const { state } = r;
  const atStart = r.turn === 0;
  const atEnd = r.turn === r.last;
  const current = state.recent[state.recent.length - 1];
  const progress = r.last > 0 ? (r.turn / r.last) * TRACK : 0;

  const pill = atEnd
    ? { text: `Replay hoàn tất · ${r.last} / ${r.last}`, tone: '#def6f4' }
    : atStart && !r.playing
      ? { text: 'Tạm dừng · Đầu trận', tone: '#def6f4' }
      : { text: `${r.playing ? 'Đang phát' : 'Tạm dừng'} · Lượt ${r.turn}`, tone: '#ffdc58' };

  const resultText = (shot: typeof current) =>
    shot.sank ? `Trúng · Chìm tàu ${shipSpan(shot.by === 'me' ? script.enemyFleet : script.myFleet, shot.sank)}` : shot.result === 'hit' ? 'Bắn trúng · Tàu chưa chìm' : 'Bắn trượt';

  const seekFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    r.seek(((e.clientX - box.left) / box.width) * r.last);
  };

  const sub = (sunk: number) => (sunk === 0 ? 'Còn 5 / 5 tàu · Tất cả nguyên vẹn' : sunk === 5 ? 'Còn 0 / 5 tàu · Đã chìm toàn bộ' : `Còn ${5 - sunk} / 5 tàu chưa chìm`);

  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 16), ...type(16, 22), whiteSpace: 'pre' }}>
        {`LỊCH SỬ  /  XEM LẠI ${code}`}
      </p>
      <h1 className="abs" style={{ ...at(48, 48), ...type(36, 44, true) }}>
        Xem lại những nước đi đáng nhớ
      </h1>
      <p className="abs" style={{ ...at(48, 104), ...type(16, 22) }}>
        Trận đã kết thúc. Vị trí hai hạm đội được công khai trong bản xem lại.
      </p>
      <button type="button" className="v2-btn" style={at(1168, 16, 224, 36, { ...type(16, 22), borderRadius: 12 })} onClick={() => onNavigate('history2')}>
        {'←  Về lịch sử'}
      </button>
      <span className="abs v2-center r2p-pill" style={{ ...at(1088, 68, 304, 38), ...type(16, 22), background: pill.tone }} aria-live="polite">
        {pill.text}
      </span>

      <Panel x={48} tone="#fff" title={`${NAME.me} · ${state.sunkMine.size} tàu đã chìm`} sub={sub(state.sunkMine.size)}>
        <FleetBoard tone="home" variant="v2" label={`Hạm đội ${NAME.me}`} fleet={script.myFleet} shots={state.onMe} sunk={state.sunkMine} />
      </Panel>
      <Panel x={568} tone="#fff3cf" title={`${NAME.enemy} · ${state.sunkEnemy.size} tàu đã chìm`} sub={sub(state.sunkEnemy.size)}>
        <FleetBoard tone="enemy" variant="v2" label={`Hạm đội ${NAME.enemy}`} fleet={script.enemyFleet} shots={state.onEnemy} sunk={state.sunkEnemy} />
      </Panel>
      <p className="abs" style={{ ...at(48, 700), ...type(16, 22) }}>
        Hạm đội mẫu có thể cấu hình: 5 tàu (5, 4, 3, 3, 2 ô) mỗi bên · Không phải luật cố định.
      </p>

      <aside style={at(1088, 142, 304, 550)}>
        <div className="v2-box" style={at(0, 0, 304, 212, { background: '#def6f4', borderRadius: 20 })}>
          {summary.map(([t, y]) => (
            <span key={t} className="abs" style={{ ...at(14, y as number), ...type(16, 22), whiteSpace: 'pre' }}>
              {t}
            </span>
          ))}
          <span className="abs" style={{ ...at(14, 34), ...type(24, 30, true) }}>
            {real ? real.winnerText : 'Minh Anh thắng 5 : 1'}
          </span>
        </div>

        <div className="v2-box" style={at(0, 224, 304, 118, { background: atEnd ? '#def6f4' : '#fff4ce', borderRadius: 20 })}>
          <span className="abs" style={{ ...at(14, 10), ...type(16, 22) }}>
            {atEnd ? 'Replay hoàn tất' : atStart || !current ? 'TRẠNG THÁI HIỆN TẠI · #0' : `LƯỢT HIỆN TẠI · #${current.turn}`}
          </span>
          <span className="abs" style={{ ...at(14, 37), ...type(24, 30, true) }}>
            {atStart || !current ? 'Sẵn sàng ra khơi' : `${atEnd ? `#${current.turn} · ` : ''}${NAME[current.by]} → ${current.cell}`}
          </span>
          <span className="abs" style={{ ...at(14, 76), ...type(16, 22) }}>
            {atStart || !current ? 'Chưa có phát bắn nào.' : resultText(current)}
          </span>
        </div>

        <div className="v2-box" style={at(0, 354, 304, 196, { background: '#fff', borderRadius: 20 })}>
          <span className="abs" style={{ ...at(14, 10), ...type(24, 30, true) }}>
            {atEnd ? 'Diễn biến cuối trận' : 'Diễn biến theo lượt'}
          </span>
          {atStart || !current ? (
            <>
              <span className="abs" style={{ ...at(14, 54), ...type(16, 22) }}>
                Chưa có nước đi.
              </span>
              <span className="abs" style={{ ...at(14, 90), ...type(16, 22) }}>
                Nhấn Phát để bắt đầu.
              </span>
              <span className="abs" style={{ ...at(14, 146), ...type(16, 22) }}>
                Thứ tự: đầu trận → cuối trận
              </span>
            </>
          ) : atEnd ? (
            <>
              <span className="r2p-row" style={at(10, 48, 280, 40)}>
                <span style={at(8, 9)}>
                  Trước #{current.turn}: {NAME.enemy} còn {5 - state.sunkEnemy.size + (current.sank && current.by === 'me' ? 1 : 0)} tàu
                </span>
              </span>
              <span className="r2p-row is-current" style={at(10, 94, 280, 40)}>
                <span style={at(8, 9)}>
                  #{current.turn} · {NAME[current.by]} → {current.cell} · {current.result === 'hit' ? 'Trúng' : 'Trượt'}
                </span>
              </span>
              <span className="r2p-row" style={at(10, 140, 280, 40)}>
                <span style={at(8, 9)}>
                  {current.sank ? `${shipSpan(current.by === 'me' ? script.enemyFleet : script.myFleet, current.sank)} chìm · ` : ''}
                  {NAME.enemy} còn {5 - state.sunkEnemy.size} / 5
                </span>
              </span>
            </>
          ) : (
            state.recent.map((e, i) => (
              <span key={`${e.turn}-${e.cell}`} className={`r2p-row${i === state.recent.length - 1 ? ' is-current' : ''}`} style={at(10, 48 + i * 46, 280, 40)}>
                <span style={at(8, 9)}>#{e.turn}</span>
                <span style={at(48, 9)}>
                  {NAME[e.by]} → {e.cell} · {e.result === 'hit' ? 'Trúng' : 'Trượt'}
                </span>
              </span>
            ))
          )}
        </div>
      </aside>

      <div className="v2-box" style={at(48, 736, 1344, 88, { background: '#fff', borderRadius: 20, overflow: 'visible' })}>
        {[
          { label: 'Đầu trận', on: r.first, disabled: atStart },
          { label: 'Lượt trước', on: r.prev, disabled: atStart },
          { label: r.playing ? 'Tạm dừng' : atEnd ? 'Phát lại' : 'Phát', on: r.toggle, primary: true },
          { label: 'Lượt sau', on: r.next, disabled: atEnd },
          { label: 'Cuối trận', on: r.end, disabled: atEnd },
        ].map((b, i) => (
          <button
            key={i}
            type="button"
            className={`r2p-btn${b.primary ? ' is-primary' : ''}`}
            style={at(14 + i * 142, 18, 130, 48, type(16, 22))}
            onClick={b.on}
            disabled={b.disabled}
          >
            {b.label}
          </button>
        ))}
        <span className="abs" style={{ ...at(742, 8), ...type(16, 22) }}>
          {r.turn} / {r.last} lượt
        </span>
        <span className="abs" style={{ ...at(1102, 8, 224), ...type(16, 22), textAlign: 'right' }}>
          {formatClock(r.clock)} / {formatClock(r.total)}
        </span>
        <div
          className="r2p-track"
          style={at(742, 36, TRACK, 28)}
          role="slider"
          tabIndex={0}
          aria-label="Lượt đang xem"
          aria-valuemin={0}
          aria-valuemax={r.last}
          aria-valuenow={r.turn}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            seekFromPointer(e);
          }}
          onPointerMove={(e) => e.buttons && seekFromPointer(e)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') r.prev();
            if (e.key === 'ArrowRight') r.next();
          }}
        >
          <span className="r2p-track__fill" style={{ width: progress }} />
          <img src={icons.playhead} width={16} height={16} alt="" className="r2p-track__knob" style={{ left: progress - 8 }} />
        </div>
        <span className="abs" style={{ ...at(742, 60), ...type(16, 22) }}>
          0
        </span>
        <span className="abs" style={{ ...at(1178, 60), ...type(16, 22) }}>
          {r.last}
        </span>
        <button type="button" className="abs r2p-speed" style={{ ...at(1238, 40), ...type(16, 22) }} onClick={r.cycleSpeed}>
          {r.speed}×
        </button>
      </div>
    </div>
  );
}

function Panel({ x, tone, title, sub, children }: { x: number; tone: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="v2-box" style={at(x, 142, 496, 550, { background: tone })}>
      <h2 className="abs" style={{ ...at(22, 16), ...type(26, 32, true) }}>
        {title}
      </h2>
      <p className="abs" style={{ ...at(22, 57), ...type(16, 22) }}>
        {sub}
      </p>
      <div style={at(84, 124)}>{children}</div>
      <p className="abs" style={{ ...at(22, 507), ...type(16, 22), whiteSpace: 'pre' }}>
        {'× Trúng / chìm   ·   Chấm xanh: bắn trượt'}
      </p>
    </section>
  );
}
