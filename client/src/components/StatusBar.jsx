/**
 * StatusBar.jsx - Thanh trên cùng: trạng thái kết nối, người dùng,
 * và nút "Test ECHO" để kiểm tra đường truyền tới server C.
 */
import { useState } from 'react';
import { useGameStore } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';

const BADGE = {
  connected: 'bg-emerald-500',
  connecting: 'bg-amber-400',
  disconnected: 'bg-rose-500',
  'no-bridge': 'bg-slate-500',
};

const LABEL = {
  connected: 'Đã kết nối',
  connecting: 'Đang kết nối...',
  disconnected: 'Mất kết nối',
  'no-bridge': 'Không chạy trong Electron',
};

export default function StatusBar() {
  const connection = useGameStore((s) => s.connection);
  const user = useGameStore((s) => s.user);
  const showToast = useGameStore((s) => s.showToast);
  const [testing, setTesting] = useState(false);

  async function testEcho() {
    setTesting(true);
    const started = performance.now();
    const res = await request(MSG.ECHO, { hello: 'battleship' });
    const ms = Math.round(performance.now() - started);
    setTesting(false);
    if (res.ok) showToast(`ECHO OK (${ms} ms): ${JSON.stringify(res.data)}`, 'info');
    else showToast(`${res.error.code}: ${res.error.message}`);
  }

  return (
    <header className="flex items-center gap-4 border-b border-slate-700 bg-slate-800 px-6 py-3">
      <h1 className="text-lg font-bold tracking-wide">⚓ Battleship Online</h1>

      <div className="flex items-center gap-2 text-sm text-slate-300">
        <span className={`h-2.5 w-2.5 rounded-full ${BADGE[connection.state] ?? 'bg-slate-500'}`} />
        {LABEL[connection.state] ?? connection.state}
        {connection.detail && <span className="text-slate-500">({connection.detail})</span>}
      </div>

      <div className="ml-auto flex items-center gap-4 text-sm">
        {user && (
          <span>
            {user.username} · <span className="text-amber-300">{user.elo} ELO</span>
          </span>
        )}
        <button
          onClick={testEcho}
          disabled={testing || connection.state !== 'connected'}
          className="rounded border border-slate-600 px-3 py-1 text-slate-300 hover:bg-slate-700 disabled:opacity-40"
        >
          Test ECHO
        </button>
      </div>
    </header>
  );
}
