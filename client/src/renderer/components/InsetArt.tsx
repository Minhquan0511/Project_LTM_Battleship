import type { CSSProperties } from 'react';

/** [top, right, bottom, left] tính theo % – đúng như ràng buộc "Scale" của Figma */
export type Inset = [number, number, number, number];

const toInset = ([t, r, b, l]: Inset) => `${t}% ${r}% ${b}% ${l}%`;

/**
 * Một lớp minh hoạ vector được Figma xuất ra: khung ngoài neo theo % so với
 * khung cha, ảnh bên trong tràn nhẹ (inset âm) để giữ nguyên nét viền.
 */
export function InsetArt({ src, outer, inner, style }: { src: string; outer: Inset; inner: Inset; style?: CSSProperties }) {
  return (
    <div style={{ position: 'absolute', inset: toInset(outer), ...style }}>
      <div style={{ position: 'absolute', inset: toInset(inner) }}>
        <img src={src} alt="" style={{ width: '100%', height: '100%', maxWidth: 'none' }} />
      </div>
    </div>
  );
}
