import { icons } from '../assets';

export type PlayerStatus = 'ready' | 'playing' | 'placing';

export interface OnlinePlayer {
  name: string;
  elo: number;
  status: PlayerStatus;
  badge: string;
  icon: string;
}

/** Danh sách thuyền trưởng trực tuyến trong khung "10 · Người chơi trực tuyến" */
export const ONLINE_PLAYERS: OnlinePlayer[] = [
  { name: 'Kraken', elo: 1315, status: 'ready', badge: '#def6f3', icon: icons.fleetCrown },
  { name: 'Cánh Buồm', elo: 1260, status: 'ready', badge: '#fff1ce', icon: icons.fleetStar },
  { name: 'Hải Đăng', elo: 2980, status: 'playing', badge: '#eae7ff', icon: icons.fleetAnchor },
  { name: 'Cá Mập Nhỏ', elo: 2840, status: 'ready', badge: '#e4f1fe', icon: icons.fleetCrown },
  { name: 'Mèo Biển', elo: 2760, status: 'placing', badge: '#ffe6db', icon: icons.fleetStar },
  { name: 'Bạch Tuộc', elo: 2250, status: 'playing', badge: '#def6f3', icon: icons.fleetAnchor },
];

export const fmt = (n: number) => n.toLocaleString('vi-VN');

/** Tổng số người chơi đang trực tuyến (danh sách chỉ hiện 6 người đầu) */
export const ONLINE_TOTAL = 18;
