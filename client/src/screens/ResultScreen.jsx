/**
 * ResultScreen.jsx - Kết quả trận (MATCH_END) + xin đấu lại (mục 12, 16).
 */
import { useGameStore, SCREEN } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';

const REASON = {
  ALL_SHIPS_SUNK: 'Toàn bộ tàu bị đánh chìm',
  SURRENDER: 'Đầu hàng',
  RECONNECT_TIMEOUT: 'Mất kết nối quá lâu',
  TURN_TIMEOUT_LIMIT: 'Quá giờ quá nhiều lần',
};

export default function ResultScreen() {
  const user = useGameStore((s) => s.user);
  const match = useGameStore((s) => s.match);
  const goTo = useGameStore((s) => s.goTo);
  const resetMatch = useGameStore((s) => s.resetMatch);
  const showToast = useGameStore((s) => s.showToast);
  const r = match.result ?? {};
  const won = r.winner_id === user?.user_id;
  const eloChange = r.elo_change?.[String(user?.user_id)] ?? 0;

  async function rematch() {
    const res = await request(MSG.REMATCH_SEND, { match_id: match.matchId });
    if (res.ok) showToast('Đã gửi lời mời đấu lại', 'info');
    else showToast(res.error.message);
  }

  return (
    <div className="mx-auto mt-16 max-w-md space-y-6 rounded-xl bg-slate-800 p-8 text-center">
      <h2 className={`text-4xl font-bold ${won ? 'text-emerald-400' : 'text-rose-400'}`}>
        {won ? 'Chiến thắng!' : 'Thất bại'}
      </h2>
      <p className="text-slate-300">{REASON[r.reason] ?? r.reason}</p>
      <p className="text-2xl">
        ELO:{' '}
        <span className={eloChange >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
          {eloChange >= 0 ? '+' : ''}
          {eloChange}
        </span>
      </p>
      <div className="flex gap-3">
        <button onClick={rematch} className="flex-1 rounded bg-sky-600 py-2 hover:bg-sky-500">
          Đấu lại
        </button>
        <button
          onClick={() => {
            resetMatch();
            goTo(SCREEN.LOBBY);
          }}
          className="flex-1 rounded bg-slate-700 py-2 hover:bg-slate-600"
        >
          Về sảnh
        </button>
      </div>
    </div>
  );
}
