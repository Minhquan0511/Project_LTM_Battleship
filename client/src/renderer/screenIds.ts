/**
 * Mã định danh màn hình. Mỗi màn gắn với một khung trong Figma "V1.0"
 * (số khung ghi trong ROUTES ở routes.tsx).
 */
export const SCREEN_IDS = [
  // Khung 01–23 · thanh điều hướng phiên bản 1
  'home', 'lobby', 'room', 'setup', 'battle', 'victory', 'leaderboard',
  'login-error', 'register-error', 'players', 'challenges', 'matchmaking', 'ai-difficulty',
  'profile', 'history', 'replay', 'battle-surrender', 'rematch-invite', 'battle-reconnect',
  'defeat', 'battle-pause', 'battle-invalid', 'setup-invalid',
  // Khung 24–68 · thanh điều hướng phiên bản 2
  'home2', 'match-found', 'challenge-sent', 'ai-thinking', 'match-detail', 'settings',
  'notifications', 'battle2-disconnected', 'battle2-restored', 'battle2-reconnect-timeout',
  'battle2-enemy-turn', 'battle2-processing', 'setup2-empty', 'setup2-placing', 'setup2-ready',
  'ai-result', 'rematch-wait', 'login', 'register', 'battle2-turn-timeout',
  'global-ranking', 'history2', 'profile2', 'battle2', 'victory-saved',
  'replay2-start', 'replay2-playing', 'replay2-end', 'ai-setup', 'ai-battle', 'battle2-hit',
  'final-sink', 'defeat2', 'replay2-paused', 'home2-after-win', 'battle2-surrender', 'surrender-result',
  // Danh mục toàn bộ màn (phục vụ duyệt thiết kế)
  'gallery',
] as const;

export type Screen = (typeof SCREEN_IDS)[number];

export const isScreen = (s: string): s is Screen => (SCREEN_IDS as readonly string[]).includes(s);
