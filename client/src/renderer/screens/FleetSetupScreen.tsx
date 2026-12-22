import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Board } from '../components/Board';
import { Button } from '../components/Button';
import { BoardShip, LIST_WIDTHS, ShipSprite } from '../components/Ship';
import type { Fleet, Orientation, PlacedShip, ShipId } from '../game/fleet';
import { BOARD_SIZE, SHIPS, canPlace, fleetCount, inBounds, overlaps, randomFleet, shipCells, shipSpec, totalCells } from '../game/fleet';
import { AI_NAMES } from '../net/convert';
import { placeShips, useSession } from '../net/session';
import './FleetSetupScreen.css';

const CELL = 40;

const SHIP_NAME = Object.fromEntries(SHIPS.map((s) => [s.id, s.name.toLowerCase()])) as Record<ShipId, string>;

const COLS = 'ABCDEFGHIJ';
const span = (s: PlacedShip) => {
  const len = shipSpec(s.id).length;
  const end = s.orientation === 'h' ? [s.col + len - 1, s.row] : [s.col, s.row + len - 1];
  return `${COLS[s.col]}${s.row + 1}–${COLS[end[0]]}${end[1] + 1}`;
};

/** Tàu đang được kéo: x, y là vị trí chuột trong lưới, grab là ô của tàu mà chuột đang nắm */
interface Drag {
  id: ShipId;
  orientation: Orientation;
  grab: number;
  x: number;
  y: number;
}

/** Ô mà tàu sẽ rơi vào (tự đẩy vào trong mép); null nếu chuột ở ngoài biển */
function dropSpot({ id, orientation, grab, x, y }: Drag): PlacedShip | null {
  const size = CELL * BOARD_SIZE;
  if (x < 0 || y < 0 || x >= size || y >= size) return null;
  const h = orientation === 'h';
  const max = BOARD_SIZE - shipSpec(id).length;
  const clamp = (n: number) => Math.min(max, Math.max(0, n - grab));
  const col = Math.floor(x / CELL);
  const row = Math.floor(y / CELL);
  return { id, orientation, col: h ? clamp(col) : col, row: h ? row : clamp(row) };
}

/**
 * Kiểu xếp tàu mới: chọn ô để xem trước, xác nhận hướng rồi mới đặt.
 * Đã gửi bố trí lên server thì không sửa được nữa.
 */
export interface SetupV2 {
  kind: 'online' | 'ai';
  locked?: boolean;
  preview?: PlacedShip | null;
}

export function FleetSetupScreen({
  initialFleet,
  onReady,
  initialOffender = null,
  v2,
  live = false,
}: {
  initialFleet: Fleet;
  onReady: (fleet: Fleet) => void;
  /** Tàu vừa đặt đang chồng lên tàu khác */
  initialOffender?: ShipId | null;
  v2?: SetupV2;
  /** Dữ liệu thật: "Xác nhận" gửi MATCH_PLACE_SHIPS, vào trận khi server gửi MATCH_BEGIN */
  live?: boolean;
}) {
  const match = useSession((s) => s.match);
  const real = live && !!match;
  const [fleet, setFleet] = useState<Fleet>(real && match.placed ? match.myFleet : initialFleet);
  const [pending, setPending] = useState<PlacedShip | null>(v2?.preview ?? null);
  const [locked, setLocked] = useState(!!v2?.locked || (real && match.placed));
  const [sending, setSending] = useState(false);
  const opponent = real ? match.opponent.username.replace(' · AI', '') : v2?.kind === 'ai' ? 'Hoa tiêu' : 'Kraken';
  const code = real ? match.code : v2?.kind === 'ai' ? 'AI0086' : 'BS2048';
  const aiInfo = real && match.aiLevel ? AI_NAMES[match.aiLevel] : null;

  /** Gửi bố trí lên server; được chấp nhận thì khoá bàn cờ và chờ MATCH_BEGIN */
  const submit = async () => {
    setSending(true);
    const ok = await placeShips(fleet);
    setSending(false);
    if (ok) setLocked(true);
  };
  /** Tàu được đặt sau cùng gây chồng lấn – cần di chuyển */
  const [offender, setOffender] = useState<ShipId | null>(initialOffender);
  const [selected, setSelected] = useState<ShipId | null>('cruiser');
  const [orientation, setOrientation] = useState<Orientation>('h');
  const [hover, setHover] = useState<{ col: number; row: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  /** Đã nhấn chuột lên tàu nhưng chưa di chuyển đủ xa để tính là kéo */
  const press = useRef<(Drag & { startX: number; startY: number }) | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const clash = overlaps(fleet);
  const conflict = clash.ships.size > 0;
  const blame = conflict ? (offender && clash.ships.has(offender) ? offender : [...clash.ships].pop()!) : null;
  const victim = blame ? [...clash.ships].find((id) => id !== blame) ?? null : null;
  const placedCount = fleetCount(fleet) - (blame ? 1 : 0);
  const ready = !conflict && placedCount === SHIPS.length;

  const nextUnplaced = (f: Fleet, after?: ShipId) => {
    const order = SHIPS.map((s) => s.id);
    const start = after ? order.indexOf(after) + 1 : 0;
    return [...order.slice(start), ...order.slice(0, start)].find((id) => !f[id]) ?? null;
  };

  const select = (id: ShipId) => {
    setSelected(id);
    setOrientation(fleet[id]?.orientation ?? 'h');
    setNotice(null);
  };

  const rotate = useCallback(() => {
    if (locked) return;
    if (drag) {
      setDrag({ ...drag, orientation: drag.orientation === 'h' ? 'v' : 'h' });
      return;
    }
    if (pending) {
      const turned: PlacedShip = { ...pending, orientation: pending.orientation === 'h' ? 'v' : 'h' };
      if (inBounds(turned)) setPending(turned);
      else setNotice('Không đủ chỗ để xoay tàu này ở vị trí hiện tại.');
      return;
    }
    if (!selected) return;
    const placed = fleet[selected];
    const nextOrientation: Orientation = orientation === 'h' ? 'v' : 'h';
    if (placed) {
      const rotated: PlacedShip = { ...placed, orientation: nextOrientation };
      if (!inBounds(rotated)) {
        setNotice('Không đủ chỗ để xoay tàu này ở vị trí hiện tại.');
        return;
      }
      setFleet({ ...fleet, [selected]: rotated });
      setOffender(selected);
    }
    setOrientation(nextOrientation);
    setNotice(null);
  }, [fleet, orientation, selected, pending, locked, drag]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') rotate();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rotate]);

  const shipAt = (col: number, row: number) =>
    SHIPS.find(({ id }) => {
      const s = fleet[id];
      if (!s) return false;
      const len = shipSpec(id).length;
      return s.orientation === 'h' ? row === s.row && col >= s.col && col < s.col + len : col === s.col && row >= s.row && row < s.row + len;
    })?.id;

  /** Vị trí chuột tính theo px của lưới (khung có thể đang bị thu nhỏ) */
  const toGrid = (e: PointerEvent) => {
    const r = gridRef.current!.getBoundingClientRect();
    const k = (CELL * BOARD_SIZE) / r.height;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k };
  };

  const startPress = (e: PointerEvent, id: ShipId, o: Orientation, grab: number) => {
    if (locked || e.button !== 0) return;
    press.current = { id, orientation: o, grab, ...toGrid(e), startX: e.clientX, startY: e.clientY };
  };

  const onBoardDown = (e: PointerEvent) => {
    const { x, y } = toGrid(e);
    const col = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    const onPending = pending && shipCells(pending).some(([c, r]) => c === col && r === row);
    const id = shipAt(col, row);
    const s = onPending ? pending : id && fleet[id];
    if (s) startPress(e, s.id, s.orientation, col - s.col + row - s.row);
  };

  const onDragMove = (e: PointerEvent) => {
    if (drag) {
      setDrag({ ...drag, ...toGrid(e) });
      return;
    }
    const p = press.current;
    if (!p || Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 5) return;
    // Giữ chuột cho cả màn: vẫn nhận sự kiện khi ra ngoài, và thả chuột không bị tính là bấm vào ô
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id: p.id, orientation: p.orientation, grab: p.grab, ...toGrid(e) });
    setSelected(p.id);
    setOrientation(p.orientation);
    setHover(null);
    setNotice(null);
  };

  const endDrag = () => {
    press.current = null;
    setDrag(null);
  };

  const onDrop = (e: PointerEvent) => {
    const spot = drag && dropSpot({ ...drag, ...toGrid(e) });
    endDrag();
    if (!spot) return;
    if (!canPlace(fleet, spot)) {
      setNotice('Chỗ này đã có tàu khác – kéo sang ô trống nhé.');
      return;
    }
    setFleet({ ...fleet, [spot.id]: spot });
    setOrientation(spot.orientation);
    if (pending?.id === spot.id) setPending(null);
  };

  const onCellClick = (col: number, row: number) => {
    if (locked) return;
    const occupant = shipAt(col, row);
    if (v2) {
      if (occupant && occupant !== selected && !pending) {
        select(occupant);
        return;
      }
      if (!selected) return;
      const candidate: PlacedShip = { id: selected, col, row, orientation: pending?.orientation ?? orientation };
      if (!inBounds(candidate)) {
        setNotice('Tàu không vừa chỗ này – thử ô khác hoặc nhấn R để xoay.');
        return;
      }
      setPending(candidate);
      setNotice(null);
      return;
    }
    if (occupant && occupant !== selected) {
      select(occupant);
      return;
    }
    if (!selected) return;
    const candidate: PlacedShip = { id: selected, col, row, orientation };
    if (!inBounds(candidate)) {
      setNotice('Tàu không vừa chỗ này – thử ô khác hoặc nhấn R để xoay.');
      return;
    }
    const next = { ...fleet, [selected]: candidate };
    setFleet(next);
    setOffender(selected);
    setNotice(null);
    // Đang chồng lên tàu khác: giữ lựa chọn để người chơi di chuyển tiếp
    if (!canPlace(fleet, candidate)) return;
    const upcoming = nextUnplaced(next, selected);
    if (upcoming) {
      setSelected(upcoming);
      setOrientation('h');
    }
  };

  const confirmPending = () => {
    if (!pending || !canPlace(fleet, pending)) return;
    const next = { ...fleet, [pending.id]: pending };
    setFleet(next);
    setPending(null);
    setOrientation('h');
    const upcoming = nextUnplaced(next, pending.id);
    if (upcoming) setSelected(upcoming);
  };

  // Bố trí online đã khoá: chờ Kraken (giả lập 4 giây) rồi vào trận
  useEffect(() => {
    if (!locked || v2?.kind !== 'online' || live) return;
    const t = window.setTimeout(() => onReady(fleet), 4000);
    return () => window.clearTimeout(t);
  }, [locked, v2?.kind, fleet, onReady, live]);

  const spot = drag && dropSpot(drag);
  const spotOk = spot ? canPlace(fleet, spot) : false;
  const dragLen = drag ? shipSpec(drag.id).length * CELL - 10 : 0;

  const preview = !v2 && !drag && selected && hover ? { id: selected, col: hover.col, row: hover.row, orientation } : null;
  const previewValid = preview ? canPlace(fleet, preview) : false;
  const previewLen = preview ? shipSpec(preview.id).length * CELL : 0;

  const pendingOk = pending ? canPlace(fleet, pending) : false;
  const heading = !v2
    ? {
        title: 'Bày trận thật khéo nhé!',
        sub: conflict ? 'Tàu đang chồng lên nhau. Di chuyển tàu đến một vị trí trống để tiếp tục.' : 'Kéo tàu lên biển. Giấu thật kỹ để đối thủ không đoán ra!',
      }
    : v2.kind === 'ai' && ready
      ? {
          title: 'Hạm đội AI đã sẵn sàng!',
          sub: `Trận ${code} · ${aiInfo ? `${aiInfo.name} · ${aiInfo.level}` : 'Hoa tiêu · Trung bình'} · Không thay đổi ELO.`,
        }
      : locked
        ? { title: 'Bạn đã sẵn sàng ra khơi!', sub: `Bố trí đã được máy chủ ghi nhận. Đợi ${opponent} hoàn tất hạm đội.` }
        : pending
          ? {
              title: 'Chọn đúng chỗ, giấu thật khéo!',
              sub: `Tàu mẫu đang chọn: ${span(pending)} · Hướng ${pending.orientation === 'h' ? 'ngang' : 'dọc'} · ${pendingOk ? 'Vị trí hợp lệ' : 'Đang chồng tàu khác'}.`,
            }
          : ready
            ? { title: 'Hạm đội đã vào vị trí!', sub: 'Kiểm tra lần cuối rồi xác nhận bố trí với máy chủ.' }
            : { title: 'Một vùng biển trống đang chờ bạn!', sub: 'Kéo tàu từ bên phải thả vào biển, hoặc bấm chọn tàu rồi bấm vào ô. Nhấn R để xoay.' };

  const chip = !v2
    ? ready
      ? '✓  Đã đặt 5 / 5 tàu'
      : conflict
        ? `!  Đã đặt ${placedCount} / 5 tàu`
        : `Đã đặt ${placedCount} / 5 tàu`
    : pending
      ? 'Đang xem trước'
      : locked || (v2.kind === 'ai' && ready)
        ? '✓  Đã xác nhận'
        : placedCount === 0
          ? 'Chưa đặt tàu'
          : `Đã đặt ${placedCount} / 5 tàu`;

  const tip = !v2
    ? conflict
      ? 'Tàu không được chồng nhau hoặc vượt ngoài bàn cờ.'
      : 'Mẹo: Nhấn R để xoay tàu được chọn.'
    : v2.kind === 'ai' && ready
      ? 'Bố trí mẫu · Có thể thay đổi trước khi bắt đầu trận.'
      : locked
        ? 'Bố trí đã khóa. Không tiết lộ tàu của đối thủ.'
        : pending
          ? 'Nhấn R / Xoay tàu để đổi hướng. Kéo để di chuyển.'
          : 'Hạm đội thực tế được tải theo cấu hình máy chủ.';

  return (
    <div
      className={`setup${drag ? ' is-dragging' : ''}`}
      onPointerMove={onDragMove}
      onPointerUp={onDrop}
      onPointerCancel={endDrag}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="setup__head">
        <header className="page-header">
          <p className="eyebrow">{v2?.kind === 'ai' ? `TRẬN ${code}  /  CHUẨN BỊ` : `PHÒNG ${code}  /  CHUẨN BỊ`}</p>
          <h1 className="display page-header__title">{heading.title}</h1>
          <p className="page-header__subtitle">{heading.sub}</p>
        </header>
        <ol className="match-steps" aria-label="Các bước trận đấu">
          <li className="is-current">{'01  Xếp tàu'}</li>
          <li>{'→   02  Chiến đấu'}</li>
          <li>{'→   03  Kết quả'}</li>
        </ol>
      </div>

      <div className="setup__body">
        <section className="setup-board">
          <div className="setup-board__head">
            <h2 className="display setup-board__title">Vùng biển bí mật của bạn</h2>
            <span className="chip setup-board__count">{chip}</span>
          </div>
          <p className="setup-board__desc muted">Chỉ bạn mới nhìn thấy cách sắp xếp này.</p>

          <div className="setup-board__grid" ref={gridRef} onPointerDown={onBoardDown}>
            <Board
              cell={CELL}
              tone="setup"
              label="Vùng biển của bạn"
              onCellClick={onCellClick}
              onCellHover={(col, row) => setHover({ col, row })}
              onLeave={() => setHover(null)}
            >
              {[...clash.cells].map((key) => {
                const [c, r] = key.split(',').map(Number);
                return <div key={key} className="board__clash" style={{ left: c * CELL - 2, top: r * CELL - 2, width: CELL, height: CELL }} />;
              })}
              {SHIPS.map(({ id }) => {
                const s = fleet[id];
                return s ? <BoardShip key={id} {...s} cell={CELL} set="place" dimmed={preview?.id === id || pending?.id === id || drag?.id === id} /> : null;
              })}
              {pending && pending.id !== drag?.id && (
                <>
                  <div
                    className={`board__pending${pendingOk ? '' : ' is-invalid'}`}
                    style={{
                      left: pending.col * CELL - 2,
                      top: pending.row * CELL - 2,
                      width: (pending.orientation === 'h' ? shipSpec(pending.id).length * CELL : CELL) + 2,
                      height: (pending.orientation === 'v' ? shipSpec(pending.id).length * CELL : CELL) + 2,
                    }}
                  />
                  <BoardShip {...pending} cell={CELL} set="place" dimmed />
                </>
              )}
              {spot && (
                <div
                  className={`board__preview${spotOk ? '' : ' is-invalid'}`}
                  style={{
                    left: spot.col * CELL,
                    top: spot.row * CELL,
                    width: (spot.orientation === 'h' ? shipSpec(spot.id).length * CELL : CELL) - 4,
                    height: (spot.orientation === 'v' ? shipSpec(spot.id).length * CELL : CELL) - 4,
                  }}
                />
              )}
              {preview && (
                <div
                  className={`board__preview${previewValid ? '' : ' is-invalid'}`}
                  style={{
                    left: preview.col * CELL - 2 + 2,
                    top: preview.row * CELL - 2 + 2,
                    width: (preview.orientation === 'h' ? previewLen : CELL) - 4,
                    height: (preview.orientation === 'v' ? previewLen : CELL) - 4,
                  }}
                />
              )}
            </Board>
            {drag && (
              <div
                className="setup-board__ghost"
                style={{
                  left: drag.x,
                  top: drag.y,
                  // Xoay quanh đúng ô đang nắm để tàu luôn nằm dưới con trỏ
                  transformOrigin: `${(drag.grab + 0.5) * CELL - 5}px 16px`,
                  transform: `translate(${5 - (drag.grab + 0.5) * CELL}px, -16px) rotate(${drag.orientation === 'v' ? 90 : 0}deg)`,
                }}
              >
                <ShipSprite id={drag.id} set="place" width={dragLen} height={32} />
              </div>
            )}
          </div>

          <p className={`setup-board__tip${notice ? ' is-warning' : ''}`} role={notice ? 'status' : undefined}>
            {notice ?? tip}
          </p>

          <div className="setup-board__actions">
            <Button
              variant="mint"
              width={211}
              fontSize={14}
              disabled={locked}
              onClick={() => {
                setPending(null);
                setFleet(randomFleet());
                setNotice(null);
              }}
            >
              Xếp ngẫu nhiên
            </Button>
            <Button variant="secondary" width={188} fontSize={14} onClick={rotate} disabled={!selected || locked}>
              {'Xoay tàu  ↻'}
            </Button>
            <Button
              variant="secondary"
              width={208}
              fontSize={14}
              disabled={locked}
              onClick={() => {
                setPending(null);
                setFleet({});
                setSelected('carrier');
                setOrientation('h');
                setNotice(null);
              }}
            >
              Xếp lại từ đầu
            </Button>
          </div>
        </section>

        <div className="setup__side">
          <section className="fleet-list">
            <h2 className="display fleet-list__title">Hạm đội của bạn</h2>
            <p className="fleet-list__sub muted">{v2 ? 'Mẫu cấu hình · Có thể thay thế' : `5 chiến hạm · ${totalCells} ô biển`}</p>
            <ul className="fleet-list__items">
              {SHIPS.map((ship) => {
                const isBlamed = blame === ship.id;
                const placed = !!fleet[ship.id] && !isBlamed;
                const isSelected = selected === ship.id && !isBlamed;
                return (
                  <li key={ship.id}>
                    <button
                      type="button"
                      className={`fleet-row${isSelected ? ' is-selected' : ''}${isBlamed ? ' is-conflict' : ''}`}
                      aria-pressed={isSelected}
                      onPointerDown={(e) =>
                        startPress(e, ship.id, fleet[ship.id]?.orientation ?? (selected === ship.id ? orientation : 'h'), Math.floor(ship.length / 2))
                      }
                      onClick={() => !locked && select(ship.id)}
                    >
                      <ShipSprite id={ship.id} set="list" width={LIST_WIDTHS[ship.id]} height={26} />
                      <span className="fleet-row__text">
                        <span className="fleet-row__name">{ship.name}</span>
                        <span className="fleet-row__status">
                          {ship.length} ô · {isBlamed ? 'Vị trí đang chồng nhau' : placed ? 'Đã vào vị trí' : isSelected && !v2 ? 'Chọn ô trên biển để đặt' : 'Chưa đặt'}
                        </span>
                      </span>
                      <span className="fleet-row__check" aria-hidden="true">
                        {isBlamed ? '!' : placed ? '✓' : v2 ? <span className="fleet-row__todo" /> : ''}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {v2 ? (
            <section className="ready-card">
              {pending ? (
                <>
                  <div className="ready-card__orient" role="radiogroup" aria-label="Hướng đặt tàu">
                    {(['h', 'v'] as Orientation[]).map((o) => (
                      <button
                        key={o}
                        type="button"
                        role="radio"
                        aria-checked={pending.orientation === o}
                        className="display"
                        onClick={() => {
                          const turned = { ...pending, orientation: o };
                          if (inBounds(turned)) setPending(turned);
                        }}
                      >
                        {o === 'h' ? 'Ngang' : 'Dọc'}
                        <span className={`ready-card__dot${pending.orientation === o ? ' is-on' : ''}`} />
                      </button>
                    ))}
                  </div>
                  <p className="ready-card__text">{pendingOk ? `${span(pending)} hợp lệ · Không chồng tàu.` : `${span(pending)} đang chồng lên tàu khác.`}</p>
                  <Button variant="primary" width={448} fontSize={14} disabled={!pendingOk} onClick={confirmPending}>
                    {`Đặt tàu tại ${span(pending)}`}
                  </Button>
                </>
              ) : (
                <>
                  <h2 className="display ready-card__title">
                    {locked ? `Đang chờ ${opponent}...` : ready ? (v2.kind === 'ai' ? 'Cả hai đã sẵn sàng' : 'Hạm đội đã sẵn sàng!') : 'Bắt đầu với một con tàu'}
                  </h2>
                  <p className="ready-card__text">
                    {locked
                      ? 'Chỉ bắt đầu khi cả hai sẵn sàng.'
                      : ready
                        ? v2.kind === 'ai'
                          ? 'Bắt đầu trận tập khi bạn sẵn sàng.'
                          : 'Xác nhận để máy chủ ghi nhận bố trí của bạn.'
                        : 'Chưa đủ tàu theo cấu hình mẫu.'}
                  </p>
                  {locked || !ready ? (
                    <button type="button" className="ready-card__wait" disabled>
                      {locked ? 'Chờ đối thủ sẵn sàng' : 'Chưa thể sẵn sàng'}
                    </button>
                  ) : (
                    <Button
                      variant="primary"
                      width={448}
                      fontSize={14}
                      disabled={sending}
                      onClick={() => (live ? submit() : v2.kind === 'ai' ? onReady(fleet) : setLocked(true))}
                    >
                      {sending ? 'Đang gửi máy chủ…' : v2.kind === 'ai' ? 'Bắt đầu trận AI' : 'Xác nhận bố trí'}
                    </Button>
                  )}
                </>
              )}
            </section>
          ) : (
          <section className={`ready-card${conflict ? ' is-conflict' : ''}`}>
            <h2 className="display ready-card__title">{ready ? 'Hạm đội đã sẵn sàng!' : conflict ? 'Cần kiểm tra lại vị trí' : 'Sắp xong rồi!'}</h2>
            <p className="ready-card__text">
              {ready
                ? 'Kraken đang chờ bạn. Cùng ra khơi thôi!'
                : blame && victim
                  ? `${SHIP_NAME[blame][0].toUpperCase()}${SHIP_NAME[blame].slice(1)} đang chồng lên ${SHIP_NAME[victim]}.`
                  : `Còn ${SHIPS.length - placedCount} chiến hạm chưa vào vị trí.`}
            </p>
            {conflict ? (
              <button type="button" className="ready-card__blocked" disabled>
                Chưa thể sẵn sàng
              </button>
            ) : (
              <Button variant="primary" width={448} fontSize={14} disabled={!ready} onClick={() => onReady(fleet)}>
                {'Sẵn sàng chiến đấu  →'}
              </Button>
            )}
          </section>
          )}
        </div>
      </div>
    </div>
  );
}
