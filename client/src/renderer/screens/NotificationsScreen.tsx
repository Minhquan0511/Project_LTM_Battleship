import { useState } from 'react';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

interface Note {
  id: string;
  mark: string;
  tone: string;
  title: string;
  text: string;
  time: string;
  action?: { label: string; tone?: string; to: Screen };
}

const NOTES: Note[] = [
  { id: 'incoming', mark: '+', tone: '#ddf6f2', title: 'Lời thách đấu mới', text: 'Hải Âu muốn so tài cùng bạn. Lời mời đang chờ phản hồi.', time: '14:45' },
  { id: 'rematch', mark: '↻', tone: '#eae7ff', title: 'Yêu cầu tái đấu đang chờ', text: 'Bạn đã gửi yêu cầu tái đấu tới Kraken sau trận BS2048.', time: '14:44', action: { label: 'Xem yêu cầu', tone: '#eae7ff', to: 'rematch-wait' } },
  { id: 'completed', mark: '5:1', tone: '#fff3cf', title: 'Trận đấu đã hoàn tất', text: 'BS2048 · Minh Anh thắng Kraken 5:1. Kết quả đã được lưu.', time: '14:42', action: { label: 'Xem BS2048', to: 'match-detail' } },
  { id: 'restored', mark: '✓', tone: '#ddf6f2', title: 'Kết nối đã khôi phục', text: 'Đã kết nối lại với máy chủ trong trận BS2048.', time: '14:40', action: { label: 'Xem kết nối', tone: '#ddf6f2', to: 'battle2-restored' } },
  { id: 'error', mark: '!', tone: '#ffe5df', title: 'Lỗi máy chủ', text: 'Không tải được danh sách người chơi tại thời điểm này.', time: '14:39', action: { label: 'Thử tải lại', tone: '#ffe5df', to: 'home2' } },
  { id: 'found', mark: 'VS', tone: '#fff3cf', title: 'Đã tìm thấy đối thủ', text: 'Máy chủ đã ghép Minh Anh với Kraken · Trận BS2048.', time: '14:32', action: { label: 'Xem BS2048', to: 'match-detail' } },
  { id: 'accepted', mark: '✓', tone: '#ddf6f2', title: 'Lời thách đấu được chấp nhận', text: 'Kraken đã nhận lời mời. Trận BS2048 được xác nhận.', time: '14:31', action: { label: 'Xem BS2048', to: 'match-detail' } },
  { id: 'rejected', mark: '×', tone: '#eae7ff', title: 'Lời thách đấu bị từ chối', text: 'Hải Đăng đã từ chối lời mời trước đó của bạn.', time: '14:26', action: { label: 'Tìm đối thủ', to: 'players' } },
  { id: 'surrender', mark: 'KẾT', tone: '#fff3cf', title: 'Đối thủ đã đầu hàng', text: 'BS2039 · Sóng Xanh đầu hàng. Bạn thắng trận đấu này.', time: '14:18', action: { label: 'Xem BS2039', to: 'history2' } },
];

/** "30 · Trung tâm thông báo" */
export function NotificationsScreen({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const [notes, setNotes] = useState(NOTES);

  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 24), ...type(16, 22) }}>
        NHẬT KÝ CỦA THUYỀN TRƯỞNG
      </p>
      <h1 className="abs" style={{ ...at(48, 59), ...type(36, 42, true) }}>
        Trung tâm thông báo
      </h1>
      <p className="abs" style={{ ...at(48, 112), ...type(16, 22) }}>
        29/11/2026 · Mới nhất trước · Minh Anh / ELO 1259
      </p>

      <section className="v2-box" style={at(48, 158, 1344, 654, { background: '#fff' })} aria-label="Thông báo">
        {notes.map((n, i) => (
          <article key={n.id} className="v2-row" style={at(10, 7 + i * 71, 1320, 68, { background: n.id === 'incoming' ? '#f0faff' : '#fff', borderRadius: 14 })}>
            <span className="abs v2-center" style={{ ...at(12, 10, 52, 48), ...type(16, 22), background: n.tone, borderRadius: 14, paddingTop: 13 }}>
              {n.mark}
            </span>
            <h2 className="abs" style={{ ...at(82, 6), ...type(21, 27, true) }}>
              {n.title}
            </h2>
            <p className="abs" style={{ ...at(82, 39), ...type(16, 22) }}>
              {n.text}
            </p>
            <span className="abs" style={{ ...at(936, 10), ...type(16, 22) }}>
              Hôm nay
              <br />
              {n.time}
            </span>
            {n.action ? (
              <button
                type="button"
                className="v2-btn"
                style={at(1066, 14, 240, 40, { ...type(16, 22), borderRadius: 12, background: n.action.tone ?? '#fff' })}
                onClick={() => onNavigate(n.action!.to)}
              >
                {n.action.label}
              </button>
            ) : (
              <>
                <button type="button" className="v2-btn is-primary" style={at(1066, 14, 116, 40, { ...type(16, 22), borderRadius: 12 })} onClick={() => onNavigate('match-found')}>
                  Nhận lời
                </button>
                <button
                  type="button"
                  className="v2-btn"
                  style={at(1190, 14, 116, 40, { ...type(16, 22), borderRadius: 12 })}
                  onClick={() => setNotes((l) => l.filter((x) => x.id !== n.id))}
                >
                  Từ chối
                </button>
              </>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
