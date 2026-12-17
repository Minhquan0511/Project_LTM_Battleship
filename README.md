# Battleship Online

Bài tập lớn môn Lập trình mạng, nhóm 9: Nguyễn Minh Quân (20235814), Đào Bảo Trâm (20235848).

- **Server:** C, POSIX socket, một luồng, I/O multiplexing bằng `select()`, dữ liệu trong SQLite.
- **Client:** app desktop React + TypeScript chạy trong Electron, giao diện dựng từ Figma "V1.0". Process main của Electron giữ kết nối TCP.
- **Giao thức:** 4 byte độ dài + JSON, xem [`docs/protocol.md`](docs/protocol.md).

## Cấu trúc

```
server/                     server C
  include/                  file .h
  src/main.c                vòng select()
  src/net/                  conn.c (bảng client, đọc/ghi), framing.c (tách bản tin)
  src/core/                 dispatcher.c, reply.c, session.c, timers.c
  src/handlers/             auth.c, lobby.c (Quân) · match.c (Trâm)
  src/game/                 board.c, rules.c (Trâm) · ai.c (Quân): logic thuần
  src/db/                   db.c, user_repo.c (Quân), match_repo.c (Trâm)
  src/util/                 config.c, log.c, elo.c, crypto.c
  sql/schema.sql            bảng Users, Matches, Moves
  tests/test_board.c        unit test cho game/
  tests/test_client.c       client dòng lệnh để test server
client/                     app Electron + React (xem client/README.md)
  electron/                 main.cjs, preload.cjs, net/ (TCP, PING, tự kết nối lại)
  src/renderer/net/         protocol.ts, session.ts (store), bridge.ts, convert.ts
  src/renderer/screens/     60 màn hình theo khung Figma
  scripts/mock-server.cjs   server giả lập đúng giao thức, có bot "kraken"
  scripts/mock-flow-test.cjs  36 bài kiểm thử cả luồng chơi qua TCP
  scripts/net-smoke-test.cjs  15 bài kiểm thử tầng truyền dòng
docs/protocol.md            đặc tả giao thức (bản tin, trường, mã lỗi, máy trạng thái, luật)
```

Các chỗ còn phải làm đều có ghi chú `TODO(Quân)` hoặc `TODO(Trâm)`. Tìm nhanh bằng `grep -rn "TODO(Trâm" server`.

### Phân công theo file (server C)

| Người làm | Mục | File |
|---|---|---|
| Nguyễn Minh Quân | 1, 2 | `src/main.c`, `src/net/conn.c`, `src/net/framing.c`, `src/core/dispatcher.c`, `src/core/reply.c`, `tests/test_client.c` |
| | 3, 4 | `src/handlers/auth.c` (trừ `AUTH_RESUME`), `src/core/session.c`, `src/util/crypto.c`, `src/db/user_repo.c` |
| | 5, 6, 7, 14, 18 | `src/handlers/lobby.c`, `src/util/elo.c`, `src/game/ai.c` |
| | 11 | `src/util/log.c` |
| Đào Bảo Trâm | 8, 9, 10, 15, 16 | `src/handlers/match.c`, `src/game/board.c`, `src/game/rules.c`, `tests/test_board.c` |
| | 12, 13 | `src/db/match_repo.c` |
| | 19 | `src/core/timers.c`, `AUTH_RESUME` trong `auth.c`, phần trong trận của `session_on_disconnect()` |
| | 17 | toàn bộ `client/` |
| Dùng chung | | `include/*.h`, `Makefile`, `server.conf`, `src/util/config.c`, `src/db/db.c`, `sql/schema.sql`, bảng `g_routes` trong `dispatcher.c` |

## Chạy server C (Linux / WSL)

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
npm run dev        # Vite + Electron, nối tới server ở 127.0.0.1:5500
```

Server C chưa có handler nào thì dùng mock server để chơi thử ngay:

```bash
cd client
npm run mock       # cửa sổ 1 (dừng server C trước, vì cùng cổng 5500)
npm run dev        # cửa sổ 2
```

Đăng kí tài khoản mới hoặc dùng `haidang` / `123456`, rồi thách đấu `kraken` (bot tự chơi) hoặc đấu với AI.
Chi tiết, chế độ xem thiết kế (`#gallery`) và cách làm giao diện trên trình duyệt: xem [`client/README.md`](client/README.md).

## Kiểm tra server C có khớp giao thức không

```bash
cd server && make run                 # cửa sổ 1
cd client && npm run test:net         # tầng truyền dòng: đạt 15/15 ngay bây giờ
cd client && npm run test:mock        # cả luồng chơi: mục tiêu 36/36 khi các handler cài xong
```

## Trạng thái hiện tại

| Phần | Trạng thái |
|---|---|
| Server: vòng `select()`, accept, đọc/ghi không chặn, bộ đệm ghi | Xong |
| Server: tách bản tin (chia nhỏ, dính liền, giới hạn kích thước, JSON sai) | Xong, `test:net` 15/15 |
| Server: dispatcher, bảng route, kiểm tra đăng nhập, log, config, tạo bảng SQLite | Xong; đăng kí, đăng nhập, đăng xuất, phiên đã cài (`make test-auth`), các handler khác đang trả `NOT_IMPLEMENTED` |
| Server: logic game, handler, DB repo, ELO, AI, timers | TODO |
| Client: Electron TCP, PING, tự kết nối lại, giữ session_id + AUTH_RESUME | Xong |
| Client: 60 màn hình Figma; các màn chính nối dữ liệu thật | Xong, đã chạy thử với mock server |
| Mock server + 36 bài kiểm thử luồng chơi | Xong, 36/36 |
