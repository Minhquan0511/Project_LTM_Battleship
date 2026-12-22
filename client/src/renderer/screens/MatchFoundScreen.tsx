import { icons } from '../assets';
import { HeroShip } from '../components/HeroShip';
import { useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

const center = (top: number, size: number, lh: number, display = false) => ({ ...at(0, top, 1440), ...type(size, lh, display), textAlign: 'center' as const });

/** Màn Đã tìm thấy đối thủ, dữ liệu thật lấy từ MATCH_START */
export function MatchFoundScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const user = useSession((s) => s.user);
  const match = useSession((s) => s.match);
  const real = live && user && match;
  if (live && !real) return null;
  const players = real
    ? [
        { name: user.username, elo: user.elo, x: 64, tone: '#ffffff' },
        { name: match.opponent.username, elo: match.opponent.elo, x: 768, tone: '#eae7ff' },
      ]
    : [
        { name: 'Minh Anh', elo: 1240, x: 64, tone: '#ffffff' },
        { name: 'Kraken', elo: 1315, x: 768, tone: '#eae7ff' },
      ];
  return (
    <div className="canvas">
      <p className="abs" style={center(30, 16, 22)}>
        MÁY CHỦ ĐÃ XÁC NHẬN
      </p>
      <h1 className="abs" style={center(65, 36, 42, true)}>
        Đối thủ đã sẵn sàng. Ra khơi thôi!
      </h1>
      <p className="abs" style={center(120, 18, 24)}>
        Trận đấu của bạn đã được ghép thành công.
      </p>

      <section className="v2-box" style={at(112, 178, 1216, 346, { background: '#ddf6f2' })}>
        {players.map((p) => (
          <div key={p.name} className="v2-box" style={at(p.x, 38, 380, 266, { background: p.tone })}>
            <span className="v2-avatar" style={at(150, 22, 75.6, 75.6, { borderRadius: 25.2, padding: 14.7 })}>
              <img src={icons.captain46} width={46.2} height={46.2} alt="" />
            </span>
            <span className="abs v2-center" style={{ ...at(0, 117, 376), ...type(32, 38, true) }}>
              {p.name}
            </span>
            <span className="abs v2-center" style={{ ...at(0, 168, 376), ...type(20, 26) }}>
              ELO {p.elo}
            </span>
            <span className="abs v2-center" style={{ ...at(0, 213, 376), ...type(16, 22) }}>
              Đã xác nhận tham gia
            </span>
          </div>
        ))}
        <span className="v2-vs" style={at(521, 104, 170, 134, { borderRadius: 40, ...type(64, 70, true) })}>
          VS
        </span>
      </section>

      <section className="v2-box" style={at(238, 550, 964, 102, { background: '#fff' })}>
        <span className="abs" style={{ ...at(22, 16), ...type(20, 26, true) }}>
          {real ? `PHÒNG ${match.code}` : 'PHÒNG BS2048'}
        </span>
        <span className="abs" style={{ ...at(358, 18), ...type(18, 24) }}>
          Bàn cờ 10 × 10
        </span>
        <span className="abs" style={{ ...at(698, 18), ...type(18, 24) }}>
          30 giây / lượt
        </span>
        <span className="abs" style={{ ...at(22, 59), ...type(16, 22) }}>
          Cấu hình hạm đội sẽ theo dữ liệu máy chủ khi vào bước xếp tàu.
        </span>
      </section>

      <button type="button" className="v2-btn is-primary" style={at(520, 684, 400, 56, { borderRadius: 16, ...type(20, 26) })} onClick={() => onNavigate('setup2-empty')}>
        {'Vào trận  →'}
      </button>
      <p className="abs" style={center(762, 16, 22)}>
        Trận đã được xác nhận · Không thể hủy ghép trận ở bước này.
      </p>
      <HeroShip variant="found" width={235.6} height={155.8} className="v2-found-art" />
    </div>
  );
}
