/**
 * fleet.js - Đội tàu và bàn cờ phía client.
 *
 * Kiểm tra ở đây CHỈ để giao diện phản hồi nhanh (tô đỏ tàu đặt sai).
 * Server mới là bên quyết định cuối cùng (server/src/game/board.c).
 */

export const BOARD_SIZE = 10;

/** Đội hình chuẩn - phải giống FLEET_LENGTHS trong server/src/game/board.c */
export const FLEET = [
  { id: 0, name: 'Tàu sân bay', length: 5 },
  { id: 1, name: 'Thiết giáp hạm', length: 4 },
  { id: 2, name: 'Tuần dương hạm', length: 3 },
  { id: 3, name: 'Tàu ngầm', length: 3 },
  { id: 4, name: 'Tàu khu trục', length: 2 },
];

/** Trạng thái một ô khi hiển thị */
export const CELL = {
  EMPTY: 'empty',
  SHIP: 'ship',
  MISS: 'miss',
  HIT: 'hit',
  SUNK: 'sunk',
};

/** Tạo bàn cờ 10x10 toàn giá trị value */
export function createGrid(value = CELL.EMPTY) {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(value));
}

/** Danh sách ô của một tàu {length, row, col, dir: 'H'|'V'} */
export function shipCells(ship) {
  const cells = [];
  for (let i = 0; i < ship.length; i++) {
    cells.push(ship.dir === 'H' ? [ship.row, ship.col + i] : [ship.row + i, ship.col]);
  }
  return cells;
}

export function inBoard(row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

/** Có đặt được tàu này không, khi các tàu khác (others) đã nằm trên bàn */
export function canPlace(ship, others) {
  const occupied = new Set(others.flatMap(shipCells).map(([r, c]) => `${r},${c}`));
  return shipCells(ship).every(([r, c]) => inBoard(r, c) && !occupied.has(`${r},${c}`));
}

/** Bố trí ngẫu nhiên, luôn hợp lệ */
export function randomFleet() {
  const placed = [];
  for (const def of FLEET) {
    for (;;) {
      const dir = Math.random() < 0.5 ? 'H' : 'V';
      const ship = {
        id: def.id,
        length: def.length,
        dir,
        row: Math.floor(Math.random() * BOARD_SIZE),
        col: Math.floor(Math.random() * BOARD_SIZE),
      };
      if (canPlace(ship, placed)) {
        placed.push(ship);
        break;
      }
    }
  }
  return placed;
}

/** Vẽ đội tàu lên một bàn cờ mới */
export function gridFromShips(ships) {
  const grid = createGrid();
  for (const ship of ships) {
    for (const [r, c] of shipCells(ship)) grid[r][c] = CELL.SHIP;
  }
  return grid;
}
