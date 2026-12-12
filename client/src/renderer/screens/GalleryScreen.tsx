import { ROUTES } from '../routes';
import type { Screen } from '../screenIds';
import './GalleryScreen.css';

/** Danh mục toàn bộ màn hình theo số khung Figma – để duyệt thiết kế nhanh. */
export function GalleryScreen({ onOpen }: { onOpen: (s: Screen) => void }) {
  const items = (Object.keys(ROUTES) as Screen[])
    .filter((id) => ROUTES[id]?.frame !== null)
    .sort((a, b) => (ROUTES[a]!.frame ?? 0) - (ROUTES[b]!.frame ?? 0));
  return (
    <div className="gallery">
      <h1 className="display gallery__title">Battleship Online · {items.length} màn hình</h1>
      <p className="muted">Mỗi ô ứng với một khung trong Figma "V1.0". Có thể mở thẳng bằng địa chỉ #f05, #f24…</p>
      <ol className="gallery__grid">
        {items.map((id) => (
          <li key={id}>
            <button type="button" className="gallery__item" onClick={() => onOpen(id)}>
              <span className="gallery__num">{String(ROUTES[id]!.frame).padStart(2, '0')}</span>
              <span className="gallery__name">{ROUTES[id]!.title}</span>
              <code className="gallery__id">#{id}</code>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
