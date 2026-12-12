import type { Fleet, ShipId } from './fleet';
import { BOARD_SIZE, SHIPS, cellKey, shipCells } from './fleet';

export type ShotResult = 'hit' | 'miss';
export type Shots = Record<string, ShotResult>;

/** Hạm đội (ẩn) của Kraken – khớp các phát bắn đã có trong khung "05 · Trận đấu". */
export const ENEMY_FLEET: Fleet = {
  submarine: { id: 'submarine', col: 2, row: 0, orientation: 'h' }, // C1–E1
  destroyer: { id: 'destroyer', col: 1, row: 2, orientation: 'h' }, // B3–C3 (đã chìm)
  battleship: { id: 'battleship', col: 5, row: 4, orientation: 'v' }, // F5–F8
  cruiser: { id: 'cruiser', col: 8, row: 7, orientation: 'v' }, // I8–I10
  carrier: { id: 'carrier', col: 0, row: 9, orientation: 'h' }, // A10–E10
};

/** Các phát bắn đã diễn ra trước lượt 18 (theo thiết kế). [cột, hàng] */
export const SEED_PLAYER_SHOTS: Array<[number, number]> = [
  [1, 2], [2, 2], [5, 4], [5, 5], // B3, C3, F5, F6
  [0, 0], [4, 1], [7, 2], [9, 3], [1, 4], [8, 5], [3, 6], [1, 8], [6, 8], // trượt
];

export const SEED_ENEMY_SHOTS: Array<[number, number]> = [
  [7, 4], [1, 7], [2, 7], [3, 7], // H5, B8, C8, D8
  [0, 0], [5, 3], [8, 1], [9, 7], [4, 8], [2, 2], // trượt
];

export function occupiedCells(fleet: Fleet): Map<string, ShipId> {
  const map = new Map<string, ShipId>();
  for (const ship of Object.values(fleet)) {
    if (!ship) continue;
    for (const [c, r] of shipCells(ship)) map.set(cellKey(c, r), ship.id);
  }
  return map;
}

export function fire(fleet: Fleet, shots: Shots, col: number, row: number): Shots {
  const key = cellKey(col, row);
  if (shots[key]) return shots;
  return { ...shots, [key]: occupiedCells(fleet).has(key) ? 'hit' : 'miss' };
}

export function sunkShips(fleet: Fleet, shots: Shots): Set<ShipId> {
  const sunk = new Set<ShipId>();
  for (const ship of Object.values(fleet)) {
    if (ship && shipCells(ship).every(([c, r]) => shots[cellKey(c, r)] === 'hit')) sunk.add(ship.id);
  }
  return sunk;
}

export const shipsAfloat = (fleet: Fleet, shots: Shots) => SHIPS.length - sunkShips(fleet, shots).size;

/** AI đơn giản: săn quanh ô trúng chưa chìm, nếu không thì bắn ngẫu nhiên theo ô cờ. */
export function chooseEnemyShot(fleet: Fleet, shots: Shots): [number, number] {
  const sunk = sunkShips(fleet, shots);
  const owner = occupiedCells(fleet);
  const free = (c: number, r: number) => c >= 0 && r >= 0 && c < BOARD_SIZE && r < BOARD_SIZE && !shots[cellKey(c, r)];

  const openHits = Object.entries(shots)
    .filter(([key, res]) => res === 'hit' && !sunk.has(owner.get(key)!))
    .map(([key]) => key.split(',').map(Number) as [number, number]);

  for (const [c, r] of openHits) {
    const around: Array<[number, number]> = [
      [c + 1, r],
      [c - 1, r],
      [c, r + 1],
      [c, r - 1],
    ];
    const options = around.filter(([x, y]) => free(x, y));
    if (options.length) return options[Math.floor(Math.random() * options.length)];
  }

  const candidates: Array<[number, number]> = [];
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++) if (free(c, r) && (c + r) % 2 === 0) candidates.push([c, r]);
  if (!candidates.length)
    for (let r = 0; r < BOARD_SIZE; r++) for (let c = 0; c < BOARD_SIZE; c++) if (free(c, r)) candidates.push([c, r]);
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export const formatClock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Hạm đội Kraken ở các khung trận đấu phiên bản 2 (27, 31–35, 43, 55, 61, 62, 67).
 * Bố trí được chọn để mọi dấu bắn trong Figma đều hợp lệ: thiết giáp hạm H4–H7
 * (đã trúng H5, H6 – mục tiêu H7), tàu khu trục G10–H10 đã chìm.
 */
export const KRAKEN_V2: Fleet = {
  carrier: { id: 'carrier', col: 1, row: 2, orientation: 'h' }, // B3–F3
  battleship: { id: 'battleship', col: 7, row: 3, orientation: 'v' }, // H4–H7
  cruiser: { id: 'cruiser', col: 9, row: 5, orientation: 'v' }, // J6–J8
  submarine: { id: 'submarine', col: 2, row: 7, orientation: 'h' }, // C8–E8
  destroyer: { id: 'destroyer', col: 6, row: 9, orientation: 'h' }, // G10–H10
};

export const SEED_PLAYER_SHOTS_V2: Array<[number, number]> = [
  [6, 9], [7, 9], [7, 4], [7, 5], // G10, H10, H5, H6
  [0, 0], [4, 1], [7, 2], [2, 4], [8, 5], [3, 6], [1, 8], [6, 8], [9, 3], // trượt
];
