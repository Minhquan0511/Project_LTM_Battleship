/**
 * PlacementScreen.jsx - Bố trí tàu (mục 9 phía client).
 *
 * Thao tác: chọn tàu ở bên trái -> rê chuột lên bàn để xem trước
 * (viền xanh = đặt được, đỏ = không) -> click để đặt. Phím R hoặc nút
 * "Xoay" để đổi hướng. Click vào tàu đã đặt để nhấc lên.
 *
 * Bấm "Sẵn sàng" -> MATCH_PLACE_SHIPS. Server kiểm tra lại; khi cả hai
 * sẵn sàng server gửi MATCH_BEGIN và store tự chuyển sang GameScreen.
 */
import { useEffect, useState } from 'react';
import { useGameStore } from '../store/gameStore.js';
import { request, MSG } from '../api/protocol.js';
import Board from '../components/Board.jsx';
import ShipPicker from '../components/ShipPicker.jsx';
import { FLEET, canPlace, gridFromShips, randomFleet, shipCells } from '../game/fleet.js';

export default function PlacementScreen() {
  const match = useGameStore((s) => s.match);
  const setMyShips = useGameStore((s) => s.setMyShips);
  const showToast = useGameStore((s) => s.showToast);

  const [ships, setShips] = useState([]);
  const [selectedId, setSelectedId] = useState(0);
  const [dir, setDir] = useState('H');
  const [hover, setHover] = useState(null); // [row, col]
  const [waiting, setWaiting] = useState(false);

  // Phím R để xoay
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'r' || e.key === 'R') setDir((d) => (d === 'H' ? 'V' : 'H'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const selectedDef = FLEET.find((s) => s.id === selectedId);
  const others = ships.filter((s) => s.id !== selectedId);
  const candidate =
    hover && selectedDef ? { id: selectedId, length: selectedDef.length, dir, row: hover[0], col: hover[1] } : null;
  const preview = candidate
    ? { cells: shipCells(candidate).filter(([r, c]) => r < 10 && c < 10), valid: canPlace(candidate, others) }
    : null;

  function handleCellClick(row, col) {
    if (waiting) return;
    // Click vào tàu đã đặt -> nhấc lên để đặt lại
    const existing = ships.find((s) => shipCells(s).some(([r, c]) => r === row && c === col));
    if (existing && existing.id !== selectedId) {
      setSelectedId(existing.id);
      setDir(existing.dir);
      setShips(ships.filter((s) => s.id !== existing.id));
      return;
    }
    if (!candidate || !preview.valid) return;

    const next = [...others, candidate];
    setShips(next);
    // tự chọn tàu tiếp theo chưa đặt
    const nextFree = FLEET.find((f) => !next.some((s) => s.id === f.id));
    setSelectedId(nextFree ? nextFree.id : null);
  }

  async function ready() {
    setWaiting(true);
    const payload = ships.map(({ length, row, col, dir: d }) => ({ length, row, col, dir: d }));
    const res = await request(MSG.MATCH_PLACE_SHIPS, { match_id: match.matchId, ships: payload });
    if (!res.ok) {
      setWaiting(false);
      showToast(`${res.error.code}: ${res.error.message}`);
      return;
    }
    setMyShips(ships); // giữ để vẽ bàn của mình trong trận
  }

  const allPlaced = ships.length === FLEET.length;

  return (
    <div className="mx-auto flex max-w-5xl gap-10">
      <aside className="w-64 space-y-4">
        <h2 className="text-xl font-semibold">Bố trí đội tàu</h2>
        <p className="text-sm text-slate-400">Đối thủ: {match.opponent?.username ?? '...'}</p>
        <ShipPicker placedIds={ships.map((s) => s.id)} selectedId={selectedId} onSelect={setSelectedId} />
        <div className="flex gap-2">
          <button onClick={() => setDir(dir === 'H' ? 'V' : 'H')} className="flex-1 rounded bg-slate-700 py-2 hover:bg-slate-600">
            Xoay ({dir === 'H' ? 'ngang' : 'dọc'})
          </button>
          <button
            onClick={() => {
              setShips(randomFleet());
              setSelectedId(null);
            }}
            disabled={waiting}
            className="flex-1 rounded bg-slate-700 py-2 hover:bg-slate-600"
          >
            Ngẫu nhiên
          </button>
        </div>
        <button
          onClick={ready}
          disabled={!allPlaced || waiting}
          className="w-full rounded bg-emerald-600 py-2 font-semibold hover:bg-emerald-500 disabled:opacity-40"
        >
          {waiting ? 'Đang chờ đối thủ...' : 'Sẵn sàng'}
        </button>
      </aside>

      <Board
        title="Bàn cờ của bạn"
        grid={gridFromShips(waiting ? ships : others)}
        preview={waiting ? null : preview}
        onCellClick={handleCellClick}
        onCellHover={(r, c) => setHover(r === null ? null : [r, c])}
        disabled={waiting}
      />
    </div>
  );
}
