import { useState, type FormEvent } from 'react';
import { icons } from '../assets';
import { AccountTabs } from '../components/AccountTabs';
import { Button } from '../components/Button';
import { STATS } from '../data/history';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './ProfileScreen.css';

const TILES = [
  { value: String(STATS.total), label: 'Tổng số trận', tone: '#e4f1fe' },
  { value: String(STATS.wins), label: 'Trận thắng', tone: '#def6f3' },
  { value: String(STATS.losses), label: 'Trận thua', tone: '#ffe8de' },
  { value: STATS.winRate, label: 'Tỉ lệ thắng', tone: '#fff1ce' },
];

/** "14 · Hồ sơ cá nhân" */
export function ProfileScreen({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  const [displayName, setDisplayName] = useState('Minh Anh');
  const [saved, setSaved] = useState('Minh Anh');
  const dirty = displayName.trim() !== saved;
  const valid = displayName.trim().length >= 2 && displayName.trim().length <= 20;

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (valid) setSaved(displayName.trim());
  };

  return (
    <div className="canvas">
      <header className="page-header" style={at(48, 0)}>
        <p className="eyebrow">{'TÀI KHOẢN  /  HỒ SƠ'}</p>
        <h1 className="display page-header__title">Nhật ký của một thuyền trưởng</h1>
        <p className="page-header__subtitle">Theo dõi hành trình và cập nhật tên hiển thị của bạn.</p>
      </header>
      <AccountTabs active="profile" onNavigate={onNavigate} />

      <section className="panel profile-card" style={at(48, 216, 416, 584)}>
        <span className="profile-card__badge" style={at(158, 26, 96, 96)}>
          <img src={icons.crownSilverLg} width={52} height={52} alt="" />
        </span>
        <h2 className="profile-card__center display profile-card__name" style={at(0, 143, 412)}>
          {saved}
        </h2>
        <span className="profile-card__center profile-card__handle" style={at(0, 193, 412)}>
          {'@minhanh  ·  Online'}
        </span>
        <div className="profile-card__elo" style={at(22, 244, 368, 100)}>
          <span className="display profile-card__elo-value">1.259</span>
          <span className="profile-card__elo-label">{'ELO HIỆN TẠI  ·  HẠNG #42'}</span>
        </div>
        <span className="abs profile-card__tier" style={at(22, 373)}>
          Bạc II
        </span>
        <span className="abs profile-card__next" style={at(352, 373)}>
          Bạc I
        </span>
        <div className="profile-card__bar" style={at(22, 408, 368, 13)} role="progressbar" aria-valuemin={1100} aria-valuemax={1400} aria-valuenow={1259}>
          <span style={{ width: 238 }} />
        </div>
        <span className="profile-card__center profile-card__remain" style={at(0, 443, 412)}>
          Còn 141 ELO để lên Bạc I
        </span>
        <span className="profile-card__center profile-card__since" style={at(0, 512, 412)}>
          Tham gia từ 17/10/2026
        </span>
      </section>

      <form className="panel" style={at(488, 216, 904, 281)} onSubmit={save}>
        <h2 className="abs display" style={at(22, 18, undefined, undefined, { fontSize: 26 })}>
          Thông tin tài khoản
        </h2>
        <label className="abs profile-form__label" style={at(22, 80)} htmlFor="profile-username">
          Tên đăng nhập
        </label>
        <input id="profile-username" className="profile-form__input is-locked" style={at(22, 104, 400, 47)} value="minhanh" readOnly aria-readonly />
        <label className="abs profile-form__label" style={at(446, 80)} htmlFor="profile-display">
          Tên hiển thị
        </label>
        <input
          id="profile-display"
          className={`profile-form__input${valid ? '' : ' is-error'}`}
          style={at(446, 104, 432, 47)}
          value={displayName}
          maxLength={20}
          onChange={(e) => setDisplayName(e.target.value)}
        />
        <p className={`abs profile-form__hint${valid ? '' : ' is-error'}`} style={at(22, 174)}>
          {valid ? (dirty ? 'Tên hiển thị mới chưa được lưu.' : 'Tên đăng nhập không thể thay đổi.') : 'Tên hiển thị cần 2–20 ký tự.'}
        </p>
        <Button type="submit" variant="primary" width={215} height={46} radius={13} fontSize={14} style={at(663, 185)} disabled={!dirty || !valid}>
          Lưu thay đổi
        </Button>
      </form>

      {TILES.map((t, i) => (
        <div key={t.label} className="profile-tile" style={at(488 + i * 232, 521, 208, 128, { background: t.tone })}>
          <span className="display profile-tile__value">{t.value}</span>
          <span className="profile-tile__label">{t.label}</span>
        </div>
      ))}

      <section className="panel" style={at(488, 673, 904, 127, { borderColor: 'var(--color-line)', borderRadius: 20 })}>
        <h2 className="abs display" style={at(22, 14, undefined, undefined, { fontSize: 23 })}>
          Kết thúc chuyến đi hôm nay?
        </h2>
        <p className="abs profile-form__hint" style={at(22, 65, undefined, undefined, { fontSize: 14 })}>
          Đăng xuất sẽ hủy hàng đợi và các lời mời chưa xử lý.
        </p>
        <Button variant="secondary" width={190} height={46} radius={13} fontSize={14} style={at(688, 37, undefined, undefined, { background: '#ffe8de' })} onClick={() => onNavigate('login')}>
          Đăng xuất
        </Button>
      </section>
    </div>
  );
}
