import { shipArt, sunkShipArt } from '../assets';
import type { Orientation, ShipId } from '../game/fleet';
import { shipSpec } from '../game/fleet';
import { InsetArt, type Inset } from './InsetArt';

type ArtSet = 'place' | 'battle' | 'list';

/** Ràng buộc (top/right/bottom/left %) của nhóm vector trong từng mô hình tàu. */
const ART_INSETS: Record<ArtSet, Record<ShipId, { outer: Inset; inner: Inset }>> = {
  place: {
    carrier: { outer: [6.88, 1.05, 9.38, 1.05], inner: [-2.05, -0.46, -3.17, -0.46] },
    battleship: { outer: [7.81, 1.33, 9.38, 1.33], inner: [-3.21, -0.58, -3.21, -0.58] },
    cruiser: { outer: [7.81, 1.82, 9.38, 1.82], inner: [-3.21, -0.8, -3.21, -0.8] },
    submarine: { outer: [6.25, 3.64, 6.25, 2.73], inner: [-2.14, -0.83, -2.14, -0.78] },
    destroyer: { outer: [7.81, 2.86, 9.38, 2.86], inner: [-3.21, -1.29, -3.21, -1.29] },
  },
  battle: {
    carrier: { outer: [6.88, 1.18, 9.38, 1.18], inner: [-2.16, -0.5, -3.28, -0.5] },
    battleship: { outer: [7.81, 1.49, 9.38, 1.49], inner: [-3.31, -0.63, -3.31, -0.63] },
    cruiser: { outer: [7.81, 2.04, 9.38, 2.04], inner: [-3.31, -0.88, -3.31, -0.88] },
    submarine: { outer: [6.25, 4.08, 6.25, 3.06], inner: [-2.21, -0.9, -2.21, -0.85] },
    destroyer: { outer: [7.81, 3.23, 9.38, 3.23], inner: [-3.31, -1.42, -3.31, -1.42] },
  },
  list: {
    carrier: { outer: [6.88, 1.96, 9.38, 1.96], inner: [-2.4, -0.78, -3.52, -0.78] },
    battleship: { outer: [7.81, 2.13, 9.38, 2.13], inner: [-3.56, -0.85, -3.56, -0.85] },
    cruiser: { outer: [7.81, 1.37, 9.38, 2.44], inner: [-3.56, -1.43, -3.56, -0.97] },
    submarine: { outer: [6.25, 4.88, 6.25, 3.66], inner: [-2.38, -1.02, -2.38, -0.96] },
    destroyer: { outer: [7.81, 3.03, 9.38, 3.03], inner: [-3.56, -1.24, -3.56, -1.24] },
  },
};

/** Ràng buộc của "Thân tàu hư hại" (phần đuôi gãy tràn ra ngoài khung) */
const SUNK_INSETS: Partial<Record<ShipId, { outer: Inset; inner: Inset }>> = {
  submarine: { outer: [6.25, -12.04, 6.25, 3.06], inner: [-2.21, -0.77, -2.21, -0.73] },
  destroyer: { outer: [7.81, -13.23, 9.38, 3.23], inner: [-3.31, -1.21, -3.31, -1.21] },
};

/** Kích thước mô hình trong danh sách hạm đội (Figma: cao 26px). */
export const LIST_WIDTHS: Record<ShipId, number> = {
  carrier: 102,
  battleship: 94,
  cruiser: 82,
  submarine: 82,
  destroyer: 66,
};

interface ShipSpriteProps {
  id: ShipId;
  set: ArtSet;
  width: number;
  height: number;
  /** Chỉ dùng với set "battle": tàu ngầm / tàu khu trục có bản hư hại riêng khi đã chìm */
  sunk?: boolean;
}

export function ShipSprite({ id, set, width, height, sunk }: ShipSpriteProps) {
  const damaged = set === 'battle' && sunk && SUNK_INSETS[id] && sunkShipArt[id];
  const { outer, inner } = damaged ? SUNK_INSETS[id]! : ART_INSETS[set][id];
  const src = damaged ? sunkShipArt[id]! : shipArt[set][id];
  return (
    <div style={{ position: 'relative', width, height, overflow: 'hidden' }}>
      <InsetArt src={src} outer={outer} inner={inner} />
    </div>
  );
}

interface BoardShipProps {
  id: ShipId;
  col: number;
  row: number;
  orientation: Orientation;
  cell: number;
  set: 'place' | 'battle';
  sunk?: boolean;
  dimmed?: boolean;
}

/** Tàu đặt trên lưới – toạ độ khớp cách Figma canh tàu trong ô. */
export function BoardShip({ id, col, row, orientation, cell, set, sunk, dimmed }: BoardShipProps) {
  const thickness = cell === 40 ? 32 : 30;
  const length = shipSpec(id).length * cell - 10;
  const cross = (cell - thickness) / 2;
  const style =
    orientation === 'h'
      ? { left: col * cell - 2 + 5, top: row * cell - 2 + cross, width: length, height: thickness }
      : { left: col * cell - 2 + cross - 1, top: row * cell - 2 + 6, width: thickness, height: length };

  return (
    <div className="board__ship" style={{ ...style, opacity: dimmed ? 0.45 : 1 }}>
      {orientation === 'h' ? (
        <ShipSprite id={id} set={set} width={length} height={thickness} sunk={sunk} />
      ) : (
        <div style={{ transform: 'rotate(90deg)', flex: 'none' }}>
          <ShipSprite id={id} set={set} width={length} height={thickness} sunk={sunk} />
        </div>
      )}
    </div>
  );
}
