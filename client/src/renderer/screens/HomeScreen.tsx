import { icons } from '../assets';
import type { Screen } from '../screenIds';
import { Button } from '../components/Button';
import { HeroShip } from '../components/HeroShip';
import './HomeScreen.css';

const MODES: Array<{
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  cta: string;
  icon: string;
  tone: string;
  target: Screen;
}> = [
  {
    id: 'quick',
    eyebrow: 'PHỔ BIẾN',
    title: 'Đấu nhanh',
    description: 'Gặp đối thủ ngang tài, vào trận tức thì.',
    cta: 'Tìm đối thủ  →',
    icon: icons.modeQuick,
    tone: '#def6f3',
    target: 'matchmaking',
  },
  {
    id: 'friends',
    eyebrow: 'VUI GẤP ĐÔI',
    title: 'Chơi cùng bạn',
    description: 'Tạo phòng riêng, gửi mã và so tài thôi!',
    cta: 'Tạo phòng  →',
    icon: icons.modeFriends,
    tone: '#fff1ce',
    target: 'room',
  },
  {
    id: 'ai',
    eyebrow: 'CHO NGƯỜI MỚI',
    title: 'Tập cùng máy',
    description: 'Làm nóng chiến thuật, tự tin ra biển lớn.',
    cta: 'Bắt đầu tập luyện  →',
    icon: icons.modeAi,
    tone: '#eae7ff',
    target: 'ai-difficulty',
  },
];

const STEPS = ['1  Xếp 5 chiến hạm', '2  Chọn tọa độ để bắn', '3  Đánh chìm & chiến thắng!'];

export function HomeScreen({ onNavigate }: { onNavigate: (s: Screen) => void }) {
  return (
    <div className="home">
      <HeroShip variant="home" width={620} height={410} className="home__art" />

      <section className="home__hero">
        <span className="chip home__chip">{'★  Miễn phí · Chơi ngay trên trình duyệt'}</span>
        <h1 className="display home__title">
          Biển xanh gọi tên,
          <br />
          ra khơi chiến thôi!
        </h1>
        <p className="home__lead">
          Xếp hạm đội, đoán tọa độ và đánh chìm tàu đối thủ.
          <br />
          Một chút chiến thuật, thật nhiều niềm vui!
        </p>
        <div className="home__actions">
          <Button variant="primary" pop width={212} height={52} radius={14} fontSize={16} onClick={() => onNavigate('lobby')}>
            {'Chơi ngay  →'}
          </Button>
          <Button variant="secondary" pop width={174} height={52} radius={14} fontSize={16} onClick={() => onNavigate('players')}>
            Mời bạn bè
          </Button>
        </div>
        <p className="home__stats">
          <span className="home__online">{'●  1.284 người đang chơi'}</span>
          <span className="muted">{'Không cần tải về  ·  Mỗi trận 5–10 phút'}</span>
        </p>
      </section>

      <div className="home__section-head">
        <h2 className="display home__section-title">Chọn cách ra khơi</h2>
        <p className="home__section-note">Chơi một mình hay lập kèo cùng hội bạn?</p>
      </div>

      <div className="home__modes">
        {MODES.map((mode) => (
          <article key={mode.id} className="mode-card" style={{ background: mode.tone }}>
            <header className="mode-card__head">
              <span className="mode-card__badge">
                <img src={mode.icon} width={28} height={28} alt="" />
              </span>
              <span className="mode-card__titles">
                <span className="mode-card__eyebrow">{mode.eyebrow}</span>
                <span className="display mode-card__title">{mode.title}</span>
              </span>
            </header>
            <p className="mode-card__desc">{mode.description}</p>
            <button type="button" className="mode-card__cta" onClick={() => onNavigate(mode.target)}>
              <span>{mode.cta}</span>
              <img src={icons.arrowRight} width={22} height={22} alt="" />
            </button>
          </article>
        ))}
      </div>

      <div className="home__steps">
        <span className="home__steps-title">Dễ chơi, khó đoán!</span>
        {STEPS.map((step, i) => (
          <span key={step} className={i === STEPS.length - 1 ? 'home__step is-final' : 'home__step'}>
            {step}
          </span>
        ))}
      </div>
    </div>
  );
}
