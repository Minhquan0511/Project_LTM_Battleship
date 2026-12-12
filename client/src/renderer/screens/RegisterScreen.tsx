import { useState, type FormEvent } from 'react';
import { icons } from '../assets';
import { Button } from '../components/Button';
import { HeroShip } from '../components/HeroShip';
import { errorText } from '../net/protocol';
import { register } from '../net/session';
import { at } from '../styles/at';
import './RegisterScreen.css';

/** Tên đã có người dùng (giả lập phản hồi máy chủ khi xem thiết kế) */
const TAKEN = ['minhanh', 'kraken', 'haidang'];

type Errors = { username?: string; confirm?: string };

function validate(username: string, password: string, confirm: string, server: boolean): Errors {
  const e: Errors = {};
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) e.username = 'Chỉ dùng chữ, số hoặc dấu gạch dưới (3–20 ký tự).';
  else if (!server && TAKEN.includes(username.toLowerCase())) e.username = 'Tên này đã được sử dụng. Hãy chọn tên khác.';
  if (password.length < 6) e.confirm = 'Mật khẩu cần ít nhất 6 ký tự.';
  else if (confirm !== password) e.confirm = 'Mật khẩu xác nhận chưa trùng khớp.';
  return e;
}

/**
 * "42 · Đăng ký mặc định" và "09 · Đăng ký" (tên đã được dùng).
 * Có máy chủ: kiểm tra sơ bộ ở client, rồi gửi AUTH_REGISTER; thành công thì tự đăng nhập.
 */
export function RegisterScreen({
  initialError = false,
  onCreated,
  onLogin,
  server = false,
}: {
  initialError?: boolean;
  onCreated: () => void;
  onLogin: () => void;
  server?: boolean;
}) {
  const [username, setUsername] = useState(initialError ? 'minhanh' : '');
  const [password, setPassword] = useState(initialError ? 'bienxanh24' : '');
  const [confirm, setConfirm] = useState(initialError ? 'bienxanh24' : '');
  const [show, setShow] = useState({ password: false, confirm: false });
  const [errors, setErrors] = useState<Errors>(initialError ? { username: 'Tên này đã được sử dụng. Hãy chọn tên khác.' } : {});
  const [checked, setChecked] = useState(initialError);

  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validate(username, password, confirm, server);
    setChecked(true);
    setErrors(found);
    if (found.username || found.confirm) return;
    if (!server) {
      onCreated();
      return;
    }
    setBusy(true);
    const res = await register(username, password, confirm);
    setBusy(false);
    if (res.ok) return; // session.register() tự đăng nhập và chuyển sang sảnh
    if (res.error.code === 'USERNAME_EXISTS') setErrors({ username: errorText(res.error.code) });
    else setErrors({ confirm: errorText(res.error.code, res.error.message) });
  };

  const fieldClass = (err?: string) => `field reg__field${err ? ' is-error' : checked ? ' is-checked' : ''}`;

  return (
    <div className="canvas">
      <span className="chip reg__chip" style={at(64, 64, 226, 31)}>
        CHIẾN THUẬT NHỎ · NIỀM VUI LỚN
      </span>
      <h1 className="abs display reg__title" style={at(64, 113)}>
        Một tài khoản,
        <br />
        cả đại dương!
      </h1>
      <p className="abs reg__lead" style={at(66, 252)}>
        Gia nhập hạm đội, so tài cùng bạn bè
        <br />
        và lưu lại những trận chiến đáng nhớ.
      </p>
      <HeroShip variant="register" width={560} height={370.323} className="reg__art" />
      <p className="reg__session" style={at(64, 755, 586, 46)}>
        Một tài khoản · Một phiên hoạt động tại một thời điểm
      </p>

      <form className="panel reg__card" style={at(792, 62, 560, 736)} onSubmit={submit} noValidate>
        <h2 className="abs display reg__card-title" style={at(30, 22)}>
          Gia nhập thủy thủ đoàn
        </h2>
        <p className="abs reg__subtitle" style={at(30, 75)}>
          Tạo tài khoản bằng tên đăng nhập và mật khẩu.
        </p>

        <label className="abs reg__label" style={at(30, 121)} htmlFor="reg-username">
          Tên đăng nhập
        </label>
        <div className={fieldClass(errors.username)} style={at(30, 146)}>
          <input
            id="reg-username"
            className="field__input"
            placeholder="Chọn tên đăng nhập"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            aria-invalid={!!errors.username}
            aria-describedby={errors.username ? 'reg-username-error' : undefined}
          />
        </div>
        {errors.username && (
          <p id="reg-username-error" className="abs reg__error" style={at(30, 203)} role="alert">
            {errors.username}
          </p>
        )}

        <PasswordField
          id="reg-password"
          label="Mật khẩu"
          y={244}
          value={password}
          onChange={setPassword}
          visible={show.password}
          onToggle={() => setShow((s) => ({ ...s, password: !s.password }))}
          className={fieldClass()}
          autoComplete="new-password"
        />
        <PasswordField
          id="reg-confirm"
          label="Xác nhận mật khẩu"
          y={347}
          value={confirm}
          onChange={setConfirm}
          visible={show.confirm}
          onToggle={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
          className={fieldClass(errors.confirm)}
          autoComplete="new-password"
        />

        <p className="abs reg__hint" style={at(30, 445)}>
          {checked ? 'Chỉ dùng chữ, số hoặc dấu gạch dưới cho tên đăng nhập.' : 'Tên và độ dài mật khẩu theo quy tắc máy chủ.'}
        </p>
        <p className={`abs reg__hint${errors.confirm ? ' reg__error' : ''}`} style={at(30, 469)} role={errors.confirm ? 'alert' : undefined}>
          {errors.confirm ?? (checked ? 'Mật khẩu xác nhận phải trùng với mật khẩu đã nhập.' : 'Nhập lại chính xác mật khẩu ở trên.')}
        </p>

        <Button type="submit" variant="primary" width={472} height={50} radius={14} style={at(30, 524, undefined, undefined, { paddingLeft: 6 })} disabled={busy}>
          {busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản  →'}
        </Button>
        <button type="button" className="abs reg__switch" style={at(138, 601)} onClick={onLogin}>
          {'Đã có tài khoản?  Đăng nhập'}
        </button>
        <p className="reg__note" style={at(30, 647, 472, 54)}>
          Thông tin đăng nhập được bảo vệ.
          <br />
          Không chia sẻ mật khẩu với người khác.
        </p>
      </form>
    </div>
  );
}

function PasswordField({
  id,
  label,
  y,
  value,
  onChange,
  visible,
  onToggle,
  className,
  autoComplete,
}: {
  id: string;
  label: string;
  y: number;
  value: string;
  onChange: (v: string) => void;
  visible: boolean;
  onToggle: () => void;
  className: string;
  autoComplete: string;
}) {
  return (
    <>
      <label className="abs reg__label" style={at(30, y)} htmlFor={id}>
        {label}
      </label>
      <div className={className} style={at(30, y + 25)}>
        <input
          id={id}
          className="field__input"
          type={visible ? 'text' : 'password'}
          placeholder="Nhập mật khẩu"
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="field__eye" aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={onToggle}>
          <img src={icons.eye} width={20} height={20} alt="" />
        </button>
      </div>
    </>
  );
}
