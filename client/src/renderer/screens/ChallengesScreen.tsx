import { useState } from 'react';
import { icons } from '../assets';
import { Button } from '../components/Button';
import { fmt } from '../data/players';
import { answerInvite, cancelChallenge, useSession, type LiveInvite } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './ChallengesScreen.css';

const INVITES = [
  { name: 'Kraken', elo: 1315, time: '14:31', badge: '#def6f3', icon: icons.fleetCrown },
  { name: 'Mèo Biển', elo: 2760, time: '14:32', badge: '#eae7ff', icon: icons.fleetStar },
  { name: 'Hải Đăng', elo: 2980, time: '14:33', badge: '#fff1ce', icon: icons.fleetAnchor },
];

const BADGES = [
  { badge: '#def6f3', icon: icons.fleetCrown },
  { badge: '#eae7ff', icon: icons.fleetStar },
  { badge: '#fff1ce', icon: icons.fleetAnchor },
];

const hhmm = (ms: number) => new Date(ms).toTimeString().slice(0, 5);

/** "11 · Trung tâm thách đấu" - đã đăng nhập thì hiện lời mời thật (thách đấu + tái đấu) */
export function ChallengesScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const [mockInvites, setMockInvites] = useState(INVITES);
  const [mockOutgoing, setMockOutgoing] = useState(true);
  const liveInvites = useSession((s) => s.invites);
  const liveOutgoing = useSession((s) => s.outgoing);

  type Row = (typeof INVITES)[number] & { raw?: LiveInvite };
  // Khung chỉ đủ chỗ cho 3 lời mời
  const invites: Row[] = live
    ? liveInvites.slice(0, 3).map((inv, i) => ({
        name: inv.kind === 'rematch' ? `${inv.from_username} · Tái đấu` : inv.from_username,
        elo: inv.from_elo,
        time: hhmm(inv.at),
        ...BADGES[i % BADGES.length],
        raw: inv,
      }))
    : mockInvites;
  const outgoing = live ? !!liveOutgoing : mockOutgoing;
  const outName = live ? (liveOutgoing?.to.username ?? '—') : 'Cánh Buồm';
  const outElo = live ? (liveOutgoing ? `${fmt(liveOutgoing.to.elo)} ELO` : '') : '1.260 ELO';

  const decline = (inv: Row) => (inv.raw ? answerInvite(inv.raw, false) : setMockInvites((l) => l.filter((x) => x !== inv)));
  const accept = (inv: Row) => (inv.raw ? answerInvite(inv.raw, true) : onNavigate('match-found'));

  return (
    <div className="canvas">
      <header className="page-header" style={at(48, 0)}>
        <p className="eyebrow">{'SẢNH CHƠI  /  LỜI THÁCH ĐẤU'}</p>
        <h1 className="display page-header__title">Có người muốn so tài cùng bạn!</h1>
        <p className="page-header__subtitle">Lời mời được hiển thị theo thứ tự đến. Chọn một đối thủ để ra khơi.</p>
      </header>

      <div className="challenges-tab" style={at(48, 143, 960, 54)}>
        <span className="abs challenges-tab__count" style={at(18, 15)}>
          Lời mời đến ({live ? liveInvites.length : invites.length})
        </span>
        <span className="abs challenges-tab__sort" style={at(786, 16)}>
          Cũ nhất trước
        </span>
      </div>

      {invites.map((inv, i) => (
        <article key={`${inv.name}-${inv.time}-${i}`} className={`panel challenge${i === 0 ? '' : ' panel--soft'}`} style={at(48, 221 + i * 154, 960, 130)}>
          <span className="challenge__badge" style={{ background: inv.badge }}>
            <img src={inv.icon} width={24} height={24} alt="" />
          </span>
          <h2 className="abs display challenge__name" style={at(85, 23)}>
            {inv.name}
          </h2>
          <span className="abs challenge__meta" style={at(85, 68)}>
            {fmt(inv.elo)} ELO · Gửi lúc {inv.time}
          </span>
          <Button variant="secondary" width={136} height={44} radius={12} fontSize={14} style={at(600, 41)} onClick={() => decline(inv)}>
            Từ chối
          </Button>
          <Button variant="primary" width={182} height={44} radius={12} fontSize={14} style={at(752, 41)} onClick={() => accept(inv)}>
            Chấp nhận
          </Button>
        </article>
      ))}
      {invites.length === 0 && (
        <p className="abs challenges-empty" style={at(48, 240)}>
          Hộp thư thách đấu đang trống. Quay lại sảnh để tìm đối thủ nhé!
        </p>
      )}

      <aside className="challenges-note" style={at(48, 709, 960, 92)}>
        <h2 className="abs display" style={at(20, 13, undefined, undefined, { fontSize: 22 })}>
          Chọn đúng kèo, chiến hết mình!
        </h2>
        <p className="abs challenges-note__text" style={at(20, 55)}>
          Chấp nhận một lời mời sẽ tạo phòng mới và tự hủy các lời mời còn lại liên quan đến hai người.
        </p>
      </aside>

      <aside className="panel challenges-sent" style={at(1040, 143, 352, 324)}>
        <h2 className="abs display" style={at(22, 18, undefined, undefined, { fontSize: 26 })}>
          {outgoing ? 'Đang chờ hồi âm' : live ? 'Chưa gửi lời mời' : 'Đã hủy lời mời'}
        </h2>
        <span className="challenge__badge challenges-sent__badge">
          <img src={icons.fleetAnchor} width={24} height={24} alt="" />
        </span>
        <span className="abs display" style={at(85, 88, undefined, undefined, { fontSize: 20 })}>
          {outName}
        </span>
        <span className="abs challenges-sent__text" style={at(85, 123, undefined, undefined, { fontSize: 13 })}>
          {outElo}
        </span>
        <p className="abs challenges-sent__text" style={at(22, 172)}>
          {outgoing ? 'Lời thách đấu đã được gửi.' : live ? 'Chưa có lời mời nào đang gửi.' : 'Lời thách đấu đã được thu hồi.'}
          <br />
          {outgoing ? 'Đối thủ chưa phản hồi.' : 'Bạn có thể mời người khác.'}
        </p>
        {outgoing ? (
          <Button variant="secondary" width={304} height={44} radius={12} fontSize={14} style={at(22, 248)} onClick={() => (live ? cancelChallenge('challenges') : setMockOutgoing(false))}>
            Hủy lời mời
          </Button>
        ) : (
          <Button variant="secondary" width={304} height={44} radius={12} fontSize={14} style={at(22, 248)} onClick={() => onNavigate('players')}>
            Tìm người chơi khác
          </Button>
        )}
      </aside>

      <aside className="panel panel--soft" style={at(1040, 491, 352, 310)}>
        <h2 className="abs display" style={at(22, 18, undefined, undefined, { fontSize: 24 })}>
          Đừng để lỡ trận hay
        </h2>
        <ol className="challenges-rules" style={at(22, 82)}>
          <li>{'01   Mỗi lời mời có thể nhận hoặc từ chối.'}</li>
          <li>{'02   Bạn có thể hủy lời mời đã gửi.'}</li>
          <li>{'03   Lời mời tự hủy nếu một người\n        rời sảnh hoặc bắt đầu trận khác.'}</li>
        </ol>
      </aside>
    </div>
  );
}
