import { useState, type FormEvent } from 'react';
import { icons } from '../assets';
import { Button } from '../components/Button';
import { HeroShip } from '../components/HeroShip';
import { errorText } from '../net/protocol';
import { login } from '../net/session';
import './LoginScreen.css';

/**
 * "41 · Đăng nhập mặc định" và "08 · Đăng nhập" (trạng thái lỗi).
 * Có máy chủ (server = true): gửi AUTH_LOGIN, server trả lỗi thì hiện lỗi.
 * Không có máy chủ (xem thiết kế): chấp nhận mọi tài khoản có tên và mật khẩu ≥ 6 ký tự.
 */
export function LoginScreen({
  onSuccess,
  onRegister,
  initialError = false,
  server = false,
}: {
  onSuccess: () => void;
  onRegister: () => void;
  /** Khung 08: đã thử đăng nhập sai một lần */
  initialError?: boolean;
  server?: boolean;
}) {
  const [username, setUsername] = useState(initialError ? 'minhanh' : '');
  const [password, setPassword] = useState(initialError ? 'matkhau123' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState(initialError);
  /** Thông báo lỗi từ máy chủ (null = dùng câu trong thiết kế) */
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (server) {
      if (!username.trim() || !password) {
        setServerError(null);
        setError(true);
        return;
      }
      setBusy(true);
      const res = await login(username.trim(), password);
      setBusy(false);
      if (!res.ok) {
        setServerError(res.error.code === 'INVALID_CREDENTIALS' ? null : errorText(res.error.code, res.error.message));
        setError(true);
      }
      return; // thành công: session.login() tự chuyển sang sảnh
    }
    if (username.trim() && password.length >= 6) {
      setError(false);
      onSuccess();
    } else {
      setError(true);
    }
  };

  return (
    <div className="login">
      <section className="login__intro">
        <span className="chip login__chip">CHIẾN THUẬT NHỎ · NIỀM VUI LỚN</span>
        <h1 className="display login__title">
          Chào mừng
          <br />
          thuyền trưởng!
        </h1>
        <p className="login__lead">
          Đăng nhập để tiếp tục hành trình,
          <br />
          gặp đối thủ và chinh phục biển xanh.
        </p>
        <HeroShip variant="login" width={560} height={370.323} className="login__art" />
        <p className="login__session-note">Một tài khoản · Một phiên hoạt động tại một thời điểm</p>
      </section>

      <form className="login-card" onSubmit={submit} noValidate>
        <h2 className="display login-card__title">Sẵn sàng ra khơi?</h2>
        <p className="login-card__subtitle">Nhập thông tin tài khoản để tiếp tục.</p>

        <label className="login-card__label" htmlFor="login-username">
          Tên đăng nhập
        </label>
        <div className={`field${error ? ' is-checked' : ''}`}>
          <input
            id="login-username"
            className="field__input"
            placeholder="Nhập tên đăng nhập"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        <label className="login-card__label login-card__label--second" htmlFor="login-password">
          Mật khẩu
        </label>
        <div className={`field${error ? ' is-error' : ''}`}>
          <input
            id="login-password"
            className="field__input"
            type={showPassword ? 'text' : 'password'}
            placeholder="Nhập mật khẩu"
            autoComplete="current-password"
            value={password}
            aria-invalid={error}
            aria-describedby={error ? 'login-error' : undefined}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            className="field__eye"
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((v) => !v)}
          >
            <img src={icons.eye} width={20} height={20} alt="" />
          </button>
        </div>

        <div className="login-card__slot">
          {error ? (
            <p id="login-error" className="login-card__error" role="alert">
              {serverError ?? 'Tên đăng nhập hoặc mật khẩu chưa đúng.'}
              <br />
              Vui lòng kiểm tra và thử lại.
            </p>
          ) : (
            <label className="login-card__remember">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              <span className="login-card__checkbox" aria-hidden="true">
                {remember ? '✓' : ''}
              </span>
              Ghi nhớ đăng nhập trên thiết bị này
            </label>
          )}
        </div>

        <Button type="submit" variant="primary" width={472} height={50} radius={14} fontSize={15} style={{ paddingLeft: 6 }} disabled={busy}>
          {busy ? 'Đang đăng nhập…' : 'Đăng nhập  →'}
        </Button>

        <button type="button" className="login-card__register" onClick={onRegister}>
          {'Chưa có tài khoản?  Đăng ký ngay'}
        </button>

        <p className="login-card__hint">
          Nếu tài khoản đang đăng nhập ở thiết bị khác,
          <br />
          hãy đăng xuất tại đó trước khi tiếp tục.
        </p>
      </form>
    </div>
  );
}
