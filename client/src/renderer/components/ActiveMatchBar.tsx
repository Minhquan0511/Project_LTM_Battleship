import { surrender, useSession } from '../net/session';
import type { Screen } from '../screenIds';
import '../screens/V2Common.css';
import './ActiveMatchBar.css';

/** Các màn thuộc một trận đang diễn ra: ở đây thì không cần hiện thanh nhắc */
const MATCH_SCREENS: Screen[] = [
  'match-found', 'setup2-empty', 'setup2-placing', 'ai-setup', 'battle2', 'ai-battle',
  'rematch-wait', 'victory-saved', 'defeat2', 'ai-result', 'surrender-result',
];

/**
 * Đang có trận chưa kết thúc mà người chơi rời sang màn khác (bấm Trang chủ, Hồ sơ...):
 * hiện thanh nhắc để quay lại đúng trận hoặc đầu hàng. Không có thanh này thì người chơi
 * mất đường về trận mà server vẫn coi là đang bận (PLACING_SHIPS / IN_GAME).
 */
export function ActiveMatchBar({ screen, onNavigate }: { screen: Screen; onNavigate: (s: Screen) => void }) {
  const match = useSession((s) => s.match);
  if (!match || match.result || MATCH_SCREENS.includes(screen)) return null;

  const back: Screen = match.started ? (match.isAi ? 'ai-battle' : 'battle2') : match.isAi ? 'ai-setup' : 'setup2-empty';
  const what = match.started ? 'đang đấu' : 'chưa xếp tàu xong';

  return (
    <div className="active-match" role="status">
      <span className="active-match__text">
        Trận {match.code} với {match.opponent.username} {what}.
      </span>
      <button type="button" className="v2-btn is-primary active-match__btn" onClick={() => onNavigate(back)}>
        Quay lại trận
      </button>
      <button type="button" className="v2-btn active-match__btn" onClick={() => void surrender()}>
        Đầu hàng
      </button>
    </div>
  );
}
