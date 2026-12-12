import type { ReactNode } from 'react';
import { boardArt } from '../assets';
import type { Fleet, ShipId } from '../game/fleet';
import { cellKey, shipCells } from '../game/fleet';
import { Board, CellMark, type BoardTone } from './Board';
import { BoardShip } from './Ship';

const CELL = 36;

export interface FleetBoardProps {
  tone: Extract<BoardTone, 'home' | 'enemy'>;
  label: string;
  fleet: Fleet;
  /** Phát bắn lên biển này: key "c,r" */
  shots: Map<string, 'hit' | 'miss'>;
  sunk: Set<ShipId>;
  /**
   * Cách vẽ ô đã chìm trên biển đối thủ:
   * "tile" = ô đỏ 32px + biểu tượng chìm (khung 16, 05), "hit" = chỉ dấu trúng.
   */
  sunkStyle?: 'tile' | 'hit';
  /**
   * "v2" (khung 28, 57–59, 63, 65): nhãn toạ độ 16px, mọi ô trúng tô #ffd8c8
   * và dùng dấu trúng 20px trên cả hai biển.
   */
  variant?: 'v1' | 'v2';
  /** Ẩn tàu chưa chìm (biển đối thủ khi đang đấu) */
  hideAfloat?: boolean;
  children?: ReactNode;
  outside?: ReactNode;
}

/** Bàn cờ 36px chỉ hiển thị: tàu + dấu trượt / trúng / chìm theo đúng kích thước Figma. */
export function FleetBoard({ tone, label, fleet, shots, sunk, sunkStyle = 'tile', variant = 'v1', hideAfloat, children, outside }: FleetBoardProps) {
  const sunkCells = new Set<string>();
  for (const id of sunk) {
    const s = fleet[id];
    if (s) for (const [c, r] of shipCells(s)) sunkCells.add(cellKey(c, r));
  }
  const v2 = variant === 'v2';
  const smallHits = tone === 'home' || v2;

  return (
    <Board cell={CELL} tone={tone} label={label} outside={outside} className={v2 ? 'board--v2' : undefined}>
      {v2 &&
        [...shots].map(([key, res]) => {
          if (res !== 'hit') return null;
          const [c, r] = key.split(',').map(Number);
          return <div key={`bg-${key}`} className="board__hit-cell" style={{ left: c * CELL - 2, top: r * CELL - 2, width: CELL, height: CELL }} />;
        })}
      {Object.values(fleet).map((s) =>
        s && !(hideAfloat && !sunk.has(s.id)) ? (
          <BoardShip key={s.id} id={s.id} col={s.col} row={s.row} orientation={s.orientation} cell={CELL} set="battle" sunk={sunk.has(s.id)} />
        ) : null,
      )}
      {[...shots].map(([key, res]) => {
        const [c, r] = key.split(',').map(Number);
        if (res === 'miss')
          return (
            <CellMark key={key} col={c} row={r} cell={CELL} size={6}>
              <img src={boardArt.miss} alt="" />
            </CellMark>
          );
        if (!smallHits && sunkStyle === 'tile' && sunkCells.has(key))
          return (
            <CellMark key={key} col={c} row={r} cell={CELL} size={32} className="board__mark--sunk">
              <img src={boardArt.sunk} alt="" />
            </CellMark>
          );
        return (
          <CellMark key={key} col={c} row={r} cell={CELL} size={smallHits ? 20 : 24}>
            <img src={smallHits ? boardArt.hitSmall : boardArt.hit} alt="" />
          </CellMark>
        );
      })}
      {children}
    </Board>
  );
}
