# Battleship Online

Bài tập lớn môn Thực hành Lập trình mạng (IT4062), nhóm 9.

| Thành viên | MSSV |
|---|---|
| Nguyễn Minh Quân | 20235814 |
| Đào Bảo Trâm | 20235848 |

## Tổng quan

- **Server:** C, POSIX socket, một luồng, I/O multiplexing bằng `select()`, socket không chặn, dữ liệu lưu trong SQLite.
- **Client:** app desktop Electron + React + TypeScript, giao diện dựng từ Figma. Toàn bộ phần mạng của client viết bằng C (`client/netc/`, chương trình `bsnet`): socket TCP, vòng `select()`, tách bản tin, PING, tự kết nối lại và khôi phục phiên. Electron chạy `bsnet` như tiến trình con và trao đổi JSON với nó qua stdin/stdout.
- **Giao thức:** mỗi bản tin gồm 4 byte độ dài (big-endian) + JSON `{type, req_id, data}`. Đặc tả đầy đủ: [`docs/protocol.md`](docs/protocol.md).
- **Luật chơi:** bàn 10×10, đội tàu 5-4-3-3-2. Mỗi phát bắn hợp lệ đều đổi lượt. Mỗi lượt 30 giây, quá giờ 3 lần liên tiếp thì thua. Rớt mạng giữa trận được chờ 60 giây để kết nối lại. ELO K = 32; đấu với máy không tính ELO.

```
giao diện (React) ─IPC─► Electron main ─stdin/stdout─► bsnet (C, select()) ──TCP──►  main.c: vòng select()
                               ├─ framing.c     tách bản tin theo 4 byte độ dài
                               ├─ dispatcher.c  đọc "type", gọi handler
                               │    ├─ auth.c    đăng kí, đăng nhập, khôi phục phiên
                               │    ├─ lobby.c   sảnh, thách đấu, xếp hạng, đấu với máy
                               │    └─ match.c   xếp tàu, bắn, kết thúc, đầu hàng, đấu lại, lịch sử
                               ├─ timers.c      hết giờ lượt, máy bắn, chờ kết nối lại
                               └─ SQLite        Users, Matches, Moves
```

## Cấu trúc thư mục

```
server/
  include/                  file .h
  src/main.c                vòng select()
  src/net/                  conn.c (bảng client, đọc/ghi), framing.c (tách bản tin)
  src/core/                 dispatcher.c, reply.c, session.c, timers.c
  src/handlers/             auth.c, lobby.c, match.c
  src/game/                 board.c, rules.c, ai.c   (logic thuần, không dính socket)
  src/db/                   db.c, user_repo.c, match_repo.c
  src/util/                 config.c, log.c, elo.c, crypto.c
  sql/schema.sql            bảng Users, Matches, Moves
  tests/                    test_board.c, test_match.c (+ fakes.c), test_auth.c, test_client.c
  server.conf               cổng, file DB, thời gian lượt, ELO...
client/
  netc/                     phần mạng của client bằng C: src/main.c (vòng select, PING, kết nối lại,
                            AUTH_RESUME), src/conn.c (socket không chặn, tách bản tin), Makefile
  electron/                 main.cjs, preload.cjs, net/cNetClient.cjs (chạy bsnet, chuyển JSON qua lại)
  src/renderer/net/         protocol.ts, session.ts (store), bridge.ts, convert.ts
  src/renderer/screens/     các màn hình theo khung Figma
  scripts/mock-server.cjs   server giả lập đúng giao thức, có bot "kraken"
  scripts/mock-flow-test.cjs  kiểm thử cả luồng chơi qua TCP
  scripts/net-smoke-test.cjs  kiểm thử tầng truyền dòng
bot-test/                   bot thử chịu tải server (Python)
docs/
  protocol.md               đặc tả giao thức: bản tin, trường, mã lỗi, máy trạng thái
  network.md                tầng mạng: select(), bộ đệm, tách bản tin
  auth.md                   đăng kí, đăng nhập, phiên
```

## Phân công

| Người làm | Mục | Nội dung | File |
|---|---|---|---|
| Nguyễn Minh Quân | 1, 2 | Truyền dòng, vào/ra socket | `src/main.c`, `src/net/conn.c`, `src/net/framing.c`, `src/core/dispatcher.c`, `src/core/reply.c`, `tests/test_client.c` |
| | 3, 4 | Tài khoản, đăng nhập, quản lí phiên | `src/handlers/auth.c` (trừ `AUTH_RESUME`, thuộc mục 19), `src/core/session.c`, `src/util/crypto.c`, `src/db/user_repo.c`, `tests/test_auth.c` |
| | 5, 6, 7 | Danh sách online, thách đấu | `src/handlers/lobby.c` |
| | 11 | Ghi log | `src/util/log.c` |
| | 14 | Tính ELO | `src/util/elo.c` |
| | 18 | Đấu với máy (chọn ô bắn, xếp tàu ngẫu nhiên) | `src/game/ai.c` |
| | 19 | Kết nối lại, giới hạn thời gian lượt | `src/core/timers.c`, `AUTH_RESUME` trong `auth.c`, nhánh trong trận của `session_on_disconnect()` |
| Đào Bảo Trâm | 8, 9, 10 | Chuyển nước đi, kiểm tra nước đi, xác định kết quả | `include/match.h`, `src/handlers/match.c`, `src/game/board.c`, `src/game/rules.c` |
| | 12, 13 | Lưu lịch sử, xem lại trận | `src/db/match_repo.c` |
| | 15, 16 | Đầu hàng, xin đấu lại | `src/handlers/match.c` |
| | 17 | Giao diện đồ hoạ và phần mạng của client bằng C (`bsnet`) | toàn bộ `client/`, gồm `client/netc/` |
| | | Kiểm thử | `tests/test_board.c`, `tests/test_match.c`, `tests/fakes.c` |
| Dùng chung | | | `include/*.h`, `Makefile`, `server.conf`, `src/util/config.c`, `src/db/db.c`, `sql/schema.sql`, bảng route trong `dispatcher.c` |

## Chạy server (Linux / WSL)

```bash
sudo apt install build-essential libsqlite3-dev libssl-dev
cd server
make            # build bin/server và bin/test_client
make run        # chạy với server.conf (cổng 5500)
make test-auth  # test phần Quân: tài khoản, phiên, xếp hạng, ELO, AI
```

Thử bằng tay với client dòng lệnh:

```bash
./bin/test_client 127.0.0.1 5500   # gõ tay lâu quá 15 giây sẽ bị ngắt: đặt ping_timeout_sec = 0 trong server.conf khi thử kiểu này
{"type":"PING","req_id":1}
{"type":"ECHO","req_id":2,"data":{"hello":"world"}}
```

Xem nguyên JSON từng gói tin server nhận và gửi (bỏ qua `PING` / `PONG`, mật khẩu và `session_id` thành `***`):

```bash
tail -f packets.log   # trong server/, tên file là packet_log_file trong server.conf
```

## Chạy client

Cần Node.js 20 trở lên và gcc + make (gói `build-essential`) để build phần mạng C.

```bash
cd client
npm install
npm run dev        # tự build netc (make), rồi chạy Vite + Electron, nối tới server ở 127.0.0.1:5500
```

Chơi thử giao diện mà không cần server C: dùng mock server (dừng server C trước, vì cùng cổng 5500).

```bash
cd client
npm run mock       # cửa sổ 1
npm run dev        # cửa sổ 2
```

Đăng kí tài khoản mới hoặc dùng `haidang` / `123456`, rồi thách đấu `kraken` (bot tự chơi) hoặc đấu với máy.
Chế độ xem thiết kế (`#gallery`) và cách chạy giao diện trên trình duyệt: [`client/README.md`](client/README.md).

## Kiểm thử

| Lệnh | Chạy ở | Kiểm tra gì |
|---|---|---|
| `make test` | `server/` | `board.c`, `rules.c`: bố trí tàu, bắn trượt / trúng / chìm, hết tàu |
| `make test_match` | `server/` | `match.c`, `match_repo.c`: cả trận, lưu, lịch sử, đấu lại, rớt mạng, hết giờ, đấu với máy (không cần mạng) |
| `make test-auth` | `server/` | `auth`, `session`, `user_repo`, `elo`, `ai`: mật khẩu, phiên, xếp hạng, ELO, AI 3 mức, xếp tàu ngẫu nhiên |
| `npm run test:net` | `client/`, khi server đang chạy | Tầng truyền dòng: tách bản tin, JSON sai, bản tin quá lớn, nhiều client cùng lúc |
| `npm run test:mock` | `client/`, khi server đang chạy | Cả luồng chơi qua TCP: đăng kí, đăng nhập, thách đấu, xếp tàu, bắn, kết thúc, lịch sử |
| `npm run test:netc` | `client/`, khi server đang chạy | Phần mạng C của client: PING, cắt kết nối giữa trận rồi tự nối lại + `AUTH_RESUME`, phát hiện "rút dây" sau 15 giây |

## Thử chịu tải bằng bot

`bot-test/` cho nhiều người chơi ảo vào server cùng lúc: đăng kí, đăng nhập, thách đấu, tìm trận, đấu với máy, bắn, đầu hàng, đấu lại, rớt mạng rồi vào lại, xem lịch sử. Cần Python 3.9 trở lên, không phải cài thêm thư viện.

1. Build server (macOS dùng lệnh ở dưới, Linux / WSL chỉ cần `make`):

   ```bash
   cd server
   O=$(brew --prefix openssl@3)
   make CC="gcc -D_DARWIN_C_SOURCE -DMSG_NOSIGNAL=0 -I$O/include -L$O/lib"
   ```

2. Chạy bot. Không cần mở server trước: bot tự mở một server riêng ở cổng 5700, với database và log trong thư mục tạm, nên không đụng dữ liệu thật.

   ```bash
   cd ../bot-test
   python3 chiu_tai.py ../server 10 20 0.5 1.5     # thử nhanh: 10 bot, 20 giây
   python3 chiu_tai.py ../server 100 60 0.5 1.5    # 100 bot, 60 giây
   python3 chiu_tai.py ../server 100 60 0 0.05     # 100 bot bắn gần như liên tục
   ```

   Thứ tự tham số: thư mục server, số bot, số giây, thời gian nghĩ ít nhất và nhiều nhất trước mỗi phát bắn. Tối đa 128 bot (`MAX_SESSIONS`).

3. Đọc kết quả in ra màn hình:

   | Dòng | Ý nghĩa |
   |---|---|
   | `server_con_song` | `true` là server không sập |
   | `ping_ms` | độ trễ (mili giây): `p50` là mức thường gặp, `p99` là gần như chậm nhất |
   | `dang_nhap_giay` | thời gian đăng kí và đăng nhập khi mọi người vào cùng lúc |
   | `cpu_tb`, `ram_max_mb` | CPU trung bình (% một nhân) và RAM cao nhất (MB) |
   | `database` | số trận, số nước đi đã lưu; `"loi": []` là dữ liệu khớp |
   | `loi` ở cuối | `{}` là không có lỗi nào |

| File | Việc |
|---|---|
| `bot.py` | một người chơi ảo, tự kiểm tra server trả lời đúng luật |
| `chiu_tai.py` | chạy nhiều bot cùng lúc, đo và in kết quả |
| `may_chu.py` | mở server riêng để thử, đọc CPU và RAM |
