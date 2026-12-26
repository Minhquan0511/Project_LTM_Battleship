import { icons } from '../assets';
import { cancelRematch, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

/** Màn chờ đối thủ trả lời lời mời tái đấu */
export function RematchWaitScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const user = useSession((s) => s.user);
  const match = useSession((s) => s.match);
  const to = useSession((s) => s.rematchTo);
  const real = live && user && match && to;
  const meName = real ? user.username : 'Minh Anh';
  const oppName = real ? to.username : 'Kraken';
  const code = real ? match.code : 'BS2048';
  const r = real ? match.result : null;
  const scoreText = r ? `${r.won ? meName : oppName} thắng ${r.won ? r.enemySunk : r.mySunk} : ${r.won ? r.mySunk : r.enemySunk}` : 'Minh Anh thắng 5 : 1';
  // Hủy: gửi REMATCH_CANCEL để server xoá lời xin và báo đối thủ, rồi rời màn chờ
  const cancel = (to: Screen) => (real ? void cancelRematch(to) : onNavigate(to));
  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 26), ...type(16, 22), whiteSpace: 'pre' }}>
        {`TÁI ĐẤU  /  SAU TRẬN ${code}`}
      </p>
      <h1 className="abs" style={{ ...at(48, 64), ...type(36, 42, true) }}>
        Thêm một ván nữa, {oppName} nhé?
      </h1>
      <p className="abs" style={{ ...at(48, 119), ...type(18, 24) }}>
        {real ? 'Yêu cầu đã gửi · Đang chờ đối thủ phản hồi.' : 'Yêu cầu đã gửi lúc 14:44 · Đang chờ đối thủ phản hồi.'}
      </p>

      <section className="v2-box" style={at(48, 180, 880, 600, { background: '#fff' })}>
        <span className="v2-pill v2-center" style={at(244, 22, 388, 44, { borderRadius: 22, paddingTop: 11, ...type(16, 22) })}>
          Đã gửi · Chờ {oppName} nhận lời
        </span>
        {[
          { name: meName, elo: real ? user.elo : 1259, x: 40, tone: '#ddf6f2' },
          { name: oppName, elo: real ? to.elo : 1296, x: 508, tone: '#eae7ff' },
        ].map((p) => (
          <div key={p.name} className="v2-box" style={at(p.x, 100, 328, 238, { background: p.tone })}>
            <span className="v2-avatar" style={at(128, 20, 68.4, 68.4, { borderRadius: 22.8, padding: 13.3 })}>
              <img src={icons.captain42} width={41.8} height={41.8} alt="" />
            </span>
            <span className="abs v2-center" style={{ ...at(0, 111, 324), ...type(30, 36, true) }}>
              {p.name}
            </span>
            <span className="abs v2-center" style={{ ...at(0, 166, 324), ...type(20, 26) }}>
              ELO {p.elo}
            </span>
          </div>
        ))}
        <span className="v2-vs" style={at(387, 177, 102, 74, { borderRadius: 22, ...type(34, 40, true) })}>
          VS
        </span>
        <p className="abs v2-center" style={{ ...at(0, 374, 876), ...type(18, 24) }}>
          Chỉ khi {oppName} chấp nhận, một trận đấu mới mới bắt đầu.
        </p>
        <button type="button" className="v2-btn is-primary" style={at(208, 432, 460, 52, type(18, 24))} onClick={() => (real ? cancel('home2') : onNavigate('victory-saved'))}>
          Hủy yêu cầu
        </button>
        <button type="button" className="v2-btn" style={at(208, 502, 460, 52, type(18, 24))} onClick={() => (real ? cancel('home2') : onNavigate('home2-after-win'))}>
          Về sảnh (hủy yêu cầu)
        </button>
      </section>

      <aside className="v2-box" style={at(952, 180, 440, 600, { background: '#ddf6f2' })}>
        <h2 className="abs" style={{ ...at(22, 22), ...type(28, 34, true) }}>
          Kết quả vẫn nguyên vẹn
        </h2>
        <div className="v2-box" style={at(22, 88, 392, 158, { background: '#fff', borderRadius: 20 })}>
          <span className="abs" style={{ ...at(18, 14), ...type(20, 26, true) }}>
            {code} · Đã hoàn tất
          </span>
          <span className="abs" style={{ ...at(18, 55), ...type(26, 32, true) }}>
            {scoreText}
          </span>
          <span className="abs" style={{ ...at(18, 110), ...type(16, 22) }}>
            {r && !r.saved ? 'Máy chủ chưa lưu được kết quả.' : 'Kết quả và ELO đã được lưu.'}
          </span>
        </div>
        <span className="abs" style={{ ...at(22, 276), ...type(20, 26, true) }}>
          Không xóa kết quả trận trước.
        </span>
        <p className="v2-wrap" style={{ ...at(22, 321, 392), ...type(18, 24) }}>
          Bố trí tàu và hai bàn cờ chỉ được làm mới sau khi đối thủ chấp nhận tái đấu.
        </p>
        <p className="v2-wrap" style={{ ...at(22, 422, 392), ...type(18, 24) }}>
          Hủy yêu cầu hoặc về sảnh sẽ dừng lời mời tái đấu đang chờ.
        </p>
      </aside>
    </div>
  );
}
