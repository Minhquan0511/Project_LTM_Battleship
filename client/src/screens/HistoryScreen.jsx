/**
 * HistoryScreen.jsx - Lịch sử đấu (HISTORY_LIST), chọn một trận để xem replay.
 */
import { useEffect, useState } from 'react';
import { useGameStore, SCREEN } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';

export default function HistoryScreen() {
  const user = useGameStore((s) => s.user);
  const goTo = useGameStore((s) => s.goTo);
  const openReplay = useGameStore((s) => s.openReplay);
  const [matches, setMatches] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    request(MSG.HISTORY_LIST).then((res) => {
      if (res.ok) setMatches(res.data.matches || []);
      else setError(`${res.error.code}: ${res.error.message}`);
    });
  }, []);

  return (
    <div className="mx-auto max-w-3xl">
      <button onClick={() => goTo(SCREEN.LOBBY)} className="mb-4 text-sky-400 hover:underline">
        ← Về sảnh
      </button>
      <h2 className="mb-4 text-2xl font-semibold">Lịch sử đấu</h2>
      {error && <p className="text-rose-400">{error}</p>}
      <ul className="space-y-2">
        {matches.map((m) => {
          const won = m.winner_id === user?.user_id;
          return (
            <li key={m.match_id} className="flex items-center gap-4 rounded bg-slate-800 px-4 py-2">
              <span className={`w-14 font-semibold ${won ? 'text-emerald-400' : 'text-rose-400'}`}>
                {won ? 'Thắng' : 'Thua'}
              </span>
              <span className="flex-1">vs {m.opponent_name}</span>
              <span className="text-sm text-slate-400">{new Date(m.ended_at * 1000).toLocaleString('vi-VN')}</span>
              <button onClick={() => openReplay(m.match_id)} className="rounded bg-slate-700 px-3 py-1 text-sm">
                Xem lại
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
