/** Icon wifi (gạch chéo khi off) + trạng thái kết nối + ping (ms) nếu đã đo được */
export function NetLabel({ text, ping, off }: { text: string; ping?: number; off?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
      <svg width={20} height={20} viewBox="0 0 44 44" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" aria-hidden="true">
        <path d="M5.5 14.67a27.5 27.5 0 0 1 33 0M11 22a18.33 18.33 0 0 1 22 0M16.5 29.33a9.17 9.17 0 0 1 11 0M22 36.67h.02" />
        {off && <path d="M5.5 5.5l33 33" />}
      </svg>
      {text}
      {ping !== undefined && ` · ${ping < 1 ? '<1' : ping} ms`}
    </span>
  );
}
