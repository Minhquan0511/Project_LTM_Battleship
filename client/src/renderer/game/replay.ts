import type { Fleet, ShipId } from './fleet';
import { DESIGN_FLEET, cellKey, shipCells } from './fleet';

export type Side = 'me' | 'enemy';
export type Result = 'hit' | 'miss';

/** Một phát bắn đã được máy chủ ghi lại */
export interface RecordedShot {
  by: Side;
  cell: string; // "H5"
  result: Result;
}

export interface ReplayScript {
  myFleet: Fleet;
  enemyFleet: Fleet;
  shots: RecordedShot[];
  /** [lượt, số phát bắn đã diễn ra] – nội suy tuyến tính giữa các mốc */
  milestones: Array<[number, number]>;
  /** [lượt, giây] – đồng hồ trận tại các mốc */
  clock: Array<[number, number]>;
  totalTurns: number;
}

const COLS = 'ABCDEFGHIJ';
export const parseCell = (c: string): [number, number] => [COLS.indexOf(c[0]), Number(c.slice(1)) - 1];

/** Ghi phát bắn: kết quả lấy theo hạm đội của bên bị bắn */
function record(by: Side, cells: string[], target: Fleet, forceMiss: string[] = []): RecordedShot[] {
  const occupied = new Set<string>();
  for (const s of Object.values(target)) if (s) for (const [c, r] of shipCells(s)) occupied.add(cellKey(c, r));
  return cells.map((cell) => {
    const [c, r] = parseCell(cell);
    const hit = occupied.has(cellKey(c, r)) && !forceMiss.includes(cell);
    return { by, cell, result: hit ? 'hit' : 'miss' };
  });
}

/** Xen kẽ hai chuỗi phát bắn, bắt đầu từ `first` */
function alternate(first: RecordedShot[], second: RecordedShot[]): RecordedShot[] {
  const out: RecordedShot[] = [];
  for (let i = 0; i < Math.max(first.length, second.length); i++) {
    if (first[i]) out.push(first[i]);
    if (second[i]) out.push(second[i]);
  }
  return out;
}

const interp = (points: Array<[number, number]>, x: number) => {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1][1];
};

/** Số phát bắn đã diễn ra tại một lượt */
export const shotsAtTurn = (s: ReplayScript, turn: number) => Math.round(interp(s.milestones, turn));

/** Lượt (số thứ tự hiển thị) của phát bắn thứ i (đếm từ 1) */
export const turnOfShot = (s: ReplayScript, i: number) =>
  Math.round(interp(s.milestones.map(([t, n]) => [n, t] as [number, number]), i));

export const clockAtTurn = (s: ReplayScript, turn: number) => Math.round(interp(s.clock, turn));

export interface ReplayState {
  /** Phát bắn của mỗi bên lên biển đối phương: key "c,r" */
  onEnemy: Map<string, Result>;
  onMe: Map<string, Result>;
  sunkEnemy: Set<ShipId>;
  sunkMine: Set<ShipId>;
  /** Các phát bắn gần nhất (mới nhất cuối cùng) kèm lượt */
  recent: Array<RecordedShot & { turn: number; sank?: ShipId }>;
}

function sunkIn(fleet: Fleet, shots: Map<string, Result>) {
  const sunk = new Set<ShipId>();
  for (const s of Object.values(fleet)) {
    if (s && shipCells(s).every(([c, r]) => shots.get(cellKey(c, r)) === 'hit')) sunk.add(s.id);
  }
  return sunk;
}

export function replayState(s: ReplayScript, turn: number): ReplayState {
  const n = shotsAtTurn(s, turn);
  const onEnemy = new Map<string, Result>();
  const onMe = new Map<string, Result>();
  const recent: ReplayState['recent'] = [];
  let prevSunkEnemy = new Set<ShipId>();
  let prevSunkMine = new Set<ShipId>();
  s.shots.slice(0, n).forEach((shot, i) => {
    const [c, r] = parseCell(shot.cell);
    (shot.by === 'me' ? onEnemy : onMe).set(cellKey(c, r), shot.result);
    const se = sunkIn(s.enemyFleet, onEnemy);
    const sm = sunkIn(s.myFleet, onMe);
    const sank = [...se].find((x) => !prevSunkEnemy.has(x)) ?? [...sm].find((x) => !prevSunkMine.has(x));
    prevSunkEnemy = se;
    prevSunkMine = sm;
    recent.push({ ...shot, turn: turnOfShot(s, i + 1), sank });
  });
  return { onEnemy, onMe, sunkEnemy: prevSunkEnemy, sunkMine: prevSunkMine, recent: recent.slice(-3) };
}

/* ------------------------------------------------------------------ */
/* Kịch bản theo thiết kế                                              */
/* ------------------------------------------------------------------ */

/** Hạm đội Kraken trong "16 · Xem lại trận đấu" */
const KRAKEN_V1: Fleet = {
  destroyer: { id: 'destroyer', col: 1, row: 2, orientation: 'h' }, // B3–C3
  cruiser: { id: 'cruiser', col: 3, row: 9, orientation: 'h' }, // D10–F10
  submarine: { id: 'submarine', col: 1, row: 6, orientation: 'h' }, // B7–D7
  battleship: { id: 'battleship', col: 8, row: 1, orientation: 'v' }, // I2–I5
  carrier: { id: 'carrier', col: 5, row: 4, orientation: 'v' }, // F5–F9
};

/**
 * Khung 16: tại lượt 18 đã có 22 phát bắn (Figma vẽ thêm một dấu trượt ở D7
 * trùng thân tàu ngầm – bỏ qua để dữ liệu nhất quán).
 */
export const REPLAY_V1: ReplayScript = (() => {
  const mine1 = record('me', ['A1', 'E2', 'H3', 'C5', 'J4', 'I6', 'B9', 'G9', 'B3', 'C3', 'F5', 'F6'], KRAKEN_V1);
  const theirs1 = record('enemy', ['A1', 'F4', 'I2', 'J8', 'C3', 'B8', 'C8', 'D8', 'E9', 'H5'], DESIGN_FLEET);
  // Thứ tự để 3 nước cuối là: Kraken E9 (#16) · Minh Anh F6 (#17) · Kraken H5 (#18)
  const phase1 = [
    ...alternate(mine1.slice(0, 9), theirs1.slice(0, 8)),
    mine1[9],
    mine1[10],
    theirs1[8],
    mine1[11],
    theirs1[9],
  ];
  const mine2 = record('me', ['F7', 'F8', 'F9', 'I2', 'I3', 'I4', 'I5', 'D10', 'E10', 'F10', 'B7', 'C7', 'D7'], KRAKEN_V1);
  const theirs2 = record('enemy', ['G3', 'A6', 'J1'], DESIGN_FLEET);
  const phase2 = alternate(mine2.slice(0, 3), theirs2).concat(mine2.slice(3));
  const shots = [...phase1, ...phase2];
  return {
    myFleet: DESIGN_FLEET,
    enemyFleet: KRAKEN_V1,
    shots,
    milestones: [
      [0, 0],
      [18, phase1.length],
      [64, shots.length],
    ],
    clock: [
      [0, 0],
      [18, 402],
      [64, 588],
    ],
    totalTurns: 64,
  };
})();

/**
 * Khung 57–59, 65: hạm đội mẫu của hai bên có cùng cấu hình (5 tàu 5-4-3-3-2).
 * Lượt 18 = đúng 18 phát bắn; lượt 64 kết thúc khi Minh Anh đánh chìm C5–E5.
 */
export const REPLAY_V2: ReplayScript = (() => {
  const kraken = DESIGN_FLEET;
  const mine1 = record('me', ['A1', 'G10', 'H10', 'F4', 'I2', 'J8', 'E9', 'H5', 'H6'], kraken);
  const theirs1 = record('enemy', ['A1', 'B8', 'C8', 'D8', 'F4', 'I2', 'J8', 'E9', 'H5'], DESIGN_FLEET);
  const phase1 = alternate(mine1, theirs1);
  const phase2 = [
    ...record('me', ['C3'], kraken),
    ...record('enemy', ['C3'], DESIGN_FLEET),
    ...record('me', ['H4', 'H7', 'B2', 'C2', 'D2', 'E2', 'F2', 'B8', 'C8', 'D8', 'C5', 'D5', 'E5'], kraken),
  ];
  const shots = [...phase1, ...phase2];
  return {
    myFleet: DESIGN_FLEET,
    enemyFleet: kraken,
    shots,
    milestones: [
      [0, 0],
      [18, 18],
      [64, shots.length],
    ],
    clock: [
      [0, 0],
      [18, 402],
      [64, 588],
    ],
    totalTurns: 64,
  };
})();
