import { useCallback, useEffect, useRef, useState } from 'react';
import { ActiveMatchBar } from './components/ActiveMatchBar';
import { Footer } from './components/Footer';
import { FooterV2 } from './components/FooterV2';
import { NetToast } from './components/NetToast';
import { TopBar } from './components/TopBar';
import { TopBarV2, type NavV2 } from './components/TopBarV2';
import type { Fleet } from './game/fleet';
import { DESIGN_FLEET } from './game/fleet';
import { connectSession, setNavigator, useSession } from './net/session';
import { usePrefs } from './prefs';
import { ROUTES, type AppCtx, type TopChrome } from './routes';
import { isScreen, type Screen } from './screenIds';
import type { MatchResult } from './screens/BattleScreen';
import { setMusic } from './sound';

export type { Screen } from './screenIds';

/** Người chơi mẫu trong thiết kế (dùng khi chưa đăng nhập / xem thiết kế) */
const DESIGN_PLAYER = { name: 'Minh Anh', rank: 'Thuyền trưởng Bạc II', elo: 1240 };

/**
 * Co giãn khung thiết kế 1440 × 1000 cho vừa khít cửa sổ (phóng to hoặc thu nhỏ),
 * giữ đúng tỉ lệ Figma và không phải cuộn. Trang danh mục (free) chỉ khớp theo chiều ngang.
 */
function useFitToWindow(free: boolean, designWidth = 1440, designHeight = 1000) {
  useEffect(() => {
    const apply = () => {
      const byWidth = window.innerWidth / designWidth;
      const zoom = free ? Math.min(1, byWidth) : Math.min(byWidth, window.innerHeight / designHeight);
      document.documentElement.style.setProperty('--frame-zoom', String(zoom));
    };
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [free, designWidth, designHeight]);
}

/** Đọc màn từ URL: "#battle" hoặc theo số khung Figma, vd "#f05" */
function screenFromHash(): Screen {
  const raw = decodeURIComponent(window.location.hash.slice(1));
  if (isScreen(raw) && ROUTES[raw]) return raw;
  const frame = /^f(\d+)$/i.exec(raw);
  if (frame) {
    const n = Number(frame[1]);
    const hit = (Object.keys(ROUTES) as Screen[]).find((id) => ROUTES[id]?.frame === n);
    if (hit) return hit;
  }
  return 'login';
}

/** Mở bằng #gallery hoặc #fNN = đang duyệt thiết kế: không ép đăng nhập */
const openedForDesign = () => /^#(gallery|f\d+)$/i.test(window.location.hash);

/** Màn mở ra khi bấm từng mục trên thanh điều hướng */
const NAV_V2_TARGET: Record<NavV2 | 'notifications' | 'account', Screen> = {
  home: 'home2',
  find: 'players',
  ai: 'ai-difficulty',
  rank: 'global-ranking',
  history: 'history2',
  profile: 'profile2',
  notifications: 'notifications',
  account: 'settings',
};

/** Các màn có nhạc nền */
const MUSIC_SCREENS: Screen[] = ['battle', 'battle2', 'ai-battle'];

/** Màn thiết kế cũ (phòng, mùa giải, xu...) server không có dữ liệu -> mở màn dữ liệu thật tương ứng */
const REAL_SCREEN: Partial<Record<Screen, Screen>> = {
  home: 'home2',
  'home2-after-win': 'home2',
  lobby: 'players',
  room: 'players',
  matchmaking: 'players',
  leaderboard: 'global-ranking',
  profile: 'profile2',
  history: 'history2',
  replay: 'history2',
  'match-detail': 'history2',
  notifications: 'challenges',
};

export function App() {
  const [wanted, setScreen] = useState<Screen>(screenFromHash);
  const [fleet, setFleet] = useState<Fleet>(DESIGN_FLEET);
  const [result, setResult] = useState<MatchResult | null>(null);
  const designMode = useRef(openedForDesign());

  const user = useSession((s) => s.user);
  const hasServer = useSession((s) => s.hasServer);
  const invites = useSession((s) => s.invites.length);
  const net = useSession((s) => s.net);
  const onlineCount = useSession((s) => s.lobby.length);

  const realMode = hasServer && (!!user || !designMode.current);
  const screen = (realMode && REAL_SCREEN[wanted]) || wanted;

  useEffect(() => {
    const onHash = () => {
      if (openedForDesign()) designMode.current = true;
      setScreen(screenFromHash());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((s: Screen) => {
    if (`#${s}` !== window.location.hash) window.location.hash = s;
    setScreen(s);
  }, []);

  // Nối store với Electron (hoặc WebSocket khi dev trên trình duyệt)
  useEffect(() => connectSession(), []);
  useEffect(() => setNavigator(go), [go]);
  useEffect(() => useSession.setState({ screen }), [screen]);

  const musicOn = usePrefs((p) => p.music) && MUSIC_SCREENS.includes(screen);
  useEffect(() => void setMusic(musicOn), [musicOn]);

  useEffect(() => {
    if (user) designMode.current = false;
  }, [user]);

  const route = ROUTES[screen] ?? ROUTES.login!;
  useFitToWindow(route.top.kind === 'none');

  // Có server mà chưa đăng nhập: mọi màn trong game quay về đăng nhập,
  // để header và các màn luôn hiện đúng tài khoản đang chơi (không hiện người chơi mẫu)
  const needLogin = hasServer && !user && !designMode.current && route.top.kind !== 'auth' && screen !== 'gallery';
  useEffect(() => {
    if (needLogin) go('login');
  }, [needLogin, go]);

  const ctx: AppCtx = {
    go,
    player: user ? { name: user.username, rank: `ELO ${user.elo}`, elo: user.elo } : DESIGN_PLAYER,
    fleet,
    setFleet,
    result,
    finishMatch: (r) => {
      setResult(r);
      go(r.winner === 'player' ? 'victory' : 'defeat');
    },
    live: !!route.live && !!user,
    server: realMode,
  };

  useEffect(() => {
    document.title = `${route.title} · Battleship Online`;
  }, [route.title]);

  const footerStatus = !hasServer
    ? undefined
    : net.state === 'connected'
      ? 'Kết nối máy chủ ổn định'
      : net.state === 'connecting'
        ? 'Đang kết nối máy chủ…'
        : 'Mất kết nối máy chủ';

  return (
    <div className="viewport">
      <div className={`frame${route.top.kind === 'none' ? ' frame--free' : ''}`}>
        {renderTop(unifiedTop(route.top, screen), ctx, user ? invites : null)}
        {user && <ActiveMatchBar screen={screen} onNavigate={go} />}
        <main id="screen-content" className={route.top.kind === 'none' ? 'content-free' : 'content'} key={screen}>
          {route.render(ctx)}
        </main>
        {route.footer === 'v1' && <Footer onlineCount={user ? onlineCount : realMode ? null : undefined} />}
        {route.footer === 'v2' && <FooterV2 status={footerStatus} ping={net.ping} off={hasServer && net.state !== 'connected'} />}
      </div>
      <NetToast />
    </div>
  );
}

/**
 * Một kiểu header cho cả app: các màn thiết kế cũ (header v1, có xu và "Sảnh chơi")
 * cũng dùng header v2, chỉ đổi mục đang chọn cho đúng màn.
 */
function unifiedTop(top: TopChrome, screen: Screen): TopChrome {
  // Header v2: bỏ các biến thể theo từng khung (ẩn chuông, nhãn "BXH", tên mẫu riêng)
  // để mọi màn trông giống hệt nhau
  if (top.kind === 'v2') return { kind: 'v2', active: top.active };
  if (top.kind !== 'v1') return top;
  let active: NavV2 | null = null;
  if (top.active === 'home') active = 'home';
  else if (top.active === 'lobby') active = screen === 'ai-difficulty' ? 'ai' : 'find';
  else if (top.active === 'leaderboard') active = 'rank';
  else if (screen === 'profile') active = 'profile';
  else if (screen === 'history' || screen === 'replay') active = 'history';
  return { kind: 'v2', active };
}

/** liveInvites: số lời mời thật khi đã đăng nhập, null = dùng số trong thiết kế */
function renderTop(top: TopChrome, ctx: AppCtx, liveInvites: number | null) {
  const loggedIn = liveInvites !== null;
  switch (top.kind) {
    case 'none':
      return null;
    case 'auth':
      return <TopBar variant="auth" actionLabel={top.action} onAction={() => ctx.go(top.target)} />;
    case 'v1':
      return null; // không xảy ra: unifiedTop đã đổi sang v2
    case 'v2':
      return (
        <TopBarV2
          active={top.active}
          shortRankLabel={top.shortRank}
          notifications={top.bell === false ? null : loggedIn ? liveInvites : 3}
          profileLine={loggedIn ? `${ctx.player.name}  ·  ELO ${ctx.player.elo}` : (top.profile ?? `${ctx.player.name}  ·  ELO ${ctx.player.elo}`)}
          menuLine={top.menu}
          // Đã đăng nhập: chuông mở danh sách lời mời thật
          onNavigate={(to) => ctx.go(loggedIn && to === 'notifications' ? 'challenges' : NAV_V2_TARGET[to])}
        />
      );
  }
}
