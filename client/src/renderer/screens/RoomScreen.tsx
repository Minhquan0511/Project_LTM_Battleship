import { useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { HeroShip } from '../components/HeroShip';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './RoomScreen.css';

type Line = { who: 'system' | 'kraken' | 'me'; text: string };

const RULES: Array<[string, string]> = [
  ['Chế độ', 'Thân thiện'],
  ['Kích thước biển', '10 × 10'],
  ['Số chiến hạm', '5 tàu / người'],
  ['Thời gian mỗi lượt', '30 giây'],
];

/** Vị trí 3 dòng chat gần nhất */
const CHAT_Y = [80, 116, 156];

const WHO_LABEL = { system: 'Hệ thống', kraken: 'Kraken', me: 'Minh Anh' } as const;

/** "03 · Phòng chờ" */
export function RoomScreen({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const [privateRoom, setPrivateRoom] = useState(true);
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState('');
  const [lines, setLines] = useState<Line[]>([
    { who: 'system', text: 'Kraken đã lên boong. Cả hai đã sẵn sàng!' },
    { who: 'kraken', text: 'Ra khơi thôi! Hôm nay mình không nương tay đâu nha.' },
    { who: 'me', text: 'Chấp hết! Chúc bạn may mắn nhé.' },
  ]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText('BS2048');
    } catch {
      /* Clipboard có thể bị chặn – vẫn báo đã chép để không cản người chơi */
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setLines((l) => [...l, { who: 'me' as const, text: draft.trim() }].slice(-3));
    setDraft('');
  };

  return (
    <div className="canvas waiting-room">
      <header className="page-header" style={at(48, 0)}>
        <p className="eyebrow">{'SẢNH CHƠI  /  PHÒNG CHỜ'}</p>
        <h1 className="display page-header__title">Hội đủ thuyền trưởng chưa?</h1>
        <p className="page-header__subtitle">Biển xanh vẫy gọi · Phòng của Minh Anh</p>
      </header>

      <div className="room-code" style={at(1000, 37, 392, 66)}>
        <span className="abs room-code__label" style={at(16, 10)}>
          MÃ PHÒNG
        </span>
        <span className="abs room-code__value" style={at(16, 26)}>
          BS2048
        </span>
        <button type="button" className="room-code__copy" style={at(251, 8, 121, 50)} onClick={copy}>
          {copied ? 'Đã chép ✓' : 'Sao chép'}
        </button>
      </div>

      <CaptainCard x={48} tone="#def6f3" role="BẠN · CHỦ PHÒNG" name="Minh Anh" nameX={150} rank="Bạc II · 1.240 điểm" ping={24} art="room" />
      <CaptainCard x={500} tone="#fff1ce" role="ĐỐI THỦ" name="Kraken" nameX={165} rank="Bạc I · 1.315 điểm" ping={32} art="roomKraken" />
      <span className="room-vs" style={at(462, 273, 52, 52)}>
        VS
      </span>

      <section className="panel" style={at(1000, 144, 392, 430)}>
        <h2 className="abs display room-rules__title" style={at(22, 18)}>
          Luật ra khơi
        </h2>
        {RULES.map(([k, v], i) => (
          <div key={k}>
            <span className="abs room-rules__key" style={at(22, 81 + i * 51)}>
              {k}
            </span>
            <span className="abs room-rules__value" style={at(219, 81 + i * 51)}>
              {v}
            </span>
          </div>
        ))}
        <div className="room-private" style={at(22, 285, 344, 46)}>
          <span>Phòng riêng tư</span>
          <button
            type="button"
            role="switch"
            aria-checked={privateRoom}
            aria-label="Phòng riêng tư"
            className="switch"
            onClick={() => setPrivateRoom((v) => !v)}
          />
        </div>
        <Button variant="primary" width={344} height={50} radius={14} style={at(22, 352, undefined, undefined, { paddingTop: 4 })} onClick={() => onNavigate('setup')}>
          {'Bắt đầu xếp tàu  →'}
        </Button>
      </section>

      <section className="panel panel--soft" style={at(48, 512, 880, 292)}>
        <h2 className="abs display room-chat__title" style={at(22, 16)}>
          Boong tàu tám chuyện
        </h2>
        <span className="abs room-chat__count" style={at(692, 25)}>
          2 / 2 đã tham gia
        </span>
        <hr className="room-chat__rule" style={at(22, 61, 832, 1)} />
        {lines.map((l, i) => (
          <div key={i}>
            <span className={`abs room-chat__who is-${l.who}`} style={at(22, CHAT_Y[i] + (l.who === 'system' ? 0 : 1))}>
              {WHO_LABEL[l.who]}
            </span>
            <span className={`abs room-chat__text${l.who === 'system' ? ' is-system' : ''}`} style={at(114, CHAT_Y[i])}>
              {l.text}
            </span>
          </div>
        ))}
        <form onSubmit={send}>
          <input
            className="room-chat__input"
            style={at(22, 215, 708, 49)}
            placeholder="Gửi lời chào đến đối thủ…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Tin nhắn"
          />
          <button type="submit" className="room-chat__send" style={at(742, 215, 112, 50)}>
            {'Gửi  →'}
          </button>
        </form>
      </section>

      <aside className="room-tip" style={at(1000, 598, 392, 206)}>
        <h2 className="abs display" style={at(22, 18, undefined, undefined, { fontSize: 24 })}>
          Một chút mẹo nhỏ
        </h2>
        <p className="abs room-tip__text" style={at(22, 69)}>
          Đừng gom tàu vào cùng một góc!
          <br />
          Rải hạm đội để đối thủ khó đoán hơn.
        </p>
        <button type="button" className="abs room-tip__leave" style={at(22, 151)} onClick={() => onNavigate('lobby')}>
          {'←  Rời phòng'}
        </button>
      </aside>
    </div>
  );
}

function CaptainCard({
  x,
  tone,
  role,
  name,
  nameX,
  rank,
  ping,
  art,
}: {
  x: number;
  tone: string;
  role: string;
  name: string;
  nameX: number;
  rank: string;
  ping: number;
  art: 'room' | 'roomKraken';
}) {
  return (
    <section className="panel" style={at(x, 144, 428, 344, { background: tone })}>
      <span className="abs room-card__role" style={at(22, 18)}>
        {role}
      </span>
      <span className="room-card__ready" style={at(289, 14, 114, 28)}>
        {'✓  Sẵn sàng'}
      </span>
      <HeroShip variant={art} width={230} height={152.097} className="room-card__art" />
      <span className="abs display room-card__name" style={at(nameX, 213)}>
        {name}
      </span>
      <span className="abs room-card__rank" style={at(141, 261)}>
        {rank}
      </span>
      <hr className="room-card__rule" style={at(22, 297, 380, 1)} />
      <span className="abs room-card__ping" style={at(114, 312)}>
        Kết nối ổn định · {ping} ms
      </span>
    </section>
  );
}
