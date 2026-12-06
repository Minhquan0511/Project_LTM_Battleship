/**
 * LobbyScreen.jsx - Sảnh chờ: người chơi online, lời mời, đấu với máy.
 *
 * Danh sách được server đẩy qua LOBBY_UPDATE; khi vào màn hình thì
 * chủ động hỏi một lần bằng LOBBY_LIST.
 */
import { useEffect } from 'react';
import { useGameStore, SCREEN } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';
import InviteList from '../components/InviteList.jsx';

export default function LobbyScreen() {
  const user = useGameStore((s) => s.user);
  const players = useGameStore((s) => s.lobbyPlayers);
  const goTo = useGameStore((s) => s.goTo);
  const showToast = useGameStore((s) => s.showToast);

  useEffect(() => {
    request(MSG.LOBBY_LIST).then((res) => {
      if (res.ok) useGameStore.setState({ lobbyPlayers: res.data.players || [] });
      else showToast(`${res.error.code}: ${res.error.message}`);
    });
  }, [showToast]);

  async function challenge(player) {
    const res = await request(MSG.CHALLENGE_SEND, { to_user_id: player.user_id });
    if (res.ok) showToast(`Đã gửi lời mời tới ${player.username}`, 'info');
    else showToast(res.error.message);
  }

  async function playAi(difficulty) {
    const res = await request(MSG.AI_MATCH_CREATE, { difficulty });
    if (!res.ok) showToast(res.error.message);
    // thành công -> server gửi MATCH_START
  }

  async function logout() {
    await request(MSG.AUTH_LOGOUT);
    useGameStore.setState({ user: null, screen: SCREEN.LOGIN });
  }

  const others = players.filter((p) => p.user_id !== user?.user_id);

  return (
    <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-3">
      <section className="rounded-xl bg-slate-800/60 p-5 md:col-span-2">
        <h2 className="mb-4 text-xl font-semibold">Người chơi online</h2>
        {others.length === 0 && <p className="text-sm text-slate-500">Chưa có ai online.</p>}
        <ul className="space-y-2">
          {others.map((p) => (
            <li key={p.user_id} className="flex items-center gap-3 rounded bg-slate-800 px-3 py-2">
              <span className="flex-1">{p.username}</span>
              <span className="text-amber-300">{p.elo}</span>
              <span className="w-28 text-xs text-slate-400">{p.state}</span>
              <button
                disabled={p.state !== 'ONLINE'}
                onClick={() => challenge(p)}
                className="rounded bg-sky-600 px-3 py-1 text-sm disabled:opacity-40"
              >
                Thách đấu
              </button>
            </li>
          ))}
        </ul>
      </section>

      <aside className="space-y-6">
        <section className="rounded-xl bg-slate-800/60 p-5">
          <h2 className="mb-3 text-lg font-semibold">Lời mời</h2>
          <InviteList />
        </section>

        <section className="rounded-xl bg-slate-800/60 p-5">
          <h2 className="mb-3 text-lg font-semibold">Đấu với máy</h2>
          <div className="flex gap-2">
            {['EASY', 'MEDIUM', 'HARD'].map((d) => (
              <button key={d} onClick={() => playAi(d)} className="flex-1 rounded bg-slate-700 py-1 text-sm hover:bg-slate-600">
                {d}
              </button>
            ))}
          </div>
        </section>

        <nav className="flex flex-col gap-2">
          <button onClick={() => goTo(SCREEN.LEADERBOARD)} className="rounded bg-slate-700 py-2 hover:bg-slate-600">
            Bảng xếp hạng
          </button>
          <button onClick={() => goTo(SCREEN.HISTORY)} className="rounded bg-slate-700 py-2 hover:bg-slate-600">
            Lịch sử đấu
          </button>
          <button onClick={logout} className="rounded bg-slate-800 py-2 text-slate-400 hover:bg-slate-700">
            Đăng xuất
          </button>
        </nav>
      </aside>
    </div>
  );
}
