/**
 * Toast.jsx - Thông báo nhỏ góc dưới (lỗi server trả về, thông tin).
 */
import { useGameStore } from '../store/gameStore.js';

export default function Toast() {
  const toast = useGameStore((s) => s.toast);
  if (!toast) return null;

  const color = toast.kind === 'error' ? 'bg-rose-600' : 'bg-sky-600';
  return (
    <div className={`fixed bottom-6 right-6 max-w-md rounded-lg px-4 py-3 shadow-lg ${color}`}>
      {toast.text}
    </div>
  );
}
