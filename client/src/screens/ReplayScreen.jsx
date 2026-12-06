/**
 * ReplayScreen.jsx - Xem lại trận (mục 13).
 *
 * HISTORY_GET {match_id} -> {player_a_id, ships_a, ships_b, moves: [{move_no, shooter_id, row, col, result}]}
 * Client tự "phát lại": bàn cờ ở bước k = áp dụng k nước đầu tiên lên bàn trống.
 * Vị trí tàu được hiện đầy đủ vì trận đã kết thúc.
 */
import { useEffect, useMemo, useState } from 'react';
import { useGameStore, SCREEN } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';
import Board from '../components/Board.jsx';
import { CELL, gridFromShips } from '../game/fleet.js';

const PLAY_INTERVAL_MS = 700;

export default function ReplayScreen() {
  const matchId = useGameStore((s) => s.replayMatchId);
  const goTo = useGameStore((s) => s.goTo);
  const [replay, setReplay] = useState(null);
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    request(MSG.HISTORY_GET, { match_id: matchId }).then((res) => {
      if (res.ok) setReplay(res.data);
      else setError(`${res.error.code}: ${res.error.message}`);
    });
  }, [matchId]);

  const total = replay?.moves?.length ?? 0;

  // Tự chạy khi đang Phát
  useEffect(() => {
    if (!playing) return undefined;
    if (step >= total) {
      setPlaying(false);
      return undefined;
    }
    const id = setTimeout(() => setStep((s) => s + 1), PLAY_INTERVAL_MS);
    return () => clearTimeout(id);
  }, [playing, step, total]);

  // Dựng hai bàn cờ ở bước hiện tại
  const boards = useMemo(() => {
    if (!replay) return null;
    const a = gridFromShips(replay.ships_a || []);
    const b = gridFromShips(replay.ships_b || []);
    for (const mv of replay.moves.slice(0, step)) {
      // người A bắn -> đánh dấu lên bàn B và ngược lại
      const target = mv.shooter_id === replay.player_a_id ? b : a;
      target[mv.row][mv.col] = mv.result === 'MISS' ? CELL.MISS : mv.result === 'HIT' ? CELL.HIT : CELL.SUNK;
    }
    return { a, b };
  }, [replay, step]);

  const btn = 'rounded bg-slate-700 px-3 py-2 hover:bg-slate-600 disabled:opacity-40';

  return (
    <div className="mx-auto max-w-6xl">
      <button onClick={() => goTo(SCREEN.HISTORY)} className="mb-4 text-sky-400 hover:underline">
        ← Lịch sử
      </button>
      {error && <p className="text-rose-400">{error}</p>}
      {boards && (
        <>
          <div className="mb-6 flex items-center justify-center gap-2">
            <button className={btn} onClick={() => setStep(0)} disabled={step === 0}>⏮ Đầu trận</button>
            <button className={btn} onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>◀ Lượt trước</button>
            <button className={btn} onClick={() => setPlaying(!playing)} disabled={step >= total}>
              {playing ? '⏸ Tạm dừng' : '▶ Phát'}
            </button>
            <button className={btn} onClick={() => setStep((s) => Math.min(total, s + 1))} disabled={step >= total}>Lượt sau ▶</button>
            <button className={btn} onClick={() => setStep(total)} disabled={step >= total}>Cuối trận ⏭</button>
            <span className="ml-4 text-slate-400">
              {step}/{total}
            </span>
          </div>
          <div className="flex flex-wrap justify-center gap-12">
            <Board title={replay.player_a_name ?? 'Người chơi A'} grid={boards.a} />
            <Board title={replay.player_b_name ?? 'Người chơi B'} grid={boards.b} />
          </div>
        </>
      )}
    </div>
  );
}
