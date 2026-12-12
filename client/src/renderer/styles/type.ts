import type { CSSProperties } from 'react';

/**
 * Kiểu chữ phiên bản 2: Figma dùng line-height cố định (22px cho 16px…).
 * `display` = Baloo 2 ExtraBold, mặc định Nunito Bold.
 */
export const type = (size: number, lineHeight: number, display = false, weight?: number): CSSProperties => ({
  fontFamily: display ? 'var(--font-display)' : undefined,
  fontSize: size,
  lineHeight: `${lineHeight}px`,
  fontWeight: weight ?? (display ? 800 : 700),
});
