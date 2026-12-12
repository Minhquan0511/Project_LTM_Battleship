/**
 * convert.ts - Chuyển đổi giữa kiểu dữ liệu giao diện và kiểu trên đường truyền.
 *
 * Giao diện đặt tên tàu (carrier, battleship...) và dùng toạ độ (col, row),
 * hướng 'h' / 'v'. Server chỉ biết độ dài tàu và hướng 'H' / 'V'.
 */
import type { Fleet, PlacedShip, ShipId } from '../game/fleet';
import { SHIPS, coordLabel } from '../game/fleet';
import type { WireShip } from './protocol';

/** Fleet giao diện -> mảng tàu gửi server (thứ tự 5, 4, 3, 3, 2) */
export function fleetToWire(fleet: Fleet): WireShip[] {
  return SHIPS.map((spec) => fleet[spec.id])
    .filter((s): s is PlacedShip => !!s)
    .map((s) => ({
      length: SHIPS.find((x) => x.id === s.id)!.length,
      row: s.row,
      col: s.col,
      dir: s.orientation === 'h' ? 'H' : 'V',
    }));
}

/**
 * Đoán tên tàu từ độ dài. Hai tàu dài 3 ô: tàu đầu tiên là "cruiser",
 * tàu thứ hai là "submarine" (dựa vào những tên đã dùng trong `taken`).
 */
export function shipIdForLength(length: number, taken: Iterable<ShipId>): ShipId {
  const used = new Set(taken);
  const candidates = SHIPS.filter((s) => s.length === length).map((s) => s.id);
  return candidates.find((id) => !used.has(id)) ?? candidates[0] ?? 'destroyer';
}

export function wireToShip(w: WireShip, taken: Iterable<ShipId>): PlacedShip {
  return { id: shipIdForLength(w.length, taken), col: w.col, row: w.row, orientation: w.dir === 'H' ? 'h' : 'v' };
}

/** Mảng tàu từ server -> Fleet giao diện */
export function wireToFleet(ships: WireShip[] | undefined): Fleet {
  const fleet: Fleet = {};
  for (const w of ships ?? []) {
    const ship = wireToShip(w, Object.keys(fleet) as ShipId[]);
    fleet[ship.id] = ship;
  }
  return fleet;
}

/** Mã trận hiển thị: BS0012 (người - người), AI0007 (đấu với máy) */
export const matchCode = (matchId: number, isAi: boolean) => `${isAi ? 'AI' : 'BS'}${String(matchId).padStart(4, '0')}`;

/** "H5" */
export const cellName = (col: number, row: number) => coordLabel(col, row);

/** Giây Unix -> "29/11 · 14:42" */
export function shortDateTime(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} · ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Giây Unix -> "29/11/2026 14:32:12" */
export function fullDateTime(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Lí do kết thúc trận -> tiếng Việt */
export function reasonText(reason: string): string {
  switch (reason) {
    case 'ALL_SHIPS_SUNK':
      return 'Đánh chìm toàn bộ hạm đội';
    case 'SURRENDER':
      return 'Đầu hàng';
    case 'RECONNECT_TIMEOUT':
      return 'Mất kết nối';
    case 'TURN_TIMEOUT_LIMIT':
      return 'Quá giờ nhiều lần';
    default:
      return reason;
  }
}

/** Tên độ khó AI */
export const AI_NAMES: Record<string, { name: string; level: string }> = {
  EASY: { name: 'Tân binh', level: 'Dễ' },
  MEDIUM: { name: 'Hoa tiêu', level: 'Trung bình' },
  HARD: { name: 'Đô đốc', level: 'Khó' },
};
