export type ShipId = 'carrier' | 'battleship' | 'cruiser' | 'submarine' | 'destroyer';
export type Orientation = 'h' | 'v';

export interface ShipSpec {
  id: ShipId;
  name: string;
  length: number;
}

export interface PlacedShip {
  id: ShipId;
  col: number; // 0 = A
  row: number; // 0 = hàng 01
  orientation: Orientation;
}

export type Fleet = Partial<Record<ShipId, PlacedShip>>;

export const BOARD_SIZE = 10;
export const COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

export const SHIPS: ShipSpec[] = [
  { id: 'carrier', name: 'Tàu sân bay', length: 5 },
  { id: 'battleship', name: 'Thiết giáp hạm', length: 4 },
  { id: 'cruiser', name: 'Tàu tuần dương', length: 3 },
  { id: 'submarine', name: 'Tàu ngầm', length: 3 },
  { id: 'destroyer', name: 'Tàu khu trục', length: 2 },
];

export const shipSpec = (id: ShipId) => SHIPS.find((s) => s.id === id)!;

export const cellKey = (col: number, row: number) => `${col},${row}`;
export const coordLabel = (col: number, row: number) => `${COLUMNS[col]}${row + 1}`;

export function shipCells(ship: PlacedShip): Array<[number, number]> {
  const { length } = shipSpec(ship.id);
  return Array.from({ length }, (_, i) =>
    ship.orientation === 'h' ? [ship.col + i, ship.row] : [ship.col, ship.row + i],
  );
}

/** Kiểm tra tàu nằm trong biển và không chồng lên tàu khác. */
export function canPlace(fleet: Fleet, ship: PlacedShip): boolean {
  const occupied = new Set(
    Object.values(fleet)
      .filter((s): s is PlacedShip => !!s && s.id !== ship.id)
      .flatMap(shipCells)
      .map(([c, r]) => cellKey(c, r)),
  );
  return shipCells(ship).every(
    ([c, r]) => c >= 0 && r >= 0 && c < BOARD_SIZE && r < BOARD_SIZE && !occupied.has(cellKey(c, r)),
  );
}

/** Tàu nằm trọn trong bàn cờ (không xét chồng nhau) */
export const inBounds = (ship: PlacedShip) =>
  shipCells(ship).every(([c, r]) => c >= 0 && r >= 0 && c < BOARD_SIZE && r < BOARD_SIZE);

/** Các ô bị hai tàu cùng chiếm và danh sách tàu liên quan */
export function overlaps(fleet: Fleet): { cells: Set<string>; ships: Set<ShipId> } {
  const owner = new Map<string, ShipId>();
  const cells = new Set<string>();
  const ships = new Set<ShipId>();
  for (const s of Object.values(fleet)) {
    if (!s) continue;
    for (const [c, r] of shipCells(s)) {
      const key = cellKey(c, r);
      const prev = owner.get(key);
      if (prev) {
        cells.add(key);
        ships.add(prev);
        ships.add(s.id);
      } else owner.set(key, s.id);
    }
  }
  return { cells, ships };
}

export function randomFleet(): Fleet {
  for (;;) {
    const fleet: Fleet = {};
    let ok = true;
    for (const spec of SHIPS) {
      let placed = false;
      for (let attempt = 0; attempt < 200 && !placed; attempt++) {
        const ship: PlacedShip = {
          id: spec.id,
          orientation: Math.random() < 0.5 ? 'h' : 'v',
          col: Math.floor(Math.random() * BOARD_SIZE),
          row: Math.floor(Math.random() * BOARD_SIZE),
        };
        if (canPlace(fleet, ship)) {
          fleet[spec.id] = ship;
          placed = true;
        }
      }
      if (!placed) ok = false;
    }
    if (ok) return fleet;
  }
}

/** Bố cục đúng như khung "04 · Xếp hạm đội" trong Figma. */
export const DESIGN_FLEET: Fleet = {
  carrier: { id: 'carrier', col: 1, row: 1, orientation: 'h' },
  battleship: { id: 'battleship', col: 7, row: 3, orientation: 'v' },
  cruiser: { id: 'cruiser', col: 2, row: 4, orientation: 'h' },
  submarine: { id: 'submarine', col: 1, row: 7, orientation: 'h' },
  destroyer: { id: 'destroyer', col: 6, row: 9, orientation: 'h' },
};

export const fleetCount = (fleet: Fleet) => Object.values(fleet).filter(Boolean).length;
export const totalCells = SHIPS.reduce((sum, s) => sum + s.length, 0);
