import type { ReactNode } from 'react';
import { boardArt } from '../assets';
import { BOARD_SIZE, COLUMNS, coordLabel } from '../game/fleet';
import './Board.css';

export type BoardTone = 'home' | 'enemy' | 'setup';

interface BoardProps {
  /** 40px ở màn xếp tàu, 36px ở màn trận đấu */
  cell: 40 | 36;
  tone: BoardTone;
  /** Nội dung phủ lên lưới (tàu, dấu bắn, ô ngắm) – toạ độ tính trong khung lưới */
  children?: ReactNode;
  /** Nội dung nằm ngoài vùng cắt của lưới (vd. nhãn toạ độ đang chọn) */
  outside?: ReactNode;
  onCellClick?: (col: number, row: number) => void;
  onCellHover?: (col: number, row: number) => void;
  onLeave?: () => void;
  isCellDisabled?: (col: number, row: number) => boolean;
  label: string;
  className?: string;
}

/**
 * Lưới toạ độ 10 × 10. Trong Figma mỗi ô có viền 1px riêng và lưới bắt đầu
 * tại −2px (đè lên viền 2px của khung), nên lớp ô cũng được dịch −2px.
 */
export function Board({ cell, tone, children, outside, onCellClick, onCellHover, onLeave, isCellDisabled, label, className }: BoardProps) {
  const size = cell * BOARD_SIZE;
  const interactive = !!onCellClick;
  const rowLabelTop = cell === 40 ? 15 : 12;

  return (
    <div className={`board board--${tone} board--cell-${cell}${className ? ` ${className}` : ''}`} style={{ width: size, height: size }}>
      {COLUMNS.map((c, i) => (
        <span key={c} className="board__col-label" style={{ left: i * cell - 2, width: cell }}>
          {c}
        </span>
      ))}
      {Array.from({ length: BOARD_SIZE }, (_, r) => (
        <span key={r} className="board__row-label" style={{ top: r * cell - 2 + rowLabelTop }}>
          {String(r + 1).padStart(2, '0')}
        </span>
      ))}

      <div className="board__sea" role="grid" aria-label={label} onMouseLeave={onLeave}>
        <div className="board__cells" style={{ gridTemplateColumns: `repeat(${BOARD_SIZE}, ${cell}px)`, gridAutoRows: cell }}>
          {Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, i) => {
            const col = i % BOARD_SIZE;
            const row = Math.floor(i / BOARD_SIZE);
            const dark = (col + row) % 2 === 0;
            const className = `board__cell ${dark ? 'is-dark' : 'is-light'}`;
            return interactive ? (
              <button
                key={i}
                type="button"
                className={className}
                aria-label={coordLabel(col, row)}
                disabled={isCellDisabled?.(col, row)}
                onClick={() => onCellClick?.(col, row)}
                onMouseEnter={() => onCellHover?.(col, row)}
              />
            ) : (
              <div key={i} className={className} role="gridcell" aria-label={coordLabel(col, row)} />
            );
          })}
        </div>
        <div className="board__overlay">{children}</div>
      </div>
      {outside}
    </div>
  );
}

/** Đặt một dấu (trượt / trúng / chìm) vào giữa ô. */
export function CellMark({ col, row, cell, size, children, className }: { col: number; row: number; cell: number; size: number; children: ReactNode; className?: string }) {
  const offset = (cell - size) / 2;
  return (
    <div className={`board__mark ${className ?? ''}`} style={{ left: col * cell - 2 + offset, top: row * cell - 2 + offset, width: size, height: size }}>
      {children}
    </div>
  );
}

/** Dấu một phát bắn; hoạt ảnh chạy một lần khi dấu xuất hiện hoặc đổi loại. */
export function ShotMark({ col, row, cell, kind, fresh }: { col: number; row: number; cell: number; kind: 'hit' | 'miss' | 'sunk'; fresh?: boolean }) {
  return (
    <CellMark col={col} row={row} cell={cell} size={34} className={`board__mark--${kind}${fresh ? ' board__mark--fresh' : ''}`}>
      <img src={boardArt[kind]} alt="" />
    </CellMark>
  );
}
