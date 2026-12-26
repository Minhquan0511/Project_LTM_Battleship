import { icons } from '../assets';
import type { Screen } from '../screenIds';
import './TopBar.css';

type NavTarget = 'home' | 'lobby' | 'leaderboard';

const NAV_ITEMS: Array<{
  id: NavTarget;
  label: string;
  width: number;
  icon: string;
  iconActive: string;
}> = [
  { id: 'home', label: 'Trang chủ', width: 132, icon: icons.navHome, iconActive: icons.navHomeActive },
  { id: 'lobby', label: 'Sảnh chơi', width: 136, icon: icons.navLobby, iconActive: icons.navLobbyActive },
  { id: 'leaderboard', label: 'Bảng xếp hạng', width: 180, icon: icons.navRank, iconActive: icons.navRankActive },
];

interface AppTopBarProps {
  variant?: 'app';
  active: NavTarget | null;
  coins: number;
  playerName: string;
  playerRank: string;
  onNavigate: (screen: Screen) => void;
}

interface AuthTopBarProps {
  variant: 'auth';
  actionLabel: string;
  onAction: () => void;
}

export type { NavTarget };

export function TopBar(props: AppTopBarProps | AuthTopBarProps) {
  return (
    <header className="topbar full-bleed-bar">
      <div className="topbar__brand">
        <span className="topbar__badge">
          <img src={icons.anchor} width={30} height={30} alt="" />
        </span>
        <span className="topbar__wordmark">
          <span className="topbar__title display">BATTLESHIP</span>
          <span className="topbar__tagline">ONLINE · ĐẠI CHIẾN TÍ HON</span>
        </span>
      </div>

      {props.variant === 'auth' ? (
        <div className="topbar__auth">
          <span className="topbar__help">Cần trợ giúp?</span>
          <button type="button" className="topbar__auth-btn" onClick={props.onAction}>
            {props.actionLabel}
          </button>
        </div>
      ) : (
        <>
          <nav className="topbar__nav" aria-label="Điều hướng chính">
            {NAV_ITEMS.map((item) => {
              const isActive = item.id === props.active;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`topbar__nav-item${isActive ? ' is-active' : ''}`}
                  style={{ width: item.width }}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => props.onNavigate(item.id)}
                >
                  <img src={isActive ? item.iconActive : item.icon} width={21} height={21} alt="" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="topbar__right">
            <span className="topbar__coins" aria-label={`${props.coins.toLocaleString('vi-VN')} xu`}>
              <span className="topbar__coins-star">★</span>
              {props.coins.toLocaleString('vi-VN')}
            </span>
            <button type="button" className="topbar__profile" onClick={() => props.onNavigate('profile')} title="Hồ sơ cá nhân">
              <span className="topbar__avatar">
                <img src={icons.captain} width={22} height={22} alt="" />
              </span>
              <span className="topbar__who">
                <span className="topbar__name">{props.playerName}</span>
                <span className="topbar__rank">{props.playerRank}</span>
              </span>
              <img className="topbar__chevron" src={icons.chevronDown} width={18} height={18} alt="" />
            </button>
          </div>
        </>
      )}
    </header>
  );
}
