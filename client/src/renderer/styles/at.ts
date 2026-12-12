import type { CSSProperties } from 'react';

/**
 * Định vị tuyệt đối theo toạ độ Figma (tính từ mép trong của khối cha).
 * Dùng cho các khối có vị trí không đều trong khung thiết kế cố định 1440 × 840.
 * Bỏ qua width/height khi không truyền để không đè kích thước sẵn có của component.
 */
export const at = (left: number, top: number, width?: number, height?: number, extra?: CSSProperties): CSSProperties => {
  const style: CSSProperties = { position: 'absolute', left, top };
  if (width !== undefined) style.width = width;
  if (height !== undefined) style.height = height;
  return { ...style, ...extra };
};
