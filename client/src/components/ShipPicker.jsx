/**
 * ShipPicker.jsx - Danh sách tàu để chọn khi bố trí.
 */
import { FLEET } from '../game/fleet.js';

export default function ShipPicker({ placedIds, selectedId, onSelect }) {
  return (
    <ul className="space-y-2">
      {FLEET.map((ship) => {
        const placed = placedIds.includes(ship.id);
        const selected = ship.id === selectedId;
        return (
          <li key={ship.id}>
            <button
              type="button"
              onClick={() => onSelect(ship.id)}
              className={`flex w-full items-center gap-3 rounded px-3 py-2 text-left ${
                selected ? 'bg-sky-700' : 'bg-slate-800 hover:bg-slate-700'
              }`}
            >
              <span className="flex gap-0.5">
                {Array.from({ length: ship.length }, (_, i) => (
                  <span key={i} className={`h-3 w-3 rounded-sm ${placed ? 'bg-slate-400' : 'bg-slate-600'}`} />
                ))}
              </span>
              <span className="flex-1">{ship.name}</span>
              {placed && <span className="text-xs text-emerald-400">đã đặt</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
