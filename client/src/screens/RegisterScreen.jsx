/**
 * RegisterScreen.jsx - Đăng kí (AUTH_REGISTER).
 *
 * Client kiểm tra sơ bộ để báo lỗi nhanh; server vẫn kiểm tra lại
 * và có thể trả USERNAME_EXISTS / INVALID_ACCOUNT_DATA.
 */
import { useState } from 'react';
import { useGameStore, SCREEN } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const MIN_PASSWORD = 6;

export default function RegisterScreen() {
  const goTo = useGameStore((s) => s.goTo);
  const showToast = useGameStore((s) => s.showToast);
  const [form, setForm] = useState({ username: '', password: '', confirm_password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  function validate() {
    if (!USERNAME_RE.test(form.username)) return 'Tên đăng nhập 3-20 kí tự: chữ, số, _';
    if (form.password.length < MIN_PASSWORD) return `Mật khẩu tối thiểu ${MIN_PASSWORD} kí tự`;
    if (form.password !== form.confirm_password) return 'Mật khẩu xác nhận không khớp';
    return '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const msg = validate();
    if (msg) {
      setError(msg);
      return;
    }
    setError('');
    setLoading(true);
    const res = await request(MSG.AUTH_REGISTER, form);
    setLoading(false);

    if (!res.ok) {
      setError(`${res.error.code}: ${res.error.message}`);
      return;
    }
    showToast('Đăng kí thành công, hãy đăng nhập', 'info');
    goTo(SCREEN.LOGIN);
  }

  const inputClass = 'w-full rounded bg-slate-700 px-3 py-2 outline-none focus:ring-2 focus:ring-sky-500';

  return (
    <form onSubmit={handleSubmit} className="mx-auto mt-16 max-w-sm space-y-4 rounded-xl bg-slate-800 p-8">
      <h2 className="text-2xl font-bold">Đăng kí</h2>
      <input className={inputClass} placeholder="Tên đăng nhập" value={form.username} onChange={update('username')} />
      <input className={inputClass} placeholder="Mật khẩu" type="password" value={form.password} onChange={update('password')} />
      <input
        className={inputClass}
        placeholder="Xác nhận mật khẩu"
        type="password"
        value={form.confirm_password}
        onChange={update('confirm_password')}
      />
      {error && <p className="text-sm text-rose-400">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded bg-sky-600 py-2 font-semibold hover:bg-sky-500 disabled:opacity-50"
      >
        {loading ? 'Đang gửi...' : 'Tạo tài khoản'}
      </button>
      <p className="text-center text-sm text-slate-400">
        <button type="button" className="text-sky-400 hover:underline" onClick={() => goTo(SCREEN.LOGIN)}>
          ← Quay lại đăng nhập
        </button>
      </p>
    </form>
  );
}
