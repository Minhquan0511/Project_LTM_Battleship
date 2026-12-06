/**
 * Board.jsx - Lưới 10x10 dùng chung cho bàn của mình, bàn tấn công và replay.
 *
 * Props:
 *   grid        : mảng 10x10 các giá trị CELL (xem game/fleet.js)
 *   onCellClick : (row, col) => void   (bỏ trống nếu chỉ để xem)
 *   onCellHover : (row, col) => void   (dùng cho xem trước khi đặt tàu)
 *   preview     : { cells: [[r,c]...], valid: bool }  - ô tô sáng khi rê chuột
 *   disabled    : không cho click
 *   title       : tiêu đề phía trên
 */
import { BOARD_SIZE, CELL } from '../game/fleet.js';

const COLS = 'ABCDEFGHIJ';

const CELL_STYLE = {
  [CELL.EMPTY]: 'bg-sky-900/60',
  [CELL.SHIP]: 'bg-slate-400',
  [CELL.MISS]: 'bg-sky-900/60',
  [CELL.HIT]: 'bg-orange-500',
  [CELL.SUNK]: 'bg-rose-700',
};

export default function Board({ grid, onCellClick, onCellHover, preview, disabled, title }) {
  const previewSet = new Set((preview?.cells ?? []).map(([r, c]) => `${r},${c}`));

  return (
    <div className="inline-block">
      {title && <h3 className="mb-2 text-center font-semibold text-slate-300">{title}</h3>}
      <div
        className="grid gap-0.5 rounded-lg bg-slate-700 p-1"
        style={{ gridTemplateColumns: `1.5rem repeat(${BOARD_SIZE}, 2.25rem)` }}
        onMouseLeave={() => onCellHover?.(null, null)}
      >
        {/* hàng tiêu đề A..J */}
        <div />
        {COLS.split('').map((ch) => (
          <div key={ch} className="text-center text-xs text-slate-400">
            {ch}
          </div>
        ))}

        {grid.map((row, r) => [
          <div key={`h${r}`} className="flex items-center justify-center text-xs text-slate-400">
            {r + 1}
          </div>,
          ...row.map((cell, c) => {
            const inPreview = previewSet.has(`${r},${c}`);
            const previewStyle = inPreview
              ? preview.valid
                ? 'ring-2 ring-emerald-400 ring-inset'
                : 'ring-2 ring-rose-500 ring-inset'
              : '';
            const clickable = onCellClick && !disabled;
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={!clickable}
                onClick={() => onCellClick?.(r, c)}
                onMouseEnter={() => onCellHover?.(r, c)}
                className={`relative h-9 w-9 rounded-sm ${CELL_STYLE[cell]} ${previewStyle} ${
                  clickable ? 'cursor-crosshair hover:brightness-125' : 'cursor-default'
                }`}
              >
                {cell === CELL.MISS && (
                  <span className="absolute inset-0 m-auto h-2 w-2 rounded-full bg-slate-300" />
                )}
                {(cell === CELL.HIT || cell === CELL.SUNK) && (
                  <span className="text-sm font-bold text-white">✕</span>
                )}
              </button>
            );
          }),
        ])}
      </div>
    </div>
  );
}
