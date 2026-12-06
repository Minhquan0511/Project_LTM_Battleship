/**
 * InviteList.jsx - Danh sách lời mời thách đấu đến (theo thứ tự đến).
 */
import { useGameStore } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';

export default function InviteList() {
  const invites = useGameStore((s) => s.invites);
  const showToast = useGameStore((s) => s.showToast);

  async function respond(invite, accept) {
    const res = await request(accept ? MSG.CHALLENGE_ACCEPT : MSG.CHALLENGE_DECLINE, {
      challenge_id: invite.challenge_id,
    });
    if (!res.ok) {
      showToast(res.error.message);
      return;
    }
    // Chấp nhận thành công -> server gửi MATCH_START, store tự chuyển màn hình
    useGameStore.setState((s) => ({
      invites: s.invites.filter((i) => i.challenge_id !== invite.challenge_id),
    }));
  }

  if (invites.length === 0) {
    return <p className="text-sm text-slate-500">Chưa có lời mời nào.</p>;
  }

  return (
    <ul className="space-y-2">
      {invites.map((inv) => (
        <li key={inv.challenge_id} className="flex items-center gap-3 rounded bg-slate-800 px-3 py-2">
          <span className="flex-1">
            {inv.from_username} <span className="text-amber-300">({inv.from_elo})</span>
          </span>
          <button onClick={() => respond(inv, true)} className="rounded bg-emerald-600 px-3 py-1 text-sm">
            Chấp nhận
          </button>
          <button onClick={() => respond(inv, false)} className="rounded bg-slate-600 px-3 py-1 text-sm">
            Từ chối
          </button>
        </li>
      ))}
    </ul>
  );
}
