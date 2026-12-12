import type { PointerEvent } from 'react';
import { boardArt, icons } from '../assets';
import { FleetBoard } from '../components/FleetBoard';
import { formatClock } from '../game/battle';
import { REPLAY_V1 } from '../game/replay';
import { useReplay } from '../game/useReplay';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './ReplayScreen.css';

const TRACK = 352;

/** "16 · Xem lại trận đấu" – bắt đầu tại lượt 18 như thiết kế */
export function ReplayScreen({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const r = useReplay(REPLAY_V1, 18);
  const { state } = r;
  const current = state.recent[state.recent.length - 1];
  const progress = (r.turn / r.last) * TRACK;

  const seekFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    r.seek(((e.clientX - box.left) / box.width) * r.last);
  };

  return (
    <div className="canvas">
      <header className="page-header" style={at(48, 0)}>
        <p className="eyebrow">{'LỊCH SỬ  /  XEM LẠI BS2048'}</p>
        <h1 className="display page-header__title">Xem lại những nước đi đáng nhớ</h1>
        <p className="page-header__subtitle">Trận đã kết thúc. Toàn bộ vị trí tàu được hiển thị trong bản xem lại.</p>
      </header>
      <button type="button" className="replay-back" style={at(1182, 48, 210, 48)} onClick={() => onNavigate('history')}>
        {'←  Về lịch sử'}
      </button>

      <section className="panel" style={at(48, 142, 496, 574)}>
        <h2 className="abs display replay-panel__title" style={at(22, 17)}>
          Hạm đội Minh Anh
        </h2>
        <p className="abs replay-panel__sub" style={at(22, 60)}>
          Dữ liệu đã lưu · Sau nước đi #{r.turn}
        </p>
        <span className="replay-chip is-mine" style={at(359, 23, 111, 29)}>
          {5 - state.sunkMine.size} / 5 tàu còn
        </span>
        <div style={at(78, 126)}>
          <FleetBoard tone="home" label="Hạm đội Minh Anh" fleet={REPLAY_V1.myFleet} shots={state.onMe} sunk={state.sunkMine} />
        </div>
        <Legend own />
      </section>

      <section className="panel" style={at(568, 142, 496, 574, { background: '#fffef5' })}>
        <h2 className="abs display replay-panel__title" style={at(22, 17)}>
          Hạm đội Kraken
        </h2>
        <p className="abs replay-panel__sub" style={at(22, 60)}>
          Theo dõi chiến thuật của đối thủ
        </p>
        <span className="replay-chip is-enemy" style={at(359, 23, 111, 29)}>
          {5 - state.sunkEnemy.size} / 5 tàu còn
        </span>
        <div style={at(78, 126)}>
          <FleetBoard tone="enemy" label="Hạm đội Kraken" fleet={REPLAY_V1.enemyFleet} shots={state.onEnemy} sunk={state.sunkEnemy} />
        </div>
        <Legend />
      </section>

      <aside className="replay-result" style={at(1088, 142, 304, 130)}>
        <span className="abs replay-result__label" style={at(18, 15)}>
          BẢN XEM LẠI · ĐÃ KẾT THÚC
        </span>
        <span className="abs display" style={at(18, 41, undefined, undefined, { fontSize: 20 })}>
          Minh Anh thắng 5 : 1
        </span>
        <span className="abs replay-result__date" style={at(18, 90)}>
          29/11/2026 · +19 ELO
        </span>
      </aside>

      <aside className="panel panel--soft" style={at(1088, 296, 304, 224, { borderRadius: 20 })}>
        <h2 className="abs display" style={at(18, 15, undefined, undefined, { fontSize: 22 })}>
          Chuyện trên biển
        </h2>
        {[...state.recent].reverse().map((e, i) => (
          <div key={`${e.turn}-${e.cell}`}>
            <span className={`replay-log__cell is-${e.result === 'miss' ? 'miss' : e.by}`} style={at(18, 67 + i * 49, 34, 32)}>
              {e.cell}
            </span>
            <span className="abs replay-log__text" style={at(63, 67 + i * 49)}>
              {logText(e)}
            </span>
            <span className="abs replay-log__turn" style={at(63, 87 + i * 49)}>
              Nước #{e.turn}
            </span>
          </div>
        ))}
        {state.recent.length === 0 && (
          <p className="abs replay-log__turn" style={at(18, 67, undefined, undefined, { fontSize: 13 })}>
            Chưa có nước đi. Nhấn Phát để bắt đầu.
          </p>
        )}
      </aside>

      <aside className="panel panel--soft" style={at(1088, 544, 304, 172, { borderRadius: 20 })}>
        <h2 className="abs display" style={at(18, 15, undefined, undefined, { fontSize: 22 })}>
          Chi tiết lượt #{r.turn}
        </h2>
        {current ? (
          <>
            <span className="abs replay-detail__key" style={at(18, 63)}>
              Người bắn
            </span>
            <span className="abs replay-detail__who" style={at(182, 63)}>
              {current.by === 'me' ? 'Minh Anh' : 'Kraken'}
            </span>
            <span className="abs replay-detail__key" style={at(18, 96)}>
              Tọa độ
            </span>
            <span className="abs display" style={at(235, 89, undefined, undefined, { fontSize: 23 })}>
              {current.cell}
            </span>
            <span className="abs replay-detail__key" style={at(18, 134)}>
              Kết quả
            </span>
            <span className={`abs replay-detail__result is-${current.result}`} style={at(189, 134)}>
              {current.sank ? 'Đánh chìm' : current.result === 'hit' ? 'Bắn trúng' : 'Bắn trượt'}
            </span>
          </>
        ) : (
          <span className="abs replay-detail__key" style={at(18, 63)}>
            Hai hạm đội đã vào vị trí.
          </span>
        )}
      </aside>

      <div className="replay-bar" style={at(48, 738, 1344, 72)}>
        <button type="button" className="replay-btn" style={at(18, 11, 125, 46)} onClick={r.first} disabled={r.turn === 0}>
          Đầu trận
        </button>
        <button type="button" className="replay-btn" style={at(155, 11, 138, 46)} onClick={r.prev} disabled={r.turn === 0}>
          Lượt trước
        </button>
        <button type="button" className="replay-btn is-primary" style={at(305, 11, 131, 46)} onClick={r.toggle}>
          {!r.playing && <img src={icons.play} width={16} height={16} alt="" />}
          {r.playing ? 'Tạm dừng' : r.turn >= r.last ? 'Phát lại' : 'Phát'}
        </button>
        <button type="button" className="replay-btn" style={at(448, 11, 126, 46)} onClick={r.next} disabled={r.turn === r.last}>
          Lượt sau
        </button>
        <button type="button" className="replay-btn" style={at(586, 11, 130, 46)} onClick={r.end} disabled={r.turn === r.last}>
          Cuối trận
        </button>
        <span className="abs replay-bar__turn" style={at(752, 10)}>
          {r.turn} / {r.last} lượt
        </span>
        <div
          className="replay-track"
          style={at(752, 30, TRACK, 28)}
          role="slider"
          aria-label="Lượt đang xem"
          aria-valuemin={0}
          aria-valuemax={r.last}
          aria-valuenow={r.turn}
          tabIndex={0}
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
          <span className="replay-track__fill" style={{ width: progress }} />
          <span className="replay-track__knob" style={{ left: progress - 7 }} />
        </div>
        <span className="abs replay-bar__time" style={at(1128, 12)}>
          {formatClock(r.clock)} / {formatClock(r.total)}
        </span>
        <button type="button" className="abs replay-bar__speed" style={at(1151, 41)} onClick={r.cycleSpeed}>
          {`Tốc độ  ${r.speed}×`}
        </button>
      </div>
    </div>
  );
}

function logText(e: { by: 'me' | 'enemy'; result: 'hit' | 'miss'; sank?: string }) {
  const who = e.by === 'me' ? 'Bạn' : 'Kraken';
  if (e.sank) return `${who} đánh chìm một tàu!`;
  if (e.result === 'hit') return e.by === 'me' ? 'Bạn bắn trúng rồi!' : 'Kraken bắn trúng!';
  return `${who} bắn trượt`;
}

function Legend({ own }: { own?: boolean }) {
  return (
    <>
      <img src={boardArt.legendHit} width={9} height={9} alt="" style={at(78, 524)} />
      <span className="abs replay-legend" style={at(94, 519)}>
        Bắn trúng
      </span>
      <img src={boardArt.miss} width={6} height={6} alt="" style={at(199, 526)} />
      <span className="abs replay-legend" style={at(213, 519)}>
        Bắn trượt
      </span>
      <span className={`replay-legend__ship${own ? ' is-mine' : ''}`} style={at(325, 522, 12, 12)} />
      <span className="abs replay-legend" style={at(345, 519)}>
        {own ? 'Tàu của bạn' : 'Tàu đối thủ'}
      </span>
    </>
  );
}
