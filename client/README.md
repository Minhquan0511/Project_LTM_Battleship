# Battleship Online · Client (React + Electron)

Giao diện dựng từ file Figma "V1.0" (khung 1440 × 1000: thanh trên 88 · nội dung 840 · chân trang 72),
nối TCP tới server C qua Electron main process.

## Chạy

```bash
npm install
npm run dev        # Vite + Electron, có hot reload. Cần server đang chạy ở 127.0.0.1:5500
npm run build      # kiểm tra kiểu + build ra dist/
npm start          # mở Electron với bản build trong dist/
```

Server ở máy khác: `BATTLESHIP_HOST=192.168.1.10 BATTLESHIP_PORT=5500 npm run dev`
(PowerShell: `$env:BATTLESHIP_HOST="192.168.1.10"; npm run dev`).

### Khi server C chưa xong: dùng mock server

```bash
npm run mock       # cửa sổ 1: server giả lập, TCP 5500 + WebSocket 5501
npm run dev        # cửa sổ 2: app Electron nối vào như server thật
```

- Tài khoản có sẵn (mật khẩu `123456`): `kraken`, `haidang`, `meobien`. Hoặc tự đăng kí tài khoản mới.
- `kraken` là bot: tự nhận lời thách đấu, tự xếp tàu và tự bắn. Một người cũng thử được trận 2 người.
- Thử 2 người thật: mở thêm một cửa sổ trình duyệt (xem mục dưới) và đăng nhập tài khoản khác.
- Biến môi trường: `TURN_SEC`, `RECONNECT_SEC`, `AI_DELAY_MS`, `MOCK_BOT` (để rỗng thì tắt bot).

### Làm giao diện trên trình duyệt (có DevTools của Chrome)

```bash
npm run mock
npm run dev:web
# mở http://localhost:5173/?ws=ws://127.0.0.1:5501#login
```

Trên trình duyệt, app nói chuyện với mock server qua WebSocket (`src/renderer/net/bridge.ts`).
Server C không có cổng WebSocket: chỉ app Electron nối được với server C.

### Kiểm thử giao thức

```bash
npm run test:net   # 15 bài: tách bản tin, JSON sai, type lạ... (chạy được với server C ngay bây giờ)
npm run test:mock  # 36 bài: đăng kí -> thách đấu -> xếp tàu -> bắn -> lịch sử -> tái đấu -> mất kết nối -> AI
```

Cả hai bài đều chạy với bất kì server nào ở `BATTLESHIP_HOST:BATTLESHIP_PORT`. Khi server C cài xong
các handler, `npm run test:mock` đạt 36/36 nghĩa là server C đã khớp giao thức với giao diện.

## Hai chế độ hiển thị

| Chế độ | Khi nào | Dữ liệu |
|---|---|---|
| **Chơi thật** | Đã đăng nhập qua server | Màn hình đánh dấu `live: true` trong `routes.tsx` lấy dữ liệu từ `net/session.ts` |
| **Xem thiết kế** | Mở `#gallery` hoặc `#fNN`, hoặc chạy trên trình duyệt không có `?ws=` | Dữ liệu mẫu như Figma (Minh Anh, Kraken, BS2048...) |

60 khung Figma vẫn xem được ở `#gallery`; mở thẳng theo số khung bằng `#f05`, `#f24`, `#f57`…
Các khung "trạng thái" (bắn trúng, hết giờ, mất kết nối...) luôn dùng dữ liệu mẫu. Ở chế độ chơi thật,
các trạng thái đó hiện ra trên chính màn `battle2` / `ai-battle` khi server gửi sự kiện tương ứng.

Luồng chơi thật:

```
login / register -> home2 -> players (Thách đấu) -> challenge-sent
                          -> challenges (Lời mời đến: Chấp nhận) ----------┐
                          -> ai-difficulty -> ai-setup -> ai-battle        │
MATCH_START -> match-found -> setup2-empty -> (MATCH_BEGIN) -> battle2 <---┘
MATCH_END   -> victory-saved / defeat2 / surrender-result / ai-result
            -> rematch-wait | home2 | replay2-start
history2 -> replay2-start · global-ranking · profile2 · settings (Đăng xuất)
```

## Cấu trúc

```
electron/
  main.cjs            cửa sổ 1440×1000 + cầu nối IPC net:send / net:message / net:status
  preload.cjs         window.battleship = { send, getStatus, onMessage, onStatus }
  net/cNetClient.cjs  chạy netc/bin/bsnet, ghi bản tin vào stdin, đọc stdout theo từng dòng
netc/                 phần mạng viết bằng C (bsnet <host> <port>)
  src/main.c          vòng select() trên stdin + socket: PING 5s, quá 15s im lặng thì ngắt,
                      tự kết nối lại 1s -> 10s, giữ session_id và tự gửi AUTH_RESUME
  src/conn.c          socket không chặn, connect không chặn, bộ đệm, 4 byte độ dài + JSON
  Makefile            make -> bin/bsnet (npm run dev / npm start tự gọi)
scripts/
  framing.cjs         4 byte độ dài + JSON (cho các script kiểm thử)
  netc-test.cjs       kiểm thử bsnet: PING, cắt kết nối, AUTH_RESUME, rút dây
  mock-server.cjs     server giả lập đúng docs/protocol.md (+ bot kraken)
  mock-flow-test.cjs  36 bài kiểm thử luồng chơi
  net-smoke-test.cjs  15 bài kiểm thử tầng truyền dòng
src/renderer/
  net/bridge.ts       chọn cầu nối: Electron hoặc WebSocket (dev)
  net/protocol.ts     tên bản tin, kiểu dữ liệu, request() chờ phản hồi theo req_id, errorText()
  net/session.ts      store Zustand: user, sảnh, lời mời, trận đấu, lịch sử... + các hành động
  net/convert.ts      Fleet giao diện <-> mảng tàu trên đường truyền, mã trận, ngày giờ
  routes.tsx          bảng định tuyến: số khung Figma, thanh điều hướng, cờ live
  screens/            từng màn hình (các màn live nhận prop `live`)
  components/         TopBar, Board, Ship, ConfirmDialog, NetToast (thông báo + dải mất kết nối)...
  game/               luật đặt tàu, mô phỏng trận (chỉ dùng khi xem thiết kế), kịch bản phát lại
  styles/tokens.css   màu, bo góc, bóng đổ lấy từ Figma
```

Font Baloo 2 và Nunito đóng gói qua `@fontsource`, chạy offline.
Cửa sổ nhỏ hơn 1440px sẽ thu nhỏ toàn khung theo chiều ngang để giữ đúng tỉ lệ thiết kế.
