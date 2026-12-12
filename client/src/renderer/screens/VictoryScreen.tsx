import { useState } from 'react';
import { icons } from '../assets';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Screen } from '../screenIds';
import { Button } from '../components/Button';
import { formatClock } from '../game/battle';
import type { MatchResult } from './BattleScreen';
import './VictoryScreen.css';

const fmt = (n: number) => n.toLocaleString('vi-VN');

// Giá trị đúng như khung "06 · Kết quả chiến thắng"
const DESIGN_RESULT: MatchResult = {
  winner: 'player',
  durationSec: 9 * 60 + 48,
  shots: 32,
  hits: 17,
  playerShipsLeft: 4,
  enemyShipsSunk: 5,
  playerShipsSunk: 1,
};

// Giấy mừng: tâm (x, y) theo khung 1440, cạnh, màu
const CONFETTI: Array<[number, number, number, string]> = [
  [205.3, 98.4, 14, '#ffb098'],
  [337.6, 187.4, 10, '#51d3cb'],
  [1140.6, 111.9, 16, '#b7a5ee'],
  [1237.3, 223.7, 11, '#ffd35a'],
  [168, 381.2, 9, '#b7a5ee'],
  [1288.6, 438.4, 10, '#51d3cb'],
  [275, 678.9, 12, '#ffb098'],
  [1195.3, 710.9, 8, '#ffd35a'],
];

/** Giá trị đúng như khung "20 · Kết quả thua trận" */
export const DESIGN_DEFEAT: MatchResult = {
  winner: 'enemy',
  durationSec: 9 * 60 + 48,
  shots: 29,
  hits: 8,
  playerShipsLeft: 0,
  enemyShipsSunk: 1,
  playerShipsSunk: 5,
};

export function VictoryScreen({
  result,
  playerName,
  onNavigate,
  rematchInvite = false,
}: {
  result: MatchResult | null;
  playerName: string;
  onNavigate: (s: Screen) => void;
  /** Khung 18: Kraken gửi lời mời tái đấu */
  rematchInvite?: boolean;
}) {
  const [invite, setInvite] = useState(rematchInvite);
  const r = result ?? DESIGN_RESULT;
  const won = r.winner === 'player';
  const accuracy = r.shots ? Math.round((r.hits / r.shots) * 100) : 0;
  const eloDelta = won ? 19 : -13;
  const eloBefore = 1240;

  const stats = [
    { value: formatClock(r.durationSec), label: 'Thời gian trận' },
    { value: String(r.shots), label: 'Phát bắn' },
    { value: `${accuracy}%`, label: 'Tỉ lệ bắn trúng' },
    { value: `${r.playerShipsLeft} / 5`, label: 'Tàu sống sót' },
  ];

  return (
    <div className="victory">
      {won &&
        CONFETTI.map(([x, y, size, color], i) => (
          <span
            key={i}
            className="victory__confetti"
            style={{ left: x - 48 - size / 2, top: y - size / 2, width: size, height: size, background: color }}
            aria-hidden="true"
          />
        ))}

      {won ? (
        <div className="victory__medal">
          <img src={icons.trophyCup} width={96} height={96} alt="" />
        </div>
      ) : (
        <div className="victory__medal is-defeat">
          <img src={icons.lifebuoy} width={88} height={88} alt="" />
        </div>
      )}
      <h1 className="display victory__title">{won ? 'Chiến thắng rồi, thuyền trưởng!' : 'Sóng lớn hôm nay, gỡ lại ngày mai!'}</h1>
      <p className="victory__subtitle">
        {won
          ? 'Bạn đã đánh chìm toàn bộ hạm đội của Kraken. Một trận đấu tuyệt vời!'
          : 'Kraken đã đánh chìm toàn bộ hạm đội của bạn. Đừng bỏ cuộc nhé!'}
      </p>

      <section className="summary">
        <span className="summary__mode">{'THÂN THIỆN  ·  PHÒNG BS2048'}</span>
        <div className="summary__scoreline">
          <div className={`summary__side${won ? ' is-winner' : ''}`}>
            <span className="display summary__name">{playerName}</span>
            <span className="summary__tag">{won ? 'NGƯỜI CHIẾN THẮNG' : 'HẸN PHỤC THÙ NHÉ!'}</span>
          </div>
          <div className="summary__score">
            <span className="display summary__score-value">{`${r.enemyShipsSunk}   :   ${r.playerShipsSunk}`}</span>
            <span className="summary__score-label">CHIẾN HẠM ĐÃ ĐÁNH CHÌM</span>
          </div>
          <div className={`summary__side summary__side--right${won ? '' : ' is-winner'}`}>
            <span className="display summary__name">Kraken</span>
            <span className="summary__tag">{won ? 'HẸN PHỤC THÙ NHÉ!' : 'NGƯỜI CHIẾN THẮNG'}</span>
          </div>
        </div>
        <hr className="summary__divider" />
        <dl className="summary__stats">
          {stats.map((s) => (
            <div key={s.label} className="summary__stat">
              <dd className="display">{s.value}</dd>
              <dt>{s.label}</dt>
            </div>
          ))}
        </dl>
      </section>

      {won ? (
        <section className="loot">
          <div className="loot__intro">
            <h2 className="display loot__title">Chiến lợi phẩm</h2>
            <p className="loot__sub">Bạn xứng đáng với điều này!</p>
          </div>
          <div className="loot__elo">
            <span className="loot__elo-value">{`+${eloDelta} ELO`}</span>
            <span className="loot__elo-range">{`${fmt(eloBefore)} → ${fmt(eloBefore + eloDelta)}`}</span>
          </div>
          <div className="loot__coins">{'★  +80 xu'}</div>
          <div className="loot__xp">+120 kinh nghiệm</div>
        </section>
      ) : (
        <section className="loot">
          <div className="loot__intro">
            <h2 className="display loot__title">Thay đổi ELO</h2>
            <p className="loot__sub">Kết quả trận đã được lưu.</p>
          </div>
          <span aria-hidden="true" />
          <div className="loot__coins is-loss">{`−${Math.abs(eloDelta)} ELO`}</div>
          <div className="loot__xp">{`${fmt(eloBefore)} → ${fmt(eloBefore + eloDelta)} ELO`}</div>
        </section>
      )}

      <div className="victory__actions">
        <Button variant="primary" pop width={282} height={54} radius={14} fontSize={16} onClick={() => onNavigate('setup')}>
          Chơi lại với Kraken
        </Button>
        <Button variant="secondary" pop width={220} height={54} radius={14} fontSize={16} onClick={() => onNavigate('lobby')}>
          Về sảnh chơi
        </Button>
        <Button variant="mint" pop width={174} height={54} radius={14} fontSize={16} onClick={() => onNavigate('replay')}>
          Xem lại trận
        </Button>
      </div>
      {invite && (
        <ConfirmDialog
          tone="#fff1ce"
          detailInk="#8d793a"
          icon={icons.rematch}
          title="Lại một trận nữa nhé?"
          subtitle="Kraken · 1.296 ELO muốn tái đấu với bạn."
          detail={
            <>
              <p>Hai người sẽ xếp lại tàu và bắt đầu một trận mới.</p>
              <p className="dialog__detail-small">Lời mời tự hủy nếu một người rời sảnh hoặc vào trận khác.</p>
            </>
          }
          actions={[
            { label: 'Từ chối', variant: 'secondary', onClick: () => setInvite(false) },
            { label: 'Chấp nhận tái đấu', variant: 'primary', onClick: () => onNavigate('setup') },
          ]}
          footnote="Quyết định của bạn sẽ được gửi tới đối thủ."
          onDismiss={() => setInvite(false)}
        />
      )}
    </div>
  );
}
