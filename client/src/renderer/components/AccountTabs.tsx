import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './AccountTabs.css';

/** Thanh tab "Hồ sơ cá nhân / Lịch sử trận đấu" (khung 14, 15) */
export function AccountTabs({ active, onNavigate }: { active: 'profile' | 'history'; onNavigate: (s: Screen) => void }) {
  return (
    <nav className="account-tabs" style={at(48, 140, 1344, 52)} aria-label="Tài khoản">
      <button type="button" className={`account-tabs__tab${active === 'profile' ? ' is-active' : ''}`} style={at(6, 5, 190, 38)} onClick={() => onNavigate('profile')}>
        Hồ sơ cá nhân
      </button>
      <button type="button" className={`account-tabs__tab${active === 'history' ? ' is-active' : ''}`} style={at(206, 5, 190, 38)} onClick={() => onNavigate('history')}>
        Lịch sử trận đấu
      </button>
      <span className="abs account-tabs__who" style={at(1098, 15)}>
        {'Minh Anh  ·  @minhanh'}
      </span>
    </nav>
  );
}
