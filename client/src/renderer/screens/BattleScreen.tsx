import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import type { Screen } from '../screenIds';
import { boardArt, icons } from '../assets';
import { Board, CellMark } from '../components/Board';
import { BoardShip } from '../components/Ship';
import type { Shots } from '../game/battle';
import { ENEMY_FLEET, SEED_ENEMY_SHOTS, SEED_PLAYER_SHOTS, chooseEnemyShot, fire, formatClock, occupiedCells, shipsAfloat, sunkShips } from '../game/battle';
import type { Fleet } from '../game/fleet';
import { SHIPS, cellKey, coordLabel } from '../game/fleet';
import './BattleScreen.css';

const CELL = 36;
const TURN_SECONDS = 30;
const OPPONENT = 'Kraken';

export interface MatchResult {
  winner: 'player' | 'enemy';
  durationSec: number;
  shots: number;
  hits: number;
  playerShipsLeft: number;
  enemyShipsSunk: number;
  playerShipsSunk: number;
}

interface LogEntry {
  coord: string;
  text: string;
  turn: number;
  tone: 'enemy-hit' | 'player-hit' | 'miss';
}

interface ChatMessage {
  from: 'opponent' | 'me';
  text: string;
}

function seedShots(fleet: Fleet, seed: Array<[number, number]>): Shots {
  return seed.reduce<Shots>((acc, [c, r]) => fire(fleet, acc, c, r), {});
}

const describeShot = (shooter: 'player' | 'enemy', hit: boolean, sank: boolean) => {
  if (shooter === 'player') return sank ? 'Bạn đánh chìm một tàu!' : hit ? 'Bạn bắn trúng rồi!' : 'Bạn bắn trượt';
  return sank ? `${OPPONENT} đánh chìm tàu bạn!` : hit ? `${OPPONENT} bắn trúng!` : `${OPPONENT} bắn trượt`;
};

export type BattleDialog = 'surrender' | 'reconnect' | 'pause';

interface BattleScreenProps {
  fleet: Fleet;
  playerName: string;
  onFinish: (r: MatchResult) => void;
  onNavigate?: (s: Screen) => void;
  /** Khung 17 / 19 / 21: mở sẵn hộp thoại */
  initialDialog?: BattleDialog | null;
  /** Khung 22: đang chọn lại ô F6 đã bắn */
  initialInvalid?: boolean;
}

const RECONNECT_SECONDS = 45;

export function BattleScreen({ fleet, playerName, onFinish, onNavigate, initialDialog = null, initialInvalid = false }: BattleScreenProps) {
  const [dialog, setDialog] = useState<BattleDialog | null>(initialDialog);
  const [reconnectLeft, setReconnectLeft] = useState(RECONNECT_SECONDS);
  const dialogRef = useRef(dialog);
  dialogRef.current = dialog;
  const [playerShots, setPlayerShots] = useState<Shots>(() => seedShots(ENEMY_FLEET, SEED_PLAYER_SHOTS));
  const [enemyShots, setEnemyShots] = useState<Shots>(() => seedShots(fleet, SEED_ENEMY_SHOTS));
  const [turn, setTurn] = useState<'player' | 'enemy'>('player');
  const [turnNumber, setTurnNumber] = useState(18);
  // F7 như khung 05; khung 22 chọn lại F6 (đã bắn trúng)
  const [target, setTarget] = useState<{ col: number; row: number } | null>(initialInvalid ? { col: 5, row: 5 } : { col: 5, row: 6 });
  const [secondsLeft, setSecondsLeft] = useState(24);
  const [elapsed, setElapsed] = useState(6 * 60 + 42);
  const [log, setLog] = useState<LogEntry[]>(() => {
    const h5 = occupiedCells(fleet).has(cellKey(7, 4));
    return [
      { coord: 'H5', text: describeShot('enemy', h5, false), turn: 17, tone: h5 ? 'enemy-hit' : 'miss' },
      { coord: 'F6', text: describeShot('player', true, false), turn: 17, tone: 'player-hit' },
      { coord: 'E9', text: describeShot('enemy', false, false), turn: 16, tone: 'miss' },
    ];
  });
  const [chat, setChat] = useState<ChatMessage[]>([
    { from: 'opponent', text: 'Nước đi hay đấy!' },
    { from: 'me', text: 'Còn bất ngờ nữa nha!' },
  ]);
  const [draft, setDraft] = useState('');
  const chatRef = useRef<HTMLDivElement>(null);
  const finished = useRef(false);
  const elapsedRef = useRef(elapsed);
  elapsedRef.current = elapsed;

  const enemySunk = useMemo(() => sunkShips(ENEMY_FLEET, playerShots), [playerShots]);
  const playerSunk = useMemo(() => sunkShips(fleet, enemyShots), [fleet, enemyShots]);
  const enemyOwner = useMemo(() => occupiedCells(ENEMY_FLEET), []);

  // Đồng hồ trận đấu & lượt chơi
  useEffect(() => {
    const id = window.setInterval(() => {
      if (dialogRef.current === 'reconnect') {
        setReconnectLeft((s) => Math.max(0, s - 1));
        return;
      }
      if (dialogRef.current) return; // tạm dừng đồng hồ khi có hộp thoại
      setElapsed((s) => s + 1);
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Hết 45 giây chờ kết nối lại → xử thua
  useEffect(() => {
    if (dialog === 'reconnect' && reconnectLeft === 0) endMatch('enemy', playerShots, enemyShots, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog, reconnectLeft]);

  // Esc: mở hộp thoại đầu hàng
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dialogRef.current && !finished.current) setDialog('surrender');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const addLog = (entry: LogEntry) => setLog((prev) => [entry, ...prev].slice(0, 3));

  const endMatch = (winner: 'player' | 'enemy', pShots: Shots, eShots: Shots, delay = 900) => {
    if (finished.current) return;
    finished.current = true;
    const shots = Object.keys(pShots).length;
    const hits = Object.values(pShots).filter((r) => r === 'hit').length;
    window.setTimeout(
      () =>
        onFinish({
          winner,
          durationSec: elapsedRef.current,
          shots,
          hits,
          playerShipsLeft: shipsAfloat(fleet, eShots),
          enemyShipsSunk: sunkShips(ENEMY_FLEET, pShots).size,
          playerShipsSunk: sunkShips(fleet, eShots).size,
        }),
      delay,
    );
  };

  // Hết giờ lượt của bạn → chuyển lượt
  useEffect(() => {
    if (turn === 'player' && secondsLeft === 0 && !finished.current) {
      addLog({ coord: '—', text: 'Hết giờ! Mất lượt', turn: turnNumber, tone: 'miss' });
      setTarget(null);
      setTurn('enemy');
    }
  }, [secondsLeft, turn, turnNumber]);

  // Lượt của Kraken
  useEffect(() => {
    if (turn !== 'enemy' || finished.current) return;
    const id = window.setTimeout(() => {
      const [c, r] = chooseEnemyShot(fleet, enemyShots);
      const next = fire(fleet, enemyShots, c, r);
      const hit = next[cellKey(c, r)] === 'hit';
      const sankNow = sunkShips(fleet, next).size > playerSunk.size;
      setEnemyShots(next);
      addLog({ coord: coordLabel(c, r), text: describeShot('enemy', hit, sankNow), turn: turnNumber, tone: hit ? 'enemy-hit' : 'miss' });
      if (shipsAfloat(fleet, next) === 0) {
        endMatch('enemy', playerShots, next);
        return;
      }
      setTurnNumber((n) => n + 1);
      setSecondsLeft(TURN_SECONDS);
      setTurn('player');
    }, 1400);
    return () => window.clearTimeout(id);
    // Chỉ chạy khi chuyển sang lượt đối thủ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn]);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' });
  }, [chat]);

  const targetTaken = !!target && !!playerShots[cellKey(target.col, target.row)];
  const canFire = turn === 'player' && !!target && !targetTaken && !finished.current;

  const onFire = () => {
    if (!canFire || !target) return;
    const next = fire(ENEMY_FLEET, playerShots, target.col, target.row);
    const hit = next[cellKey(target.col, target.row)] === 'hit';
    const sankNow = sunkShips(ENEMY_FLEET, next).size > enemySunk.size;
    setPlayerShots(next);
    addLog({ coord: coordLabel(target.col, target.row), text: describeShot('player', hit, sankNow), turn: turnNumber, tone: hit ? 'player-hit' : 'miss' });
    setTarget(null);
    if (shipsAfloat(ENEMY_FLEET, next) === 0) {
      endMatch('player', next, enemyShots);
      return;
    }
    setTurn('enemy');
  };

  const sendChat = () => {
    const text = draft.trim();
    if (!text) return;
    setChat((m) => [...m, { from: 'me', text }]);
    setDraft('');
  };

  const targetLabel = target ? coordLabel(target.col, target.row) : '—';
  const isPlayerTurn = turn === 'player';

  return (
    <div className="battle">
      <div className="battle__head">
        <header className="page-header">
          <p className="eyebrow">{`PHÒNG BS2048  /  LƯỢT ${turnNumber}`}</p>
          <h1 className="display page-header__title">{isPlayerTurn ? 'Đến lượt bạn, thuyền trưởng!' : `${OPPONENT} đang ngắm bắn…`}</h1>
          <p className={`page-header__subtitle${isPlayerTurn && targetTaken ? ' is-error' : ''}`}>
            {isPlayerTurn
              ? target
                ? targetTaken
                  ? `Ô ${targetLabel} đã được bắn. Hãy chọn ô khác — lượt của bạn vẫn được giữ nguyên.`
                  : `Chọn một ô trên biển đối thủ. Linh cảm mách bảo ${targetLabel} đấy!`
                : 'Chọn một ô trên biển đối thủ để khai hỏa.'
              : 'Giữ vững boong tàu, lượt của bạn sắp tới!'}
          </p>
        </header>
        <div className="turn-timer" aria-live="polite">
          <span className="turn-timer__label">{isPlayerTurn ? 'THỜI GIAN CÒN LẠI' : 'ĐỐI THỦ ĐANG BẮN'}</span>
          <span className={`display turn-timer__value${isPlayerTurn && secondsLeft <= 5 ? ' is-urgent' : ''}`}>
            {isPlayerTurn ? formatClock(secondsLeft) : '··:··'}
          </span>
        </div>
      </div>

      <div className="battle__body">
        {/* ---- Biển của bạn ---- */}
        <section className="sea-card">
          <div className="sea-card__head">
            <h2 className="display sea-card__title">Hạm đội của bạn</h2>
            <span className="chip sea-card__chip">{`${shipsAfloat(fleet, enemyShots)} / 5 tàu còn`}</span>
          </div>
          <p className="sea-card__sub muted">{playerName} · Giữ vững boong tàu!</p>
          <div className="sea-card__grid">
            <Board cell={CELL} tone="home" label="Hạm đội của bạn">
              {SHIPS.map(({ id }) => {
                const s = fleet[id];
                return s ? <BoardShip key={id} {...s} cell={CELL} set="battle" sunk={playerSunk.has(id)} /> : null;
              })}
              {Object.entries(enemyShots).map(([key, res]) => {
                const [c, r] = key.split(',').map(Number);
                return res === 'hit' ? (
                  <CellMark key={key} col={c} row={r} cell={CELL} size={20}>
                    <img src={boardArt.hitSmall} alt="" />
                  </CellMark>
                ) : (
                  <CellMark key={key} col={c} row={r} cell={CELL} size={6}>
                    <img src={boardArt.miss} alt="" />
                  </CellMark>
                );
              })}
            </Board>
          </div>
          <Legend swatch="#65cfc8" swatchLabel="Tàu của bạn" />
        </section>

        {/* ---- Biển đối thủ ---- */}
        <section className="sea-card sea-card--enemy">
          <div className="sea-card__head">
            <h2 className="display sea-card__title">{OPPONENT}</h2>
            <span className="chip sea-card__chip sea-card__chip--enemy">{`${shipsAfloat(ENEMY_FLEET, playerShots)} / 5 tàu còn`}</span>
          </div>
          <p className="sea-card__sub muted">Đoán thật chuẩn, bắn thật trúng!</p>
          <div className="sea-card__grid">
            <Board
              cell={CELL}
              tone="enemy"
              label={`Biển của ${OPPONENT}`}
              onCellClick={(col, row) => setTarget({ col, row })}
              isCellDisabled={() => !isPlayerTurn}
              outside={
                target && isPlayerTurn ? (
                  <span
                    className={`coord-tag${targetTaken ? ' is-invalid' : ''}`}
                    style={
                      target.col >= 7
                        ? { left: target.col * CELL - 84 - 2, top: target.row * CELL - 2 }
                        : { left: (target.col + 1) * CELL, top: target.row * CELL - 2 }
                    }
                  >
                    {targetLabel} · {targetTaken ? 'Đã bắn' : 'Đã chọn'}
                  </span>
                ) : null
              }
            >
              {Object.entries(playerShots).map(([key, res]) => {
                const [c, r] = key.split(',').map(Number);
                if (res === 'miss')
                  return (
                    <CellMark key={key} col={c} row={r} cell={CELL} size={6}>
                      <img src={boardArt.miss} alt="" />
                    </CellMark>
                  );
                return enemySunk.has(enemyOwner.get(key)!) ? (
                  <CellMark key={key} col={c} row={r} cell={CELL} size={32} className="board__mark--sunk">
                    <img src={boardArt.sunk} alt="" />
                  </CellMark>
                ) : (
                  <CellMark key={key} col={c} row={r} cell={CELL} size={24}>
                    <img src={boardArt.hit} alt="" />
                  </CellMark>
                );
              })}
              {target && isPlayerTurn && (
                <CellMark col={target.col} row={target.row} cell={CELL} size={34} className={`board__mark--target${targetTaken ? ' is-invalid' : ''}`}>
                  <img src={boardArt.crosshair} alt="" />
                </CellMark>
              )}
            </Board>
          </div>
          <Legend swatch="#ffd35a" swatchLabel="Đang chọn" />
        </section>

        {/* ---- Cột phải ---- */}
        <aside className="battle__side">
          <section className="match-info">
            <p className="match-info__vs">{`${playerName.toUpperCase()}   vs   ${OPPONENT.toUpperCase()}`}</p>
            <div className="match-info__row">
              <span className="display match-info__clock">{formatClock(elapsed)}</span>
              <span className="match-info__mode">Thân thiện</span>
            </div>
            <p className="match-info__caption muted">Thời gian trận</p>
          </section>

          <section className="side-card side-card--log">
            <h2 className="display side-card__title">Chuyện trên biển</h2>
            <ol className="sea-log" aria-live="polite">
              {log.map((entry, i) => (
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

          <section className="side-card side-card--chat">
            <h2 className="display side-card__title">Tám chuyện</h2>
            <div className="chat" ref={chatRef}>
              {chat.map((m, i) => (
                <div key={i} className={`chat__msg chat__msg--${m.from}`}>
                  <span className="chat__author">{m.from === 'me' ? 'Bạn' : OPPONENT}</span>
                  <span className="chat__bubble">{m.text}</span>
                </div>
              ))}
            </div>
            <form
              className="chat__composer"
              onSubmit={(e) => {
                e.preventDefault();
                sendChat();
              }}
            >
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Nhập tin nhắn…" aria-label="Tin nhắn" maxLength={80} />
              <button type="submit" aria-label="Gửi tin" disabled={!draft.trim()}>
                <img src={icons.send} width={20} height={20} alt="" />
              </button>
            </form>
          </section>
        </aside>

        {/* ---- Điều khiển khai hỏa ---- */}
        <section className={`fire-bar${isPlayerTurn && targetTaken ? ' is-invalid' : ''}`}>
          <div className="fire-bar__target">
            <span className="fire-bar__label">MỤC TIÊU</span>
            <span className="display fire-bar__coord">{isPlayerTurn ? targetLabel : '—'}</span>
          </div>
          <p className="fire-bar__message">
            {!isPlayerTurn
              ? `${OPPONENT} đang ngắm bắn… giữ vững nhé!`
              : targetTaken
                ? 'Không thể bắn lại ô này. Chọn tọa độ khác nhé!'
                : target
                ? 'Đã khóa tọa độ. Sẵn sàng khai hỏa!'
                : 'Chọn một ô trên biển đối thủ.'}
          </p>
          <button type="button" className="fire-bar__btn" onClick={onFire} disabled={!canFire}>
            <img src={icons.target} width={24} height={24} alt="" />
            {isPlayerTurn && targetTaken ? 'Ô ĐÃ ĐƯỢC BẮN' : 'KHAI HỎA  →'}
          </button>
        </section>
      </div>

      {dialog === 'surrender' && (
        <ConfirmDialog
          tone="#ffe8de"
          detailInk="#9b624f"
          icon={icons.flag}
          title="Bạn muốn hạ cờ?"
          subtitle="Đầu hàng sẽ được tính là một trận thua."
          detail={
            <>
              <p>Đối thủ sẽ được tính thắng, ELO sẽ được cập nhật.</p>
              <p>Kết quả và các lượt đi vẫn được lưu vào lịch sử.</p>
            </>
          }
          actions={[
            { label: 'Ở lại chiến đấu', variant: 'primary', onClick: () => setDialog(null) },
            { label: 'Xác nhận đầu hàng', variant: 'danger', onClick: () => endMatch('enemy', playerShots, enemyShots, 0) },
          ]}
          footnote="Quyết định của bạn sẽ được gửi tới đối thủ."
          onDismiss={() => setDialog(null)}
        />
      )}
      {dialog === 'reconnect' && (
        <ConfirmDialog
          tone="#e4f1fe"
          detailInk="#527d94"
          icon={icons.wifiOff}
          title="Tín hiệu đang gián đoạn…"
          subtitle={`${OPPONENT} đang chờ bạn quay lại trận đấu.`}
          detailHeight={154}
          detail={
            <div className="reconnect">
              <span className="display reconnect__clock">{formatClock(reconnectLeft)}</span>
              <span className="reconnect__label">Thời gian còn lại để trở lại trận</span>
              <span className="reconnect__warn">Hết thời gian chờ, bạn sẽ bị xử thua.</span>
            </div>
          }
          note="Đang khôi phục phiên · Bàn cờ và lượt chơi sẽ được đồng bộ."
          actions={[
            { label: 'Đăng nhập lại', variant: 'secondary', onClick: () => onNavigate?.('login') },
            { label: 'Thử kết nối lại', variant: 'primary', onClick: () => setDialog(null) },
          ]}
        />
      )}
      {dialog === 'pause' && (
        <ConfirmDialog
          tone="#eae7ff"
          detailInk="#726c98"
          icon={icons.pause}
          title="Cho biển nghỉ một chút?"
          subtitle={`${OPPONENT} vừa gửi đề nghị tạm dừng trận đấu.`}
          detail={
            <>
              <p>Trận chỉ tạm dừng khi cả hai cùng đồng ý.</p>
              <p>Bàn cờ và lượt hiện tại sẽ được giữ nguyên.</p>
            </>
          }
          actions={[
            { label: 'Từ chối', variant: 'secondary', onClick: () => setDialog(null) },
            { label: 'Đồng ý tạm dừng', variant: 'primary', onClick: () => onNavigate?.('lobby') },
          ]}
          footnote="Bạn có thể tiếp tục trận sau khi cả hai sẵn sàng."
          onDismiss={() => setDialog(null)}
        />
      )}
    </div>
  );
}

export function Legend({ swatch, swatchLabel }: { swatch: string; swatchLabel: string }) {
  return (
    <div className="sea-legend">
      <span className="sea-legend__item">
        <img src={boardArt.legendHit} width={9} height={9} alt="" />
        Bắn trúng
      </span>
      <span className="sea-legend__item">
        <img src={boardArt.miss} width={6} height={6} alt="" />
        Bắn trượt
      </span>
      <span className="sea-legend__item">
        <span className="sea-legend__swatch" style={{ background: swatch }} />
        {swatchLabel}
      </span>
    </div>
  );
}
