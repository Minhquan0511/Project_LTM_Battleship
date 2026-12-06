/**
 * GameScreen.jsx - Màn hình chơi (mục 8, 15, 17).
 *
 * Bên trái: bàn của mình (tàu + phát bắn của đối thủ).
 * Bên phải: bàn tấn công (phát bắn của mình). Click để bắn.
 *
 * Client KHÔNG tự đánh dấu kết quả khi click. Chỉ gửi GAME_FIRE, đợi
 * server gửi FIRE_RESULT cho cả hai rồi store mới cập nhật bàn cờ.
 */
import { useState } from 'react';
import { useGameStore } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';
import Board from '../components/Board.jsx';
import TurnTimer from '../components/TurnTimer.jsx';
import { CELL } from '../game/fleet.js';

export default function GameScreen() {
  const match = useGameStore((s) => s.match);
  const showToast = useGameStore((s) => s.showToast);
  const [sending, setSending] = useState(false);

  async function fire(row, col) {
    if (!match.myTurn || sending) return;
    if (match.enemyGrid[row][col] !== CELL.EMPTY) return; // đã bắn ô này
    setSending(true);
    const res = await request(MSG.GAME_FIRE, {
      match_id: match.matchId,
      move_no: match.moveNo + 1,
      row,
      col,
    });
    setSending(false);
    if (!res.ok) showToast(`${res.error.code}: ${res.error.message}`);
  }

  async function surrender() {
    if (!window.confirm('Đầu hàng sẽ bị tính thua. Tiếp tục?')) return;
    const res = await request(MSG.MATCH_SURRENDER, { match_id: match.matchId });
    if (!res.ok) showToast(res.error.message);
    // thành công -> MATCH_END
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex items-center gap-6 rounded-xl bg-slate-800/60 px-5 py-3">
        <span className={`text-lg font-semibold ${match.myTurn ? 'text-emerald-300' : 'text-slate-400'}`}>
          {match.myTurn ? 'Lượt của bạn' : `Lượt của ${match.opponent?.username ?? 'đối thủ'}`}
        </span>
        <TurnTimer deadline={match.turnDeadline} myTurn={match.myTurn} />
        {!match.opponentOnline && <span className="text-amber-300">Đối thủ mất kết nối, đang chờ...</span>}
        <span className="ml-auto text-sm text-slate-400">Nước #{match.moveNo}</span>
        <button onClick={surrender} className="rounded bg-rose-700 px-3 py-1 text-sm hover:bg-rose-600">
          Đầu hàng
        </button>
      </div>

      <div className="flex flex-wrap justify-center gap-12">
        <Board title="Bàn cờ của bạn" grid={match.myGrid} />
        <Board
          title={`Bàn của ${match.opponent?.username ?? 'đối thủ'}`}
          grid={match.enemyGrid}
          onCellClick={fire}
          disabled={!match.myTurn || sending || !match.opponentOnline}
        />
      </div>
    </div>
  );
}
