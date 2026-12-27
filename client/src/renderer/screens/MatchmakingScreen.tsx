import { useEffect, useState } from 'react';
import { icons } from '../assets';
import { Button } from '../components/Button';
import { formatClock } from '../game/battle';
import { fmt } from '../data/players';
import { cancelFind, findMatch, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './MatchmakingScreen.css';

const MY_ELO = 1240;
/** Ghép được đối thủ sau 24 giây chờ (giả lập máy chủ) */
const MATCH_AT = 24;

/** Màn Đang tìm trận; live = chờ server ghép thật */
export function MatchmakingScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const [waited, setWaited] = useState(live ? 0 : 18);
  const user = useSession((s) => s.user);
  const online = useSession((s) => s.lobby.length);

  // Mở màn thì vào hàng chờ, rời màn (hủy, sang mục khác) thì ra khỏi hàng chờ
  useEffect(() => {
    if (!live) return;
    findMatch();
    return cancelFind;
  }, [live]);

  useEffect(() => {
    const t = window.setInterval(() => setWaited((w) => w + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!live && waited >= MATCH_AT) onNavigate('match-found');
  }, [live, waited, onNavigate]);

  // Khoảng điểm mở rộng thêm 50 mỗi 20 giây chờ
  const spread = 150 + Math.floor(waited / 20) * 50;

  return (
    <div className="canvas">
      <header className="page-header" style={at(48, 0)}>
        <p className="eyebrow">{'SẢNH CHƠI  /  GHÉP NGẪU NHIÊN'}</p>
        <h1 className="display page-header__title">Tín hiệu đã phát, chờ đối thủ thôi!</h1>
        <p className="page-header__subtitle">Bạn có thể hủy tìm trận trước khi hệ thống ghép thành công.</p>
      </header>

      <section className="panel queue" style={at(264, 149, 912, 642)} aria-live="polite">
        <span className="queue__radar" style={at(364, 23, 180, 180)}>
          <img src={icons.radar} width={126} height={126} alt="" />
        </span>
        <h2 className="queue__center display queue__title" style={at(0, 217, 908)}>
          {live ? 'Đang chờ người cùng tìm trận…' : 'Đang tìm một kèo ngang tài…'}
        </h2>
        <p className="queue__center queue__clock" style={at(0, 271, 908)}>
          {`Đang chờ  ${formatClock(waited)}`}
        </p>
        <div className="queue__box queue__box--mine" style={at(116, 328, 300, 74)}>
          <span className="queue__box-label">ELO CỦA BẠN</span>
          <span className="display queue__box-value">{fmt(live && user ? user.elo : MY_ELO)}</span>
        </div>
        <img src={icons.eloCompare} width={28} height={28} alt="" style={at(438, 350)} />
        <div className="queue__box queue__box--range" style={at(492, 328, 300, 74)}>
          <span className="queue__box-label">{live ? 'ĐANG ONLINE' : 'ĐANG TÌM TRONG KHOẢNG'}</span>
          <span className="queue__box-range">
            {live ? `${online} người chơi` : `${fmt(MY_ELO - spread)} – ${fmt(MY_ELO + spread)} ELO`}
          </span>
        </div>
        <p className="queue__center queue__hint" style={at(0, 428, 908)}>
          {live ? 'Có người khác cùng tìm trận là máy chủ ghép ngay, không cần gửi lời mời.' : 'Khoảng điểm sẽ mở rộng dần nếu chưa có đối thủ phù hợp.'}
        </p>
        <Button variant="secondary" width={300} height={50} radius={14} style={at(304, 484)} onClick={() => onNavigate(live ? 'home2' : 'lobby')}>
          Hủy tìm trận
        </Button>
        <p className="queue__center queue__steps" style={at(0, 577, 908)}>
          {'●  Đã vào hàng đợi     →     Tìm đối thủ     →     Xếp hạm đội'}
        </p>
      </section>
    </div>
  );
}
