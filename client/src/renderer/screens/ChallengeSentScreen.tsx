import { useEffect, useState } from 'react';
import { icons } from '../assets';
import { cancelChallenge, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { type } from '../styles/type';
import './V2Common.css';

const STEPS = [
  { n: '01', title: 'Đang chờ phản hồi', text: 'Lời thách đấu đã gửi tới Kraken.' },
  { n: '02', title: 'Được chấp nhận', text: 'Máy chủ xác nhận đối thủ và trận đấu.' },
  { n: '03', title: 'Xếp hạm đội', text: 'Chỉ bắt đầu sau khi lời mời được nhận.' },
];

const p2 = (n: number) => String(n).padStart(2, '0');
const sentText = (ms: number) => {
  const d = new Date(ms);
  return `Đã gửi lúc ${p2(d.getHours())}:${p2(d.getMinutes())} · ${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/**
 * Màn Thách đấu đã gửi.
 * Xem thiết kế: Kraken nhận lời sau 8 giây (giả lập).
 * Dữ liệu thật: chờ server gửi MATCH_START (được nhận) hoặc CHALLENGE_CANCELLED (bị từ chối).
 */
export function ChallengeSentScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const [step, setStep] = useState(0);
  const outgoing = useSession((s) => s.outgoing);
  const real = live && outgoing;
  const name = real ? outgoing.to.username : 'Kraken';
  const STEPS_SHOWN = STEPS.map((s, i) => (i === 0 ? { ...s, text: `Lời thách đấu đã gửi tới ${name}.` } : s));

  useEffect(() => {
    if (live) return;
    const t1 = window.setTimeout(() => setStep(1), 8000);
    const t2 = window.setTimeout(() => onNavigate('match-found'), 9500);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onNavigate, live]);

  if (live && !outgoing) return null;

  return (
    <div className="canvas">
      <p className="abs" style={{ ...at(48, 30), ...type(16, 22) }}>
        THÁCH ĐẤU TRỰC TIẾP
      </p>
      <h1 className="abs" style={{ ...at(48, 66), ...type(36, 42, true) }}>
        {step === 0 ? 'Lời mời đã căng buồm!' : `${name} đã nhận lời!`}
      </h1>
      <p className="abs" style={{ ...at(48, 120), ...type(18, 24) }}>
        {step === 0 ? `Chờ ${name} phản hồi lời thách đấu của bạn.` : 'Máy chủ đang tạo phòng cho hai bạn…'}
      </p>

      <section className="v2-box" style={at(48, 184, 856, 578, { background: '#fff' })} aria-live="polite">
        <span className="v2-pill v2-center" style={at(258, 24, 336, 42, { borderRadius: 20, paddingTop: 10, ...type(16, 22) })}>
          {step === 0 ? 'Đã gửi · Đang chờ phản hồi' : 'Đã chấp nhận · Đang vào phòng'}
        </span>
        <span className="v2-avatar" style={at(383, 104, 86.4, 86.4, { borderRadius: 28.8, padding: 16.8 })}>
          <img src={icons.captain53} width={52.8} height={52.8} alt="" />
        </span>
        <span className="abs v2-center" style={{ ...at(0, 208, 852), ...type(36, 42, true) }}>
          {name}
        </span>
        <span className="abs v2-center" style={{ ...at(0, 263, 852), ...type(20, 26), whiteSpace: 'pre' }}>
          {`ELO ${real ? outgoing.to.elo : 1315}  ·  Đang online`}
        </span>
        <span className="abs v2-center" style={{ ...at(0, 313, 852), ...type(16, 22) }}>
          {real ? sentText(outgoing.at) : 'Đã gửi lúc 14:31 · 29/11/2026'}
        </span>
        <span className="abs v2-center" style={{ ...at(0, 361, 852), ...type(16, 22) }}>
          Lời mời sẽ cập nhật khi đối thủ chấp nhận hoặc từ chối.
        </span>
        <button type="button" className="v2-btn is-primary" style={at(216, 411, 420, 52, { ...type(18, 24) })} onClick={() => (live ? cancelChallenge('players') : onNavigate('players'))}>
          Hủy lời mời
        </button>
        <button type="button" className="v2-btn" style={at(216, 479, 420, 52, { ...type(18, 24) })} onClick={() => (live ? cancelChallenge('home2') : onNavigate('home2'))}>
          {'Hủy lời mời & về sảnh'}
        </button>
      </section>

      <aside className="v2-box" style={at(932, 184, 460, 578, { background: '#eae7ff' })}>
        <h2 className="abs" style={{ ...at(22, 22), ...type(30, 36, true) }}>
          Hành trình vào trận
        </h2>
        {STEPS_SHOWN.map((s, i) => (
          <div key={s.n}>
            <span className="v2-step v2-center" style={at(22, 98 + i * 128, 52, 48, { background: i <= step ? '#fff3cf' : '#fff', ...type(18, 24), paddingTop: 10 })}>
              {s.n}
            </span>
            <span className="abs" style={{ ...at(92, 98 + i * 128), ...type(22, 28, true) }}>
              {s.title}
            </span>
            <span className="abs" style={{ ...at(92, 138 + i * 128), ...type(16, 22) }}>
              {s.text}
            </span>
          </div>
        ))}
        <p className="abs" style={{ ...at(22, 495), ...type(16, 22) }}>
          Chưa có trận đấu được tạo khi lời mời còn đang chờ.
        </p>
      </aside>
    </div>
  );
}
