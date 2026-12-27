import type { ReactNode } from 'react';
import type { NavTarget } from './components/TopBar';
import type { NavV2 } from './components/TopBarV2';
import type { Fleet } from './game/fleet';
import { DESIGN_FLEET } from './game/fleet';
import type { Screen } from './screenIds';
import type { MatchResult } from './screens/BattleScreen';
import { AiDifficultyScreen } from './screens/AiDifficultyScreen';
import { Battle2Screen } from './screens/Battle2Screen';
import { BattleScreen } from './screens/BattleScreen';
import { ChallengeSentScreen } from './screens/ChallengeSentScreen';
import { ChallengesScreen } from './screens/ChallengesScreen';
import { FleetSetupScreen } from './screens/FleetSetupScreen';
import { GalleryScreen } from './screens/GalleryScreen';
import { Home2Screen } from './screens/Home2Screen';
import { GlobalRankingScreen } from './screens/GlobalRankingScreen';
import { History2Screen } from './screens/History2Screen';
import { HistoryScreen } from './screens/HistoryScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MatchDetailScreen } from './screens/MatchDetailScreen';
import { MatchFoundScreen } from './screens/MatchFoundScreen';
import { MatchmakingScreen } from './screens/MatchmakingScreen';
import { PlayersScreen } from './screens/PlayersScreen';
import { Profile2Screen } from './screens/Profile2Screen';
import { ProfileScreen } from './screens/ProfileScreen';
import { RegisterScreen } from './screens/RegisterScreen';
import { Replay2Screen } from './screens/Replay2Screen';
import { ReplayScreen } from './screens/ReplayScreen';
import { RematchWaitScreen } from './screens/RematchWaitScreen';
import { Result2Screen } from './screens/Result2Screen';
import { RoomScreen } from './screens/RoomScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { DESIGN_DEFEAT, VictoryScreen } from './screens/VictoryScreen';

/** Trạng thái dùng chung giữa các màn. */
export interface AppCtx {
  go: (s: Screen) => void;
  player: { name: string; rank: string; elo: number };
  fleet: Fleet;
  setFleet: (f: Fleet) => void;
  result: MatchResult | null;
  finishMatch: (r: MatchResult) => void;
  /** Màn này đang hiện dữ liệu thật từ máy chủ (route.live và đã đăng nhập) */
  live: boolean;
  /** Có máy chủ và không ở chế độ duyệt thiết kế (#gallery, #fNN) */
  server: boolean;
}

export type TopChrome =
  | { kind: 'v1'; active: NavTarget | null }
  | { kind: 'auth'; action: 'Tạo tài khoản' | 'Đăng nhập'; target: Screen }
  | { kind: 'v2'; active: NavV2 | null; bell?: boolean; shortRank?: boolean; profile?: string; menu?: string }
  | { kind: 'none' };

export interface Route {
  /** Số khung trong Figma */
  frame: number | null;
  title: string;
  top: TopChrome;
  footer: 'v1' | 'v2' | 'none';
  /** Màn dùng dữ liệu thật khi đã đăng nhập (các màn khác dùng dữ liệu mẫu) */
  live?: true;
  render: (ctx: AppCtx) => ReactNode;
}

const v1 = (active: NavTarget | null): TopChrome => ({ kind: 'v1', active });
const v2 = (active: NavV2 | null, extra: Partial<Extract<TopChrome, { kind: 'v2' }>> = {}): TopChrome => ({ kind: 'v2', active, ...extra });

export const ROUTES: Partial<Record<Screen, Route>> = {
  home: { frame: 1, title: 'Trang chủ', top: v1('home'), footer: 'v1', render: (c) => <HomeScreen onNavigate={c.go} /> },
  lobby: { frame: 2, title: 'Sảnh chơi', top: v1('lobby'), footer: 'v1', render: (c) => <LobbyScreen onNavigate={c.go} /> },
  room: { frame: 3, title: 'Phòng chờ', top: v1('lobby'), footer: 'v1', render: (c) => <RoomScreen onNavigate={c.go} /> },
  setup: {
    frame: 4,
    title: 'Xếp hạm đội',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => (
      <FleetSetupScreen
        initialFleet={c.fleet}
        onReady={(f) => {
          c.setFleet(f);
          c.go('battle');
        }}
      />
    ),
  },
  battle: {
    frame: 5,
    title: 'Trận đấu',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => <BattleScreen fleet={c.fleet} playerName={c.player.name} onFinish={c.finishMatch} onNavigate={c.go} />,
  },
  victory: {
    frame: 6,
    title: 'Kết quả chiến thắng',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => <VictoryScreen result={c.result?.winner === 'player' ? c.result : null} playerName={c.player.name} onNavigate={c.go} />,
  },
  leaderboard: { frame: 7, title: 'Bảng xếp hạng', top: v1('leaderboard'), footer: 'v1', render: (c) => <LeaderboardScreen onNavigate={c.go} /> },
  'login-error': {
    frame: 8,
    title: 'Đăng nhập · lỗi',
    top: { kind: 'auth', action: 'Tạo tài khoản', target: 'register' },
    footer: 'v1',
    render: (c) => <LoginScreen initialError onSuccess={() => c.go('home')} onRegister={() => c.go('register')} />,
  },
  login: {
    frame: 41,
    title: 'Đăng nhập',
    top: { kind: 'auth', action: 'Tạo tài khoản', target: 'register' },
    footer: 'v1',
    render: (c) => <LoginScreen server={c.server} onSuccess={() => c.go('home2')} onRegister={() => c.go('register')} />,
  },
  'register-error': {
    frame: 9,
    title: 'Đăng ký · tên đã dùng',
    top: { kind: 'auth', action: 'Đăng nhập', target: 'login' },
    footer: 'v1',
    render: (c) => <RegisterScreen initialError onCreated={() => c.go('home2')} onLogin={() => c.go('login')} />,
  },
  register: {
    frame: 42,
    title: 'Đăng ký',
    top: { kind: 'auth', action: 'Đăng nhập', target: 'login' },
    footer: 'v1',
    render: (c) => <RegisterScreen server={c.server} onCreated={() => c.go('home2')} onLogin={() => c.go('login')} />,
  },
  players: { frame: 10, title: 'Người chơi trực tuyến', top: v1('lobby'), footer: 'v1', live: true, render: (c) => <PlayersScreen live={c.live} onNavigate={c.go} /> },
  challenges: { frame: 11, title: 'Trung tâm thách đấu', top: v1('lobby'), footer: 'v1', live: true, render: (c) => <ChallengesScreen live={c.live} onNavigate={c.go} /> },
  matchmaking: { frame: 12, title: 'Đang tìm trận', top: v1('lobby'), footer: 'v1', live: true, render: (c) => <MatchmakingScreen live={c.live} onNavigate={c.go} /> },
  'ai-difficulty': { frame: 13, title: 'Chọn độ khó AI', top: v1('lobby'), footer: 'v1', live: true, render: (c) => <AiDifficultyScreen live={c.live} onNavigate={c.go} /> },
  profile: { frame: 14, title: 'Hồ sơ cá nhân', top: v1(null), footer: 'v1', render: (c) => <ProfileScreen onNavigate={c.go} /> },
  history: { frame: 15, title: 'Lịch sử trận đấu', top: v1(null), footer: 'v1', render: (c) => <HistoryScreen onNavigate={c.go} /> },
  replay: { frame: 16, title: 'Xem lại trận đấu', top: v1(null), footer: 'v1', render: (c) => <ReplayScreen onNavigate={c.go} /> },
  defeat: {
    frame: 20,
    title: 'Kết quả thua trận',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => <VictoryScreen result={c.result?.winner === 'enemy' ? c.result : DESIGN_DEFEAT} playerName={c.player.name} onNavigate={c.go} />,
  },
  'battle-surrender': {
    frame: 17,
    title: 'Xác nhận đầu hàng',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => <BattleScreen fleet={c.fleet} playerName={c.player.name} onFinish={c.finishMatch} onNavigate={c.go} initialDialog="surrender" />,
  },
  'rematch-invite': {
    frame: 18,
    title: 'Lời mời tái đấu',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => <VictoryScreen result={null} playerName={c.player.name} onNavigate={c.go} rematchInvite />,
  },
  'battle-reconnect': {
    frame: 19,
    title: 'Kết nối lại',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => <BattleScreen fleet={c.fleet} playerName={c.player.name} onFinish={c.finishMatch} onNavigate={c.go} initialDialog="reconnect" />,
  },
  'battle-pause': {
    frame: 21,
    title: 'Yêu cầu tạm dừng',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => <BattleScreen fleet={c.fleet} playerName={c.player.name} onFinish={c.finishMatch} onNavigate={c.go} initialDialog="pause" />,
  },
  'battle-invalid': {
    frame: 22,
    title: 'Nước đi không hợp lệ',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => <BattleScreen fleet={c.fleet} playerName={c.player.name} onFinish={c.finishMatch} onNavigate={c.go} initialInvalid />,
  },
  'setup-invalid': {
    frame: 23,
    title: 'Xếp tàu không hợp lệ',
    top: v1('lobby'),
    footer: 'v1',
    render: (c) => (
      <FleetSetupScreen
        initialFleet={{ ...DESIGN_FLEET, cruiser: { id: 'cruiser', col: 3, row: 1, orientation: 'h' } }}
        initialOffender="cruiser"
        onReady={(f) => {
          c.setFleet(f);
          c.go('battle');
        }}
      />
    ),
  },
  home2: { frame: 24, title: 'Sảnh chính', top: v2('home'), footer: 'v2', live: true, render: (c) => <Home2Screen live={c.live} onNavigate={c.go} /> },
  'home2-after-win': {
    frame: 66,
    title: 'Về sảnh sau chiến thắng',
    top: v2('home', { profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v2',
    render: (c) => <Home2Screen onNavigate={c.go} afterWin />,
  },
  'match-found': { frame: 25, title: 'Đã tìm thấy đối thủ', top: v2('find'), footer: 'v2', live: true, render: (c) => <MatchFoundScreen live={c.live} onNavigate={c.go} /> },
  'challenge-sent': { frame: 26, title: 'Thách đấu đã gửi', top: v2('find'), footer: 'v2', live: true, render: (c) => <ChallengeSentScreen live={c.live} onNavigate={c.go} /> },
  'rematch-wait': {
    frame: 40,
    title: 'Tái đấu · Chờ phản hồi',
    top: v2('find', { profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v2',
    live: true,
    render: (c) => <RematchWaitScreen live={c.live} onNavigate={c.go} />,
  },
  settings: { frame: 29, title: 'Cài đặt', top: v2('home', { profile: 'Minh Anh · Tài khoản' }), footer: 'v2', live: true, render: (c) => <SettingsScreen live={c.live} onNavigate={c.go} /> },
  notifications: { frame: 30, title: 'Trung tâm thông báo', top: v2('home', { profile: 'Minh Anh  ·  ELO 1259' }), footer: 'v2', render: (c) => <NotificationsScreen onNavigate={c.go} /> },
  'global-ranking': {
    frame: 52,
    title: 'Bảng xếp hạng toàn cầu',
    top: v2('rank', { bell: false, shortRank: true, profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v2',
    live: true,
    render: (c) => <GlobalRankingScreen live={c.live} onNavigate={c.go} />,
  },
  history2: {
    frame: 53,
    title: 'Lịch sử đấu đầy đủ',
    top: v2('history', { bell: false, shortRank: true, profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v2',
    live: true,
    render: (c) => <History2Screen live={c.live} onNavigate={c.go} />,
  },
  profile2: {
    frame: 54,
    title: 'Hồ sơ người chơi',
    top: v2('profile', { bell: false, shortRank: true, profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v2',
    live: true,
    render: (c) => <Profile2Screen live={c.live} onNavigate={c.go} />,
  },
  'match-detail': {
    frame: 28,
    title: 'Chi tiết trận BS2048',
    top: v2('history', { profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v2',
    render: (c) => <MatchDetailScreen onNavigate={c.go} />,
  },
  'final-sink': {
    frame: 63,
    title: 'Đánh chìm cuối trận',
    top: v2('history', { profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v2',
    render: (c) => <MatchDetailScreen onNavigate={c.go} justFinished />,
  },
  'ai-result': {
    frame: 39,
    title: 'Kết quả trận AI',
    top: v2('ai'),
    footer: 'v1',
    live: true,
    render: (c) => <Result2Screen kind="ai-win" live={c.live} onNavigate={c.go} />,
  },
  'victory-saved': {
    frame: 56,
    title: 'Chiến thắng · Kết quả đã lưu',
    top: v2('find', { profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v1',
    live: true,
    render: (c) => <Result2Screen kind="win" live={c.live} onNavigate={c.go} />,
  },
  defeat2: {
    frame: 64,
    title: 'Thất bại · Kết quả đã lưu',
    top: v2('home', { profile: 'Minh Anh  ·  ELO 1227' }),
    footer: 'v1',
    live: true,
    render: (c) => <Result2Screen kind="loss" live={c.live} onNavigate={c.go} />,
  },
  'surrender-result': {
    frame: 68,
    title: 'Kết quả · Đầu hàng',
    top: v2('home', { profile: 'Minh Anh  ·  ELO 1227' }),
    footer: 'v1',
    live: true,
    render: (c) => <Result2Screen kind="surrender" live={c.live} onNavigate={c.go} />,
  },
  'replay2-start': {
    frame: 57,
    title: 'Xem lại · Đầu trận',
    top: v2('history', { profile: 'Minh Anh  ·  ELO 1259' }),
    footer: 'v2',
    live: true,
    render: (c) => <Replay2Screen live={c.live} onNavigate={c.go} initialTurn={0} />,
  },
  'replay2-playing': { frame: 58, title: 'Xem lại · Đang phát', top: v2('history', { profile: 'Minh Anh  ·  ELO 1259' }), footer: 'v2', render: (c) => <Replay2Screen onNavigate={c.go} initialTurn={18} autoplay /> },
  'replay2-end': { frame: 59, title: 'Xem lại · Cuối trận', top: v2('history', { profile: 'Minh Anh  ·  ELO 1259' }), footer: 'v2', render: (c) => <Replay2Screen onNavigate={c.go} initialTurn={64} /> },
  'replay2-paused': { frame: 65, title: 'Xem lại · Tạm dừng', top: v2('history', { profile: 'Minh Anh  ·  ELO 1259' }), footer: 'v2', render: (c) => <Replay2Screen onNavigate={c.go} initialTurn={18} /> },
  'setup2-empty': {
    frame: 36,
    title: 'Xếp tàu · Bàn trống',
    top: v2('find'),
    footer: 'v1',
    live: true,
    render: (c) => <FleetSetupScreen live={c.live} v2={{ kind: 'online' }} initialFleet={{}} onReady={(f) => (c.setFleet(f), c.go('battle2'))} />,
  },
  'setup2-placing': {
    frame: 37,
    title: 'Xếp tàu · Đang chọn vị trí',
    top: v2('find'),
    footer: 'v1',
    render: (c) => (
      <FleetSetupScreen
        v2={{ kind: 'online', preview: { id: 'carrier', col: 1, row: 1, orientation: 'h' } }}
        initialFleet={{}}
        onReady={(f) => (c.setFleet(f), c.go('battle2'))}
      />
    ),
  },
  'setup2-ready': {
    frame: 38,
    title: 'Đã sẵn sàng · Chờ đối thủ',
    top: v2('find'),
    footer: 'v1',
    render: (c) => <FleetSetupScreen v2={{ kind: 'online', locked: true }} initialFleet={c.fleet} onReady={(f) => (c.setFleet(f), c.go('battle2'))} />,
  },
  'ai-setup': {
    frame: 60,
    title: 'Xếp hạm đội · Đấu với AI',
    top: v2('find'),
    footer: 'v1',
    live: true,
    render: (c) => <FleetSetupScreen live={c.live} v2={{ kind: 'ai' }} initialFleet={DESIGN_FLEET} onReady={(f) => (c.setFleet(f), c.go('ai-battle'))} />,
  },
  battle2: {
    frame: 55,
    title: 'Chiến đấu · Lượt của bạn',
    top: v2('find'),
    footer: 'v1',
    live: true,
    render: (c) => <Battle2Screen live={c.live} fleet={c.fleet} mode="online" boardCaps modeLabel="BS2048" onNavigate={c.go} />,
  },
  'ai-battle': {
    frame: 61,
    title: 'Trận AI · Lượt của bạn',
    top: v2('find'),
    footer: 'v1',
    live: true,
    render: (c) => <Battle2Screen live={c.live} fleet={c.fleet} mode="ai" boardCaps modeLabel="AI0086" onNavigate={c.go} />,
  },
  'battle2-hit': {
    frame: 62,
    title: 'Phản hồi · Bắn trúng',
    top: v2('find'),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="online" initialPhase="result" onNavigate={c.go} />,
  },
  'battle2-enemy-turn': {
    frame: 34,
    title: 'Lượt đối phương',
    top: v2('find'),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="online" initialPhase="enemy" onNavigate={c.go} />,
  },
  'battle2-processing': {
    frame: 35,
    title: 'Đang xử lý phát bắn',
    top: v2('find'),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="online" initialPhase="processing" onNavigate={c.go} />,
  },
  'ai-thinking': {
    frame: 27,
    title: 'Trận AI · Máy đang nghĩ',
    top: v2('ai'),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="ai" initialPhase="ai-thinking" onNavigate={c.go} />,
  },
  'battle2-restored': {
    frame: 32,
    title: 'Đã khôi phục trận đấu',
    top: v2('find'),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="online" turnCard="restored" onNavigate={c.go} />,
  },
  'battle2-turn-timeout': {
    frame: 43,
    title: 'Hết giờ lượt chơi',
    top: v2('find', { bell: false }),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="online" initialPhase="timeout" onNavigate={c.go} />,
  },
  'battle2-disconnected': {
    frame: 31,
    title: 'Mất kết nối',
    top: v2('find'),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="online" turnCard="chat" initialOverlay="disconnected" onNavigate={c.go} />,
  },
  'battle2-reconnect-timeout': {
    frame: 33,
    title: 'Hết thời gian kết nối lại',
    top: v2('find'),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="online" turnCard="chat" initialOverlay="expired" onNavigate={c.go} />,
  },
  'battle2-surrender': {
    frame: 67,
    title: 'Đầu hàng · Xác nhận',
    top: v2('find'),
    footer: 'v1',
    render: (c) => <Battle2Screen fleet={c.fleet} mode="online" turnCard="chat" initialOverlay="surrender" onNavigate={c.go} />,
  },
  gallery: { frame: null, title: 'Danh mục màn hình', top: { kind: 'none' }, footer: 'none', render: (c) => <GalleryScreen onOpen={c.go} /> },
};
