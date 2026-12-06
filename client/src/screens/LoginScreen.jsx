/**
 * LoginScreen.jsx - Đăng nhập (AUTH_LOGIN).
 *
 * Phản hồi thành công: {session_id, user_id, username, elo}.
 * session_id được Electron main tự giữ để kết nối lại (tcpClient.cjs),
 * React không cần lưu.
 */
import { useState } from 'react';
import { useGameStore, SCREEN } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';

export default function LoginScreen() {
  const goTo = useGameStore((s) => s.goTo);
  const setUser = useGameStore((s) => s.setUser);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await request(MSG.AUTH_LOGIN, { username: username.trim(), password });
    setLoading(false);

    if (!res.ok) {
      setError(`${res.error.code}: ${res.error.message}`);
      return;
    }
    const { user_id, username: name, elo } = res.data;
    setUser({ user_id, username: name, elo });
    goTo(SCREEN.LOBBY);
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto mt-16 max-w-sm space-y-4 rounded-xl bg-slate-800 p-8">
      <h2 className="text-2xl font-bold">Đăng nhập</h2>

      <input
        className="w-full rounded bg-slate-700 px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        placeholder="Tên đăng nhập"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        autoFocus
      />
      <input
        className="w-full rounded bg-slate-700 px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500"
        placeholder="Mật khẩu"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      {error && <p className="text-sm text-rose-400">{error}</p>}

      <button
        type="submit"
        disabled={loading || !username || !password}
        className="w-full rounded bg-sky-600 py-2 font-semibold hover:bg-sky-500 disabled:opacity-50"
      >
        {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
      </button>

      <p className="text-center text-sm text-slate-400">
        Chưa có tài khoản?{' '}
        <button type="button" className="text-sky-400 hover:underline" onClick={() => goTo(SCREEN.REGISTER)}>
          Đăng kí
        </button>
      </p>
    </form>
  );
}
