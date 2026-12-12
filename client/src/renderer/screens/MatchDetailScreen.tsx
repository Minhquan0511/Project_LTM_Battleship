import { FleetBoard } from '../components/FleetBoard';
import { REPLAY_V2, replayState } from '../game/replay';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

const FINAL = replayState(REPLAY_V2, REPLAY_V2.totalTurns);

/**
 * "28 · Chi tiết trận BS2048" và "63 · Phản hồi · Đánh chìm cuối trận":
 * hai bàn cờ cuối trận đã công khai + biên bản do máy chủ lưu.
 */
export function MatchDetailScreen({ onNavigate, justFinished = false }: { onNavigate: (s: Screen) => void; justFinished?: boolean }) {
  const myLeft = 5 - FINAL.sunkMine.size;
  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 18), ...type(16, 22), whiteSpace: 'pre' }}>
        {'KẾT QUẢ ĐÃ LƯU  /  BS2048'}
      </p>
      <h1 className="abs" style={{ ...at(48, 52), ...type(36, 42, true), whiteSpace: 'pre' }}>
        {justFinished ? 'Đã đánh chìm tàu đối phương!' : 'Minh Anh chiến thắng!  5 : 1'}
      </h1>
      <p className="abs" style={{ ...at(48, 109), ...type(16, 22) }}>
        {justFinished
          ? 'Lượt cuối #64 · Máy chủ xác nhận Minh Anh thắng 5 : 1. Kết quả đã được lưu.'
          : 'Số tàu đánh chìm: Minh Anh 5 · Kraken 1. Vị trí hai hạm đội đã được công khai sau trận.'}
      </p>

      <BoardPanel x={48} tone="#fff" title={`Minh Anh · ${FINAL.sunkMine.size} tàu đã chìm`} sub={`Còn ${myLeft} tàu chưa chìm`}>
        <FleetBoard tone="home" variant="v2" label="Bàn cờ cuối của Minh Anh" fleet={REPLAY_V2.myFleet} shots={FINAL.onMe} sunk={FINAL.sunkMine} />
      </BoardPanel>
      <BoardPanel x={568} tone="#fff3cf" title={`Kraken · ${FINAL.sunkEnemy.size} tàu đã chìm`} sub="Không còn tàu nguyên vẹn">
        <FleetBoard tone="enemy" variant="v2" label="Bàn cờ cuối của Kraken" fleet={REPLAY_V2.enemyFleet} shots={FINAL.onEnemy} sunk={FINAL.sunkEnemy} />
      </BoardPanel>

      <aside className="v2-box" style={at(1088, 164, 304, 550, { background: '#ddf6f2' })}>
        <h2 className="abs" style={{ ...at(18, 18), ...type(26, 32, true) }}>
          Biên bản trận đấu
        </h2>
        {[
          { y: 75, t: 'BẮT ĐẦU', s: 16, lh: 22 },
          { y: 103, t: '29/11/2026\n14:32:12', s: 18, lh: 24 },
          { y: 172, t: 'KẾT THÚC', s: 16, lh: 22 },
          { y: 200, t: '29/11/2026\n14:42:00', s: 18, lh: 24 },
          { y: 323, t: 'Lý do kết thúc\nToàn bộ tàu Kraken đã chìm.', s: 16, lh: 22 },
          { y: 400, t: 'Minh Anh\n1240 → 1259  (+19)', s: 18, lh: 24 },
          { y: 474, t: 'Kraken\n1315 → 1296  (−19)', s: 18, lh: 24 },
        ].map((r) => (
          <p key={r.y} className="abs" style={{ ...at(18, r.y), ...type(r.s, r.lh), whiteSpace: 'pre' }}>
            {r.t}
          </p>
        ))}
        <p className="abs" style={{ ...at(18, 272), ...type(20, 26, true), whiteSpace: 'pre' }}>
          {'Thời lượng  09:48'}
        </p>
      </aside>

      <p className="abs" style={{ ...at(48, 733), ...type(16, 22) }}>
        Hạm đội minh họa có thể cấu hình: 5 tàu (5, 4, 3, 3, 2 ô) mỗi bên.
      </p>
      {justFinished ? (
        <>
          <button type="button" className="v2-btn is-primary" style={at(652, 774, 370, 48, type(16, 22))} onClick={() => onNavigate('victory-saved')}>
            Xem kết quả
          </button>
          <button type="button" className="v2-btn" style={at(1046, 774, 346, 48, type(16, 22))} onClick={() => onNavigate('replay2-start')}>
            Xem lại trận đấu
          </button>
        </>
      ) : (
        <>
          <button type="button" className="v2-btn is-primary" style={at(652, 774, 370, 48, type(16, 22))} onClick={() => onNavigate('replay2-start')}>
            Xem lại trận đấu
          </button>
          <button type="button" className="v2-btn" style={at(1046, 774, 346, 48, type(16, 22))} onClick={() => onNavigate('history2')}>
            Về lịch sử
          </button>
        </>
      )}
    </div>
  );
}

function BoardPanel({ x, tone, title, sub, children }: { x: number; tone: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="v2-box" style={at(x, 164, 496, 550, { background: tone })}>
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
