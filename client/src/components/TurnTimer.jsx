/**
 * TurnTimer.jsx - Đếm ngược thời gian lượt.
 *
 * Server gửi turn_remaining_ms; store đổi thành deadline = Date.now() + ms.
 * Đồng hồ ở client chỉ để HIỂN THỊ, hết giờ thật sự do server quyết định
 * (TURN_TIMEOUT).
 */
import { useEffect, useState } from 'react';

export default function TurnTimer({ deadline, myTurn }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!deadline) return undefined;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadline]);

  if (!deadline) return <span className="text-slate-500">--</span>;

  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  const danger = seconds <= 5;
  return (
    <span className={`font-mono text-2xl ${danger ? 'text-rose-400' : myTurn ? 'text-emerald-300' : 'text-slate-300'}`}>
      {seconds}s
    </span>
  );
}
