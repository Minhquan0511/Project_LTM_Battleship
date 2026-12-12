import { icons } from '../assets';
import './TopBarV2.css';

/** Mục điều hướng của thanh điều hướng phiên bản 2 (khung 24 trở đi). */
export type NavV2 = 'home' | 'find' | 'ai' | 'rank' | 'history' | 'profile';

const ITEMS: Array<{ id: NavV2; label: string; width: number }> = [
  { id: 'home', label: 'Trang chủ', width: 100 },
  { id: 'find', label: 'Tìm trận', width: 100 },
  { id: 'ai', label: 'Đấu với AI', width: 112 },
  { id: 'rank', label: 'Bảng xếp hạng', width: 155 },
  { id: 'history', label: 'Lịch sử đấu', width: 126 },
  { id: 'profile', label: 'Hồ sơ', width: 85 },
];

export interface TopBarV2Props {
  active: NavV2 | null;
  /** Khung 52–54 rút gọn nhãn thành "BXH" */
  shortRankLabel?: boolean;
  /** Số thông báo; null = ẩn nút chuông (khung 43, 52–54) */
  notifications: number | null;
  profileLine: string;
  menuLine?: string;
  onNavigate: (to: NavV2 | 'notifications' | 'account') => void;
}

export function TopBarV2({ active, shortRankLabel, notifications, profileLine, menuLine = 'Menu tài khoản', onNavigate }: TopBarV2Props) {
  return (
    <header className="topbar2">
      <span className="topbar2__badge">
        <img src={icons.anchorV2} width={26.4} height={26.4} alt="" />
      </span>
      <span className="topbar2__title display">BATTLESHIP</span>

      <nav className="topbar2__nav" aria-label="Điều hướng chính">
        {ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`topbar2__item${item.id === active ? ' is-active' : ''}`}
            style={{ width: item.width }}
            aria-current={item.id === active ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            {item.id === 'rank' && shortRankLabel ? 'BXH' : item.label}
          </button>
        ))}
      </nav>

      {notifications !== null && (
        <button type="button" className="topbar2__bell" aria-label={`${notifications} thông báo mới`} onClick={() => onNavigate('notifications')}>
          <img src={icons.bell} width={24} height={24} alt="" />
          <span>{notifications}</span>
        </button>
      )}

      <button type="button" className="topbar2__account" onClick={() => onNavigate('account')}>
        <span className="topbar2__avatar">
          <img src={icons.captain} width={22} height={22} alt="" />
        </span>
        <span className="topbar2__line1">{profileLine}</span>
        <span className="topbar2__line2">
          {`${menuLine}  `}
          <span className="caret">▾</span>
        </span>
      </button>
    </header>
  );
}
