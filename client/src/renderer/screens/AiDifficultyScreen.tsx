import { useState } from 'react';
import { icons } from '../assets';
import { Button } from '../components/Button';
import { createAiMatch } from '../net/session';
import type { Screen } from '../screenIds';
import { at } from '../styles/at';
import './AiDifficultyScreen.css';

export type AiLevel = 'easy' | 'medium' | 'hard';

const LEVELS: Array<{ id: AiLevel; tag: string; tone: string; stars: string; name: string; level: string; desc: [string, string] }> = [
  { id: 'easy', tag: 'TẬP LÀM QUEN', tone: '#def6f3', stars: '★', name: 'Tân binh', level: 'ĐỘ KHÓ: DỄ', desc: ['Bắn ngẫu nhiên vào các ô chưa thử.', 'Lý tưởng để làm quen luật chơi.'] },
  { id: 'medium', tag: 'NHANH TRÍ', tone: '#fff1ce', stars: '★★', name: 'Hoa tiêu', level: 'ĐỘ KHÓ: TRUNG BÌNH', desc: ['Sau khi bắn trúng, máy sẽ tìm kiếm', 'các ô lân cận để truy tìm tàu.'] },
  { id: 'hard', tag: 'THỬ THÁCH THẬT SỰ', tone: '#eae7ff', stars: '★★★', name: 'Đô đốc', level: 'ĐỘ KHÓ: KHÓ', desc: ['Phân tích vị trí tàu có thể xuất hiện', 'và ưu tiên ô có xác suất cao.'] },
];

/** "13 · Chọn độ khó AI" – mặc định chọn Hoa tiêu như thiết kế */
export function AiDifficultyScreen({ onNavigate, live = false }: { onNavigate: (s: Screen) => void; live?: boolean }) {
  const [level, setLevel] = useState<AiLevel>('medium');
  const [busy, setBusy] = useState(false);
  /** Dữ liệu thật: gửi AI_MATCH_CREATE, server trả MATCH_START thì session tự chuyển sang xếp tàu */
  const start = async () => {
    if (!live) {
      onNavigate('ai-setup');
      return;
    }
    setBusy(true);
    await createAiMatch(level === 'easy' ? 'EASY' : level === 'hard' ? 'HARD' : 'MEDIUM');
    setBusy(false);
  };
  const chosen = LEVELS.find((l) => l.id === level)!;

  return (
    <div className="canvas">
      <header className="page-header" style={at(48, 0)}>
        <p className="eyebrow">{'TRANG CHỦ  /  TẬP CÙNG MÁY'}</p>
        <h1 className="display page-header__title">Chọn bạn tập, nâng chiến thuật</h1>
        <p className="page-header__subtitle">Thử sức với ba cấp độ. Mọi trận tập đều được lưu vào lịch sử và không tính ELO.</p>
      </header>

      <div role="radiogroup" aria-label="Độ khó">
        {LEVELS.map((l, i) => {
          const on = l.id === level;
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={`ai-level${on ? ' is-chosen' : ''}`}
              style={at(48 + i * 456, 155, 432, 423, { background: l.tone })}
              onClick={() => setLevel(l.id)}
            >
              <span className={`ai-level__tag${on ? ' is-chosen' : ''}`}>{on ? 'ĐƯỢC CHỌN' : l.tag}</span>
              <span className="ai-level__badge">
                <img src={icons.robot} width={65} height={65} alt="" />
              </span>
              <span className="ai-level__stars">{l.stars}</span>
              <span className="display ai-level__name">{l.name}</span>
              <span className="ai-level__level">{l.level}</span>
              <span className="ai-level__desc">
                {l.desc[0]}
                <br />
                {l.desc[1]}
              </span>
            </button>
          );
        })}
      </div>

      <section className="panel" style={at(48, 606, 1344, 112, { borderRadius: 22 })}>
        <h2 className="abs display" style={at(22, 17, undefined, undefined, { fontSize: 26 })}>
          {chosen.name} đang đợi bạn!
        </h2>
        <p className="abs ai-summary" style={at(22, 66)}>
          {'Biển 10 × 10  ·  5 chiến hạm  ·  30 giây mỗi lượt'}
        </p>
        <Button variant="primary" width={320} height={50} radius={14} style={at(998, 28)} onClick={start} disabled={busy}>
          {busy ? 'Đang tạo trận…' : 'Bắt đầu xếp tàu  →'}
        </Button>
      </section>

      <p className="ai-note" style={at(48, 744, 1344, 58)}>
        Trận với AI không cộng hoặc trừ ELO. Bạn vẫn có thể xem lại toàn bộ diễn biến sau trận.
      </p>
    </div>
  );
}
