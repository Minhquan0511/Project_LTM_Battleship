export type Outcome = 'win' | 'loss';

export interface MatchRecord {
  code: string;
  opponent: string;
  /** "29/11 · 14:42" */
  when: string;
  outcome: Outcome;
  /** Lý do thua nếu có */
  note?: string;
  /** null = trận AI, không tính ELO */
  elo: number | null;
  duration: string;
  ai?: boolean;
}

/** Các trận gần nhất của Minh Anh (khung 15, 28, 53) */
export const HISTORY: MatchRecord[] = [
  { code: 'BS2048', opponent: 'Kraken', when: '29/11 · 14:42', outcome: 'win', elo: 19, duration: '09:48' },
  { code: 'AI0086', opponent: 'Hoa tiêu · AI', when: '29/11 · 14:20', outcome: 'win', elo: null, duration: '07:36', ai: true },
  { code: 'BS2031', opponent: 'Cánh Buồm', when: '28/11 · 20:18', outcome: 'loss', note: 'Đầu hàng', elo: -16, duration: '05:21' },
  { code: 'BS2026', opponent: 'Hải Đăng', when: '28/11 · 19:44', outcome: 'win', elo: 22, duration: '11:02' },
  { code: 'BS2012', opponent: 'Mèo Biển', when: '27/11 · 21:10', outcome: 'loss', note: 'Mất kết nối', elo: -14, duration: '08:14' },
  { code: 'BS2004', opponent: 'San Hô', when: '27/11 · 20:36', outcome: 'win', elo: 20, duration: '10:45' },
];

export const STATS = { total: 136, wins: 84, losses: 52, winRate: '61,8%', elo: 1259 };

/** "+19" / "−16" (dấu trừ Unicode như Figma) */
export const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
