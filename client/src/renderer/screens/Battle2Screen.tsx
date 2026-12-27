import { useEffect, useMemo, useRef, useState } from 'react';
import { boardArt, icons } from '../assets';
import { Board, CellMark, ShotMark } from '../components/Board';
import { NetLabel } from '../components/NetLabel';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { BoardShip } from '../components/Ship';
import type { Shots } from '../game/battle';
import { KRAKEN_V2, SEED_ENEMY_SHOTS, SEED_PLAYER_SHOTS_V2, chooseEnemyShot, fire, formatClock, occupiedCells, shipsAfloat, sunkShips } from '../game/battle';
import type { Fleet, ShipId } from '../game/fleet';
import { SHIPS, cellKey, coordLabel } from '../game/fleet';
import { fmt } from '../data/players';
import { AI_NAMES } from '../net/convert';
import { enemyAfloat, fire as liveFire, leaveMatch, surrender as liveSurrender, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import { Legend } from './BattleScreen';
import './BattleScreen.css';
import './Battle2Screen.css';

const CELL = 36;
const TURN_SECONDS = 30;
const RECONNECT_SECONDS = 60;

export type Battle2Phase = 'turn' | 'processing' | 'result' | 'enemy' | 'ai-thinking' | 'timeout';
export type Battle2Overlay = 'disconnected' | 'expired' | 'surrender' | null;
type SideCard = 'players' | 'chat' | 'restored';

interface Props {
  fleet: Fleet;
  mode: 'online' | 'ai';
  onNavigate: (s: Screen) => void;
  initialPhase?: Battle2Phase;
  initialOverlay?: Battle2Overlay;
  /** Thẻ cuối cột phải trong lượt của bạn */
  turnCard?: SideCard;
  /** Viết hoa tiêu đề bàn cờ: "BÀN CỜ CỦA TÔI / ĐỐI PHƯƠNG" */
  boardCaps?: boolean;
  modeLabel?: string;
  /** Dữ liệu thật: lượt, phát bắn, kết quả đều lấy từ server (session.ts) */
  live?: boolean;
}

interface LogEntry {
  coord: string;
  text: string;
  turn: number;
  tone: 'enemy-hit' | 'player-hit' | 'miss';
}

function seed(fleet: Fleet, cells: Array<[number, number]>): Shots {
  return cells.reduce<Shots>((acc, [c, r]) => fire(fleet, acc, c, r), {});
}

const H7 = { col: 7, row: 6 };

/**
 * Màn trận đấu. Mỗi lượt đi qua các trạng thái:
 * lượt của bạn → đang xử lý → kết quả → lượt đối phương (hoặc AI đang nghĩ).
 * Ngoài ra có: hết giờ, mất kết nối, đã khôi phục, hết hạn kết nối lại, xác nhận đầu hàng.
 */
export function Battle2Screen({ fleet: designFleet, mode, onNavigate, initialPhase = 'turn', initialOverlay = null, turnCard = 'players', boardCaps = false, modeLabel, live = false }: Props) {
  const match = useSession((s) => s.match);
  const user = useSession((s) => s.user);
  const net = useSession((s) => s.net);
  /** Đang hiển thị trận thật (đã đăng nhập và server đã gửi MATCH_BEGIN) */
  const real = live && !!match && match.started && !!user;
  const [, tick] = useState(0);
  const netDown = real && net.state !== 'connected';

  useEffect(() => {
    if (!real) return;
    const id = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [real]);

  const fleet = real ? match.myFleet : designFleet;
  const opponent = real ? match.opponent.username : mode === 'ai' ? 'Hoa tiêu · AI' : 'Kraken';
  const shortOpp = real ? opponent.replace(' · AI', '') : mode === 'ai' ? 'Hoa tiêu' : 'Kraken';
  const meName = real ? user.username : 'Minh Anh';
  const code = real ? match.code : mode === 'ai' ? 'AI0086' : 'BS2048';
  const aiInfo = real && match.aiLevel ? AI_NAMES[match.aiLevel] : null;

  const [phase, setPhase] = useState<Battle2Phase>(initialPhase);
  const [overlay, setOverlay] = useState<Battle2Overlay>(initialOverlay);
  const [card, setCard] = useState<SideCard>(turnCard);
  const [playerShots, setPlayerShots] = useState<Shots>(() => {
    const base = seed(KRAKEN_V2, SEED_PLAYER_SHOTS_V2);
    return initialPhase === 'result' ? fire(KRAKEN_V2, base, H7.col, H7.row) : base;
  });
  const [enemyShots, setEnemyShots] = useState<Shots>(() => seed(fleet, SEED_ENEMY_SHOTS));
  const [target, setTarget] = useState<{ col: number; row: number } | null>(
    // Trận thật: chưa chọn ô nào; xem thiết kế: ô H7 như Figma
    real || initialPhase === 'enemy' || initialPhase === 'timeout' || initialPhase === 'ai-thinking' ? null : H7,
  );
  const [lastShot, setLastShot] = useState<{ col: number; row: number } | null>(initialPhase === 'result' || initialPhase === 'ai-thinking' ? H7 : null);
  const [secondsLeft, setSecondsLeft] = useState(initialPhase === 'timeout' ? TURN_SECONDS : 24);
  const [elapsed, setElapsed] = useState(6 * 60 + 42);
  const [reconnectLeft, setReconnectLeft] = useState(RECONNECT_SECONDS);
  const [turnNumber, setTurnNumber] = useState(18);
  const [log, setLog] = useState<LogEntry[]>(() => {
    const h5 = occupiedCells(fleet).has(cellKey(7, 4));
    return [
      { coord: 'H5', text: h5 ? `${opponent} bắn trúng!` : `${opponent} bắn trượt`, turn: 18, tone: h5 ? 'enemy-hit' : 'miss' },
      { coord: 'H6', text: 'Bạn bắn trúng rồi!', turn: 17, tone: 'player-hit' },
      { coord: 'E9', text: `${opponent} bắn trượt`, turn: 16, tone: 'miss' },
    ];
  });
  const [chat, setChat] = useState([
    { from: 'opponent' as const, text: 'Nước đi hay đấy!' },
    { from: 'me' as const, text: 'Còn bất ngờ nữa nha!' },
  ]);
  const [draft, setDraft] = useState('');
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const enemySunk = useMemo(() => sunkShips(KRAKEN_V2, playerShots), [playerShots]);
  const playerSunk = useMemo(() => sunkShips(fleet, enemyShots), [fleet, enemyShots]);
  const enemyOwner = useMemo(() => occupiedCells(KRAKEN_V2), []);
  const addLog = (e: LogEntry) => setLog((l) => [e, ...l].slice(0, 3));

  // Đồng hồ: dừng khi có lớp phủ; lượt của bạn đếm ngược (chỉ dùng khi xem thiết kế)
  useEffect(() => {
    if (real) return;
    const id = window.setInterval(() => {
      const ov = overlayRef.current;
      if (ov === 'disconnected') {
        setReconnectLeft((s) => {
          if (s <= 1) setOverlay('expired');
          return Math.max(0, s - 1);
        });
        return;
      }
      if (ov) return;
      setElapsed((s) => s + 1);
      if (phaseRef.current === 'turn') setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [real]);

  // Hết giờ lượt khi xem thiết kế (trận thật: server gửi TURN_TIMEOUT)
  useEffect(() => {
    if (real) return;
    if (phase === 'turn' && secondsLeft === 0) {
      setTarget(null);
      setPhase('timeout');
      setSecondsLeft(TURN_SECONDS);
    }
  }, [phase, secondsLeft, real]);

  // Chuyển trạng thái theo thời gian (giả lập phản hồi máy chủ khi xem thiết kế)
  useEffect(() => {
    if (overlay || real) return;
    let t: number | undefined;
    if (phase === 'processing' && target) {
      t = window.setTimeout(() => {
        const next = fire(KRAKEN_V2, playerShots, target.col, target.row);
        const key = cellKey(target.col, target.row);
        const hit = next[key] === 'hit';
        const sank = sunkShips(KRAKEN_V2, next).size > enemySunk.size;
        setPlayerShots(next);
        setLastShot(target);
        setTarget(null);
        addLog({ coord: coordLabel(target.col, target.row), text: sank ? 'Bạn đánh chìm một tàu!' : hit ? 'Bạn bắn trúng rồi!' : 'Bạn bắn trượt', turn: turnNumber, tone: hit ? 'player-hit' : 'miss' });
        if (shipsAfloat(KRAKEN_V2, next) === 0) {
          window.setTimeout(() => onNavigate(mode === 'ai' ? 'ai-result' : 'final-sink'), 900);
          return;
        }
        setPhase('result');
      }, 900);
    } else if (phase === 'result' || phase === 'timeout') {
      t = window.setTimeout(() => setPhase(mode === 'ai' ? 'ai-thinking' : 'enemy'), phase === 'result' ? 1500 : 2000);
    } else if (phase === 'enemy' || phase === 'ai-thinking') {
      t = window.setTimeout(() => {
        const [c, r] = chooseEnemyShot(fleet, enemyShots);
        const next = fire(fleet, enemyShots, c, r);
        const hit = next[cellKey(c, r)] === 'hit';
        const sank = sunkShips(fleet, next).size > playerSunk.size;
        setEnemyShots(next);
        addLog({ coord: coordLabel(c, r), text: sank ? `${opponent} đánh chìm tàu bạn!` : hit ? `${opponent} bắn trúng!` : `${opponent} bắn trượt`, turn: turnNumber, tone: hit ? 'enemy-hit' : 'miss' });
        if (shipsAfloat(fleet, next) === 0) {
          window.setTimeout(() => onNavigate('defeat2'), 900);
          return;
        }
        setTurnNumber((n) => n + 1);
        setSecondsLeft(TURN_SECONDS);
        setLastShot(null);
        setPhase('turn');
      }, 1800);
    }
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, overlay]);

  const vPhase: Battle2Phase = real ? match.phase : phase;
  const vPlayerShots: Shots = real ? match.myShots : playerShots;
  const vEnemyShots: Shots = real ? match.enemyShots : enemyShots;
  const vLastShot = real ? match.lastShot : lastShot;
  const vLog = real ? match.log : log;
  const vTurn = real ? match.moveNo + 1 : turnNumber;
  const now = Date.now();
  /** Trận tạm dừng thì hai đồng hồ đứng yên ở frozenAt */
  const clockNow = (real && match.frozenAt) || now;
  const secondsUntil = (t: number | null) => (t ? Math.max(0, Math.ceil((t - clockNow) / 1000)) : 0);
  const vSeconds = real ? secondsUntil(match.turnDeadline) : secondsLeft;
  const vElapsed = real ? Math.max(0, Math.floor((clockNow - match.startedAt) / 1000)) : elapsed;
  const vReconnectLeft = real ? (match.downAt ? Math.max(0, RECONNECT_SECONDS - Math.floor((now - match.downAt) / 1000)) : RECONNECT_SECONDS) : reconnectLeft;
  const vOverlay: Battle2Overlay = real
    ? overlay === 'surrender'
      ? 'surrender'
      : netDown
        ? vReconnectLeft === 0
          ? 'expired'
          : 'disconnected'
        : null
    : overlay;
  const opponentOnline = real ? match.opponentOnline : true;
  const vEnemySunk = real ? new Set(Object.keys(match.enemySunkFleet) as ShipId[]) : enemySunk;
  const vEnemyOwner = real ? occupiedCells(match.enemySunkFleet) : enemyOwner;
  const vPlayerSunk = real ? sunkShips(fleet, vEnemyShots) : playerSunk;
  const enemyAfloatCount = real ? enemyAfloat(match) : shipsAfloat(KRAKEN_V2, playerShots);

  // Trận thật: kết quả về thì bỏ ô ngắm; khôi phục phiên thì hiện thẻ "Kết nối đã khôi phục"
  useEffect(() => {
    if (real && vPhase !== 'turn' && vPhase !== 'processing') setTarget(null);
  }, [real, vPhase]);
  useEffect(() => {
    if (real && match.restored) setCard('restored');
  }, [real, match?.restored]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Đồng hồ đang tính cho mình hay đối thủ */
  const myClock = real ? match.myTurn : vPhase === 'turn' || vPhase === 'processing';
  const oppWait = real && !opponentOnline && match.opponentDeadline ? Math.max(0, Math.ceil((match.opponentDeadline - now) / 1000)) : null;
  const hasDeadline = real ? !!match.turnDeadline : vPhase !== 'ai-thinking';
  const turnLeft = hasDeadline ? formatClock(vSeconds) : '--:--';
  const turnClock =
    real && match.result
      ? { kind: 'paused', title: 'Trận kết thúc', sub: 'Đang mở kết quả…', value: '--:--', left: 0 }
      : !opponentOnline
        ? { kind: 'paused', title: `Chờ ${shortOpp} quay lại`, sub: `Đang dừng ở lượt của ${myClock ? 'bạn' : shortOpp}, còn ${turnLeft}`, value: oppWait === null ? '--:--' : formatClock(oppWait), left: (oppWait ?? 0) / RECONNECT_SECONDS }
        : myClock
          ? { kind: 'me', title: 'Lượt của bạn', sub: 'Thời gian còn lại của bạn', value: turnLeft, left: vSeconds / TURN_SECONDS }
          : { kind: 'enemy', title: `Lượt của ${shortOpp}`, sub: hasDeadline ? `Thời gian còn lại của ${shortOpp}` : 'Đang tính nước đi', value: turnLeft, left: hasDeadline ? vSeconds / TURN_SECONDS : 0 };
  /** Bàn cờ đang bị ngắm bắn được viền nổi */
  const aimed = turnClock.kind === 'me' ? 'enemy' : turnClock.kind === 'enemy' ? 'home' : null;

  const isTurn = vPhase === 'turn' && opponentOnline;
  const targetTaken = !!target && !!vPlayerShots[cellKey(target.col, target.row)];
  const canFire = isTurn && !vOverlay && !!target && !targetTaken;
  const targetLabel = target ? coordLabel(target.col, target.row) : '—';
  const lastLabel = vLastShot ? coordLabel(vLastShot.col, vLastShot.row) : '—';
  const lastHit = vLastShot ? vPlayerShots[cellKey(vLastShot.col, vLastShot.row)] === 'hit' : false;
  const restored = card === 'restored';

  const doFire = () => {
    if (!canFire || !target) return;
    if (real) liveFire(target.col, target.row);
    else setPhase('processing');
  };
  const continueAfterRestore = () => {
    setCard('players');
    if (real) useSession.setState((s) => (s.match ? { match: { ...s.match, restored: false } } : {}));
  };

  const head = (() => {
    if (real && !opponentOnline)
      return {
        title: `${shortOpp} mất kết nối, trận tạm dừng`,
        sub: 'Bàn cờ và hai đồng hồ được giữ nguyên. Đối thủ không quay lại kịp thì bạn thắng.',
      };
    switch (vPhase) {
      case 'processing':
        return { title: `Đã gửi phát bắn vào ${targetLabel}!`, sub: 'Đang chờ phản hồi từ máy chủ. Chưa xác định trúng hay trượt.' };
      case 'result':
        return { title: lastHit ? 'Bắn trúng tàu đối phương!' : 'Bắn trượt mất rồi!', sub: `${lastLabel} · Kết quả đã được máy chủ xác nhận và đồng bộ cho hai người.` };
      case 'enemy':
        return { title: `Đến lượt ${shortOpp}, giữ vững nhé!`, sub: 'Đợi đối thủ khai hỏa. Bạn chỉ có thể bắn khi đến lượt mình.' };
      case 'ai-thinking':
        return { title: `${shortOpp} đang suy nghĩ…`, sub: 'Máy chủ đang xử lý lượt AI. Bạn chưa thể khai hỏa.' };
      case 'timeout':
        return { title: 'Hết thời gian lượt chơi!', sub: `TURN_TIMEOUT · Máy chủ đã chuyển lượt sang ${shortOpp}.` };
      default:
        if (restored) return { title: 'Đã trở lại biển xanh!', sub: `Đã khôi phục bàn cờ, phát bắn, tàu và lượt ${vTurn} · Bạn còn ${vSeconds} giây.` };
        return mode === 'ai'
          ? { title: 'Đến lượt bạn, thuyền trưởng!', sub: 'Lượt của bạn · Trận tập được lưu lịch sử, không thay đổi ELO.' }
          : { title: 'Đến lượt bạn, thuyền trưởng!', sub: 'Chọn tọa độ trên biển đối thủ. Mọi phát bắn đều chờ máy chủ xác nhận.' };
    }
  })();

  const crumb =
    mode === 'ai'
      ? vPhase === 'ai-thinking'
        ? `TRẬN ${code}  /  ${(aiInfo?.level ?? 'Trung bình').toUpperCase()} · LƯỢT ${vTurn}`
        : `TRẬN ${code}  /  LƯỢT ${vTurn}`
      : `PHÒNG ${code}  /  LƯỢT ${vTurn}`;

  const fireBar = (() => {
    if (!opponentOnline) return { label: 'TẠM DỪNG', value: '—', msg: `Chưa thể bắn. Đang chờ ${shortOpp} kết nối lại.`, btn: 'ĐANG CHỜ ĐỐI THỦ', style: 'wait' };
    switch (vPhase) {
      case 'processing':
        return { label: 'MỤC TIÊU', value: targetLabel, msg: 'Yêu cầu đã gửi một lần. Chờ kết quả để cập nhật bàn cờ.', btn: 'ĐANG CHỜ MÁY CHỦ', style: 'wait' };
      case 'result':
        return { label: 'MỤC TIÊU', value: lastLabel, msg: `Đã ghi nhận ${lastLabel}. Hiện là lượt của ${shortOpp}.`, btn: 'ĐANG CHUYỂN LƯỢT', style: 'wait' };
      case 'enemy':
        return { label: 'LƯỢT ĐỐI THỦ', value: '—', msg: `Bàn cờ đối phương tạm khóa trong lượt của ${shortOpp}.`, btn: 'ĐANG CHỜ ĐỐI THỦ', style: 'wait' };
      case 'ai-thinking':
        return { label: 'MỤC TIÊU', value: lastLabel, msg: 'Đợi AI hoàn tất lượt. Không gửi thêm yêu cầu.', btn: 'AI ĐANG SUY NGHĨ', style: 'wait' };
      case 'timeout':
        return { label: 'LƯỢT ĐỐI THỦ', value: '—', msg: 'Không tự động bắn. Chờ đến lượt tiếp theo của bạn.', btn: 'ĐANG CHỜ ĐỐI THỦ', style: 'timeout' };
      default:
        return {
          label: 'MỤC TIÊU',
          value: targetLabel,
          msg: targetTaken ? 'Không thể bắn lại ô này. Chọn tọa độ khác nhé!' : target ? 'Đã khóa tọa độ. Sẵn sàng khai hỏa!' : 'Chọn một ô trên biển đối thủ.',
          btn: targetTaken ? 'Ô ĐÃ ĐƯỢC BẮN' : 'KHAI HỎA  →',
          style: 'fire',
        };
    }
  })();

  const tag =
    vPhase === 'turn' && target
      ? { cell: target, text: `${targetLabel} · ${targetTaken ? 'Đã bắn' : 'Đã chọn'}` }
      : vPhase === 'processing' && target
        ? { cell: target, text: `${targetLabel} · Đang xử lý` }
        : vPhase === 'result' && vLastShot
          ? { cell: vLastShot, text: `${lastLabel} · ${lastHit ? 'Bắn trúng' : 'Bắn trượt'}` }
          : null;

  const sideCard: 'players' | 'chat' | 'restored' | 'server' | 'ai' =
    vPhase === 'turn' ? card : mode === 'ai' ? 'ai' : 'server';
  const connectionPill = netDown ? (
    <NetLabel text="Đang kết nối lại…" off />
  ) : real && !opponentOnline ? (
    <NetLabel text="Đối thủ mất kết nối" off />
  ) : (
    <NetLabel text="Kết nối ổn định" ping={real ? net.ping : undefined} />
  );

  const surrender = () => setOverlay('surrender');

  return (
    <div className="battle">
      <div className="battle__head">
        <header className="page-header">
          <p className="eyebrow">{crumb}</p>
          <h1 className="display page-header__title">{head.title}</h1>
          <p className="page-header__subtitle">{head.sub}</p>
        </header>
        <div className={`turn-clock is-${turnClock.kind}`}>
          <span className="turn-clock__text">
            <span className="display turn-clock__title">{turnClock.title}</span>
            <span className="turn-clock__sub">{turnClock.sub}</span>
          </span>
          <span className={`display turn-clock__value${isTurn && vSeconds <= 5 ? ' is-urgent' : ''}`}>{turnClock.value}</span>
          <span className="turn-clock__bar" style={{ width: `${Math.min(1, turnClock.left) * 100}%` }} />
        </div>
      </div>

      <div className="battle__body">
        <section className={`sea-card${aimed === 'home' ? ' is-aimed-home' : ''}`}>
          <div className="sea-card__head">
            <h2 className={`display sea-card__title${boardCaps ? ' is-caps' : ''}`}>{boardCaps ? 'BÀN CỜ CỦA TÔI' : 'Hạm đội của bạn'}</h2>
            <span className="chip sea-card__chip">{`${shipsAfloat(fleet, vEnemyShots)} / 5 tàu còn`}</span>
          </div>
          <p className="sea-card__sub muted">{aimed === 'home' ? `◎ ${shortOpp} đang ngắm bắn vào đây` : `${meName} · Giữ vững boong tàu!`}</p>
          <div className="sea-card__grid">
            <Board cell={CELL} tone="home" label="Hạm đội của bạn">
              {SHIPS.map(({ id }) => {
                const s = fleet[id];
                return s ? <BoardShip key={id} {...s} cell={CELL} set="battle" sunk={vPlayerSunk.has(id)} /> : null;
              })}
              {Object.entries(vEnemyShots).map(([key, res]) => {
                const [c, r] = key.split(',').map(Number);
                return <ShotMark key={key} col={c} row={r} cell={CELL} kind={res} />;
              })}
            </Board>
          </div>
          <Legend swatch="#65cfc8" swatchLabel="Tàu của bạn" />
        </section>

        <section className={`sea-card sea-card--enemy${aimed === 'enemy' ? ' is-aimed-enemy' : vPhase === 'result' ? '' : ' is-locked'}`}>
          <div className="sea-card__head">
            <h2 className={`display sea-card__title${boardCaps ? ' is-caps' : ''}`}>{boardCaps ? 'BÀN CỜ ĐỐI PHƯƠNG' : opponent}</h2>
            <span className="chip sea-card__chip sea-card__chip--enemy">{`${enemyAfloatCount} / 5 tàu còn`}</span>
          </div>
          <p className="sea-card__sub muted">{aimed === 'enemy' ? '◎ Bạn bắn vào đây' : 'Tạm khóa, chờ đến lượt bạn'}</p>
          <div className="sea-card__grid">
            <Board
              cell={CELL}
              tone="enemy"
              label={`Biển của ${opponent}`}
              onCellClick={(col, row) => setTarget({ col, row })}
              isCellDisabled={() => !isTurn || !!vOverlay}
              outside={
                tag ? (
                  <span
                    className={`coord-tag${targetTaken && isTurn ? ' is-invalid' : ''}`}
                    style={tag.cell.col >= 8 ? { left: tag.cell.col * CELL - 84 - 2, top: tag.cell.row * CELL - 2 } : { left: (tag.cell.col + 1) * CELL, top: tag.cell.row * CELL - 2 }}
                  >
                    {tag.text}
                  </span>
                ) : null
              }
            >
              {/* Tàu đối thủ chỉ hiện khi đã chìm (server tiết lộ) */}
              {real &&
                Object.values(match.enemySunkFleet).map((s) =>
                  s ? <BoardShip key={`sunk-${s.id}`} {...s} cell={CELL} set="battle" sunk /> : null,
                )}
              {Object.entries(vPlayerShots).map(([key, res]) => {
                const [c, r] = key.split(',').map(Number);
                const fresh = vPhase === 'result' && vLastShot && vLastShot.col === c && vLastShot.row === r;
                const kind = res === 'hit' && vEnemySunk.has(vEnemyOwner.get(key)!) ? 'sunk' : res;
                return <ShotMark key={key} col={c} row={r} cell={CELL} kind={kind} fresh={!!fresh} />;
              })}
              {target && (vPhase === 'turn' || vPhase === 'processing') && (
                <CellMark col={target.col} row={target.row} cell={CELL} size={34} className={`board__mark--target${targetTaken && isTurn ? ' is-invalid' : ''}`}>
                  <img src={boardArt.crosshair} alt="" />
                </CellMark>
              )}
            </Board>
          </div>
          <Legend swatch="#ffd35a" swatchLabel="Đang chọn" />
        </section>

        <aside className="battle__side">
          <section className="match-info">
            <p className="match-info__vs">{`${meName.toUpperCase()}   vs   ${opponent.toUpperCase().replace(' · ', ' ')}`}</p>
            <div className="match-info__row">
              <span className="display match-info__clock">{formatClock(vElapsed)}</span>
              <span className="match-info__mode">{real ? code : (modeLabel ?? (mode === 'ai' ? 'Không tính ELO' : 'Thân thiện'))}</span>
            </div>
            <p className="match-info__caption muted">Thời gian trận</p>
          </section>

          <section className="side-card side-card--log">
            <h2 className="display side-card__title">Chuyện trên biển</h2>
            <ol className="sea-log" aria-live="polite">
              {vLog.length === 0 && (
                <li className="sea-log__item muted">{real && match.restored ? 'Đã đồng bộ lại bàn cờ sau khi kết nối.' : 'Chưa có phát bắn nào.'}</li>
              )}
              {vLog.map((entry, i) => (
                <li key={`${entry.coord}-${entry.turn}-${i}`} className="sea-log__item">
                  <span className={`sea-log__coord sea-log__coord--${entry.tone}`}>{entry.coord}</span>
                  <span className="sea-log__text">
                    <span className="sea-log__title">{entry.text}</span>
                    <span className="sea-log__when muted">{i === 0 ? 'Vừa xong' : `Lượt ${entry.turn}`}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          {sideCard === 'chat' ? (
            <section className="side-card side-card--chat">
              <h2 className="display side-card__title">Tám chuyện</h2>
              <div className="chat">
                {chat.map((m, i) => (
                  <div key={i} className={`chat__msg chat__msg--${m.from}`}>
                    <span className="chat__author">{m.from === 'me' ? 'Bạn' : opponent}</span>
                    <span className="chat__bubble">{m.text}</span>
                  </div>
                ))}
              </div>
              <form
                className="chat__composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.trim()) return;
                  setChat((l) => [...l, { from: 'me' as const, text: draft.trim() }]);
                  setDraft('');
                }}
              >
                <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Nhập tin nhắn…" aria-label="Tin nhắn" maxLength={80} />
                <button type="submit" aria-label="Gửi tin" disabled={!draft.trim()}>
                  <img src={icons.send} width={20} height={20} alt="" />
                </button>
              </form>
            </section>
          ) : sideCard === 'restored' ? (
            <section className="b2-card b2-card--restored">
              <h2 className="abs display" style={{ ...at(18, 18), fontSize: 22, whiteSpace: 'pre' }}>
                {'✓  Kết nối đã khôi phục'}
              </h2>
              <p className="abs b2-card__lines" style={{ ...at(18, 72), fontSize: 17, fontWeight: 800 }}>
                Phiên {code} đã đồng bộ.
                <br />
                {vPhase === 'turn' ? `Đến lượt ${meName}.` : `Đến lượt ${shortOpp}.`}
                <br />
                Thời gian còn lại: {formatClock(vSeconds)}.
              </p>
              <button type="button" className="b2-card__continue" style={at(18, 192, 264, 48)} onClick={continueAfterRestore}>
                Tiếp tục trận đấu
              </button>
            </section>
          ) : sideCard === 'players' ? (
            <section className="b2-card b2-card--players">
              {(real
                ? [
                    { name: meName, sub: mode === 'ai' ? `${fmt(user.elo)} ELO · Không thay đổi` : `${fmt(user.elo)} ELO · Đang bắn`, y: 18 },
                    {
                      name: opponent,
                      sub: mode === 'ai' ? `${aiInfo?.level ?? 'Máy'} · Không tính ELO` : `${fmt(match.opponent.elo)} ELO · ${opponentOnline ? 'Đang chờ' : 'Mất kết nối'}`,
                      y: 90,
                    },
                  ]
                : [
                    { name: 'Minh Anh', sub: mode === 'ai' ? '1.240 ELO · Không thay đổi' : '1.240 ELO · Đang bắn', y: 18 },
                    { name: opponent, sub: mode === 'ai' ? 'Trung bình · Không tính ELO' : '1.315 ELO · Đang chờ', y: 90 },
                  ]
              ).map((p) => (
                <div key={p.name}>
                  <span className="b2-card__avatar" style={at(14, p.y + 4)}>
                    <img src={icons.captain} width={22} height={22} alt="" />
                  </span>
                  <span className="abs display" style={{ ...at(68, p.y), fontSize: 18 }}>
                    {p.name}
                  </span>
                  <span className="abs" style={{ ...at(68, p.y + 28), fontSize: 14, fontWeight: 800 }}>
                    {p.sub}
                  </span>
                </div>
              ))}
              <button type="button" className="b2-card__btn" style={at(14, 166, 272, 40, { borderRadius: 18 })} onClick={surrender}>
                Đầu hàng
              </button>
              <span className="b2-card__pill" style={at(14, 216, 272, 32, { borderRadius: 18, fontSize: 14, fontWeight: 800 })}>
                {connectionPill}
              </span>
            </section>
          ) : (
            <section className={`b2-card b2-card--server${vPhase === 'timeout' ? ' is-timeout' : ''}`}>
              <span className="abs" style={{ ...at(18, 16), fontSize: 15 }}>
                {sideCard === 'ai' ? `AI · ${(aiInfo?.level ?? 'Trung bình').toUpperCase()}` : 'MÁY CHỦ ĐIỀU KHIỂN LƯỢT'}
              </span>
              <p className="abs b2-card__lines" style={{ ...at(18, 52), fontSize: 16 }}>
                {sideCard === 'ai' && real && match.aiLevel === 'EASY' ? (
                  <>
                    BẮN NGẪU NHIÊN
                    <br />
                    AI chọn ô chưa bắn bất kì.
                    <br />
                    Không tiết lộ vị trí tàu chưa trúng.
                  </>
                ) : sideCard === 'ai' && real && match.aiLevel === 'HARD' ? (
                  <>
                    BẢN ĐỒ XÁC SUẤT
                    <br />
                    AI ưu tiên ô có nhiều khả năng có tàu.
                    <br />
                    Không tiết lộ vị trí tàu chưa trúng.
                  </>
                ) : sideCard === 'ai' ? (
                  <>
                    HUNT → TARGET
                    <br />
                    AI ưu tiên ô kề sau khi trúng.
                    <br />
                    Không tiết lộ vị trí tàu chưa trúng.
                  </>
                ) : (
                  <>
                    Hai bàn cờ được đồng bộ.
                    <br />
                    Phát bắn sai không đổi lượt.
                    <br />
                    Mỗi lượt mặc định 30 giây.
                  </>
                )}
              </p>
              <button type="button" className="b2-card__btn" style={at(18, 158, 264, 40, { borderRadius: 20 })} onClick={surrender}>
                Đầu hàng
              </button>
              <span className="b2-card__pill" style={at(18, 210, 264, 36, { borderRadius: 20, fontSize: 15 })}>
                {connectionPill}
              </span>
            </section>
          )}
        </aside>

        <section className="fire-bar">
          <div className="fire-bar__target">
            <span className="fire-bar__label">{fireBar.label}</span>
            <span className="display fire-bar__coord">{fireBar.value}</span>
          </div>
          <p className={`fire-bar__message${targetTaken && isTurn ? ' is-error' : ''}`}>{fireBar.msg}</p>
          <button
            type="button"
            className={`fire-bar__btn is-${fireBar.style}`}
            onClick={doFire}
            disabled={fireBar.style !== 'fire' || !canFire}
          >
            <img src={icons.target} width={24} height={24} alt="" />
            {fireBar.btn}
          </button>
        </section>
      </div>

      {(vOverlay === 'disconnected' || vOverlay === 'expired') && (
        <ConnectionOverlay
          expired={vOverlay === 'expired'}
          seconds={vReconnectLeft}
          code={code}
          opponent={shortOpp}
          secondsLeftInTurn={vSeconds}
          live={real}
          onRetry={() => {
            if (real) return; // Electron tự kết nối lại và gửi AUTH_RESUME
            setOverlay(null);
            setCard('restored');
            setReconnectLeft(RECONNECT_SECONDS);
          }}
          onLobby={() => (real ? leaveMatch('home2') : onNavigate('home2'))}
        />
      )}
      {vOverlay === 'surrender' && (
        <ConfirmDialog
          tone="#ffe8de"
          detailInk="#9b624f"
          icon={icons.flag}
          title="Đầu hàng?"
          subtitle="Bạn có chắc chắn muốn đầu hàng trận đấu này không?"
          detail={
            <>
              <p>Hành động này sẽ được tính là một trận thua.</p>
              <p>Kết quả và các lượt đi vẫn được lưu vào lịch sử.</p>
            </>
          }
          actions={[
            { label: 'Tiếp tục chiến đấu', variant: 'primary', onClick: () => setOverlay(null) },
            {
              label: 'Xác nhận đầu hàng',
              variant: 'danger',
              onClick: () => {
                if (real) {
                  setOverlay(null);
                  liveSurrender(); // server gửi MATCH_END -> session chuyển sang màn kết quả
                } else onNavigate('surrender-result');
              },
            },
          ]}
          footnote="Quyết định của bạn sẽ được gửi tới đối thủ."
          onDismiss={() => setOverlay(null)}
        />
      )}
    </div>
  );
}

/** Lớp phủ khi mất kết nối hoặc hết thời gian kết nối lại */
function ConnectionOverlay({
  expired,
  seconds,
  onRetry,
  onLobby,
  code = 'BS2048',
  opponent = 'Kraken',
  secondsLeftInTurn = 24,
  live = false,
}: {
  expired: boolean;
  seconds: number;
  onRetry: () => void;
  onLobby: () => void;
  code?: string;
  opponent?: string;
  secondsLeftInTurn?: number;
  live?: boolean;
}) {
  return (
    <div className="b2-block" role="alertdialog" aria-modal="true" aria-labelledby="b2-conn-title">
      <div className={`b2-conn${expired ? ' is-expired' : ''}`}>
        <span className="abs" style={{ ...at(38, 30), fontSize: 15 }}>
          {expired ? 'KẾT QUẢ TỪ MÁY CHỦ' : 'TÍN HIỆU GIÁN ĐOẠN'}
        </span>
        <h2 id="b2-conn-title" className="abs display" style={{ ...at(38, 64), fontSize: 36 }}>
          {expired ? 'Hết thời gian kết nối lại.' : 'Mất kết nối với máy chủ.'}
        </h2>
        <p className="abs" style={{ ...at(38, 140), fontSize: 20 }}>
          {expired ? `${code} · Bạn được ghi nhận thua do mất kết nối.` : 'Trận đấu tạm ngưng để chờ bạn.'}
          <br />
          {expired ? 'Lý do: RECONNECT_TIMEOUT' : `${opponent} cũng không thể tiếp tục tấn công.`}
        </p>
        <div className="b2-conn__box" style={at(38, 220, 640, 166)}>
          <span className="abs display" style={{ ...at(22, 10), fontSize: 48 }}>
            {formatClock(seconds)}
          </span>
          <p className="abs" style={{ ...at(22, 84), fontSize: 17 }}>
            {expired ? 'Đã hết cửa sổ 60 giây. Kết quả đã được lưu.' : 'Thời gian kết nối lại tối đa 60 giây.'}
            <br />
            {expired
              ? live
                ? 'ELO thay đổi theo kết quả máy chủ.'
                : 'ELO: 1.240 → 1.227 (−13) · Theo kết quả máy chủ.'
              : `Bàn cờ, tàu, lượt và ${secondsLeftInTurn} giây còn lại được giữ nguyên.`}
          </p>
        </div>
        <button type="button" className="b2-conn__btn" style={at(38, 414, 640, 48)} onClick={expired ? onLobby : onRetry} disabled={!expired && live}>
          {expired ? 'Về sảnh' : live ? 'Đang tự kết nối lại…' : 'Thử kết nối lại'}
        </button>
        <p className="abs" style={{ ...at(38, 488), fontSize: 17 }} aria-live="polite">
          {expired ? 'Không thể tiếp tục phiên đấu đã kết thúc.' : `Đang thử khôi phục phiên ${code}…`}
        </p>
      </div>
    </div>
  );
}
