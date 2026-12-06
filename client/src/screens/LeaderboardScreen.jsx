/**
 * LeaderboardScreen.jsx - Bảng xếp hạng (LEADERBOARD_GET).
 */
import { useEffect, useState } from 'react';
import { useGameStore, SCREEN } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';

export default function LeaderboardScreen() {
  const goTo = useGameStore((s) => s.goTo);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    request(MSG.LEADERBOARD_GET, { limit: 50 }).then((res) => {
      if (res.ok) setRows(res.data.players || []);
      else setError(`${res.error.code}: ${res.error.message}`);
    });
  }, []);

  return (
    <div className="mx-auto max-w-3xl">
      <button onClick={() => goTo(SCREEN.LOBBY)} className="mb-4 text-sky-400 hover:underline">
        ← Về sảnh
      </button>
      <h2 className="mb-4 text-2xl font-semibold">Bảng xếp hạng</h2>
      {error && <p className="text-rose-400">{error}</p>}
      <table className="w-full text-left">
        <thead className="text-slate-400">
          <tr>
            <th className="py-2">#</th>
            <th>Người chơi</th>
            <th>ELO</th>
            <th>Thắng</th>
            <th>Thua</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p, i) => (
            <tr key={p.user_id} className="border-t border-slate-700">
              <td className="py-2">{i + 1}</td>
              <td>{p.username}</td>
              <td className="text-amber-300">{p.elo}</td>
              <td>{p.wins}</td>
              <td>{p.losses}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
