# Battleship Online

Bài tập lớn môn Lập trình mạng, nhóm 9: Nguyễn Minh Quân (20235814), Đào Bảo Trâm (20235848).

- **Server:** C, POSIX socket, một luồng, I/O multiplexing bằng `select()`, dữ liệu trong SQLite.
- **Client:** app desktop React + Tailwind chạy trong Electron. Process main của Electron giữ kết nối TCP.
- **Giao thức:** 4 byte độ dài + JSON, xem [`docs/protocol.md`](docs/protocol.md).

## Cấu trúc

```
server/                  server C
  include/               file .h
  src/main.c             vòng select()
  src/net/               conn.c (bảng client, đọc/ghi), framing.c (tách bản tin)
  src/core/              dispatcher.c, reply.c, session.c, timers.c
  src/handlers/          auth.c, lobby.c (Quân) · match.c (Trâm)
  src/game/              board.c, rules.c (Trâm) · ai.c (Quân): logic thuần
  src/db/                db.c, user_repo.c (Quân), match_repo.c (Trâm)
  src/util/              config.c, log.c, elo.c, crypto.c
  sql/schema.sql         bảng Users, Matches, Moves
  tests/test_board.c     unit test cho game/
  tests/test_client.c    client dòng lệnh để test server
client/
  electron/main.cjs      tạo cửa sổ, cầu nối IPC
  electron/preload.cjs   chỉ đưa window.battleship.{send,onMessage,onStatus,getStatus} sang React
  electron/net/          framing.cjs, tcpClient.cjs (PING, tự kết nối lại, AUTH_RESUME)
  src/api/protocol.js    tên bản tin, request() chờ phản hồi theo req_id
  src/store/gameStore.js Zustand: mọi bản tin server -> state
  src/game/fleet.js      đội tàu, kiểm tra đặt tàu phía client
  src/screens/           9 màn hình
  src/components/        Board, ShipPicker, TurnTimer, InviteList, StatusBar, Toast
  scripts/net-smoke-test.cjs  test giao thức với server thật
docs/protocol.md
```

Các chỗ còn phải làm đều có ghi chú `TODO(Quân)` hoặc `TODO(Trâm)`. Tìm nhanh bằng `grep -rn "TODO(Trâm" server client/src client/electron`.

## Chạy server (Linux / WSL)

```bash
sudo apt install build-essential libsqlite3-dev libssl-dev
cd server
make            # bin/server, bin/test_client
make run        # chạy với server.conf (cổng 5500)
make test       # unit test game/ (sẽ FAIL cho tới khi cài xong board.c, rules.c)
```

Test bằng tay:

```bash
./bin/test_client 127.0.0.1 5500
{"type":"PING","req_id":1}
{"type":"ECHO","req_id":2,"data":{"hello":"world"}}
```

## Chạy client

Cần Node.js 20 trở lên.

```bash
cd client
npm install
npm run dev        # Vite + Electron, có hot reload
npm run test:net   # kiểm tra giao thức với server đang chạy (7 bài test)
npm start          # build rồi chạy bản production
```

Server ở máy khác:

```bash
BATTLESHIP_HOST=192.168.1.10 BATTLESHIP_PORT=5500 npm run dev
```

Trên Windows PowerShell: `$env:BATTLESHIP_HOST="192.168.1.10"; npm run dev`

Nút **Test ECHO** trên thanh trạng thái gửi `ECHO` tới server để kiểm tra đường truyền React → Electron → TCP → server C và chiều ngược lại.

## Trạng thái hiện tại

| Phần | Trạng thái |
|---|---|
| Vòng `select()`, accept, đọc/ghi không chặn, bộ đệm ghi | Xong |
| Tách bản tin (chia nhỏ, dính liền, giới hạn kích thước, JSON sai) | Xong, đã test |
| Dispatcher, bảng route, kiểm tra đăng nhập | Xong, các handler đang trả `NOT_IMPLEMENTED` |
| Log ra `server.log`, đọc `server.conf`, tạo bảng SQLite | Xong |
| Electron: TCP, PING, tự kết nối lại, giữ session_id + AUTH_RESUME | Xong, đã test kết nối lại |
| React: đăng nhập, đăng kí, sảnh, bố trí tàu, chơi, kết quả, xếp hạng, lịch sử, replay | Đã có giao diện, chờ server cài handler |
| Logic game, handler, DB repo, ELO, AI, timers | TODO |
