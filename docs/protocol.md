# Giao thức Battleship Online

> Khi thêm hoặc sửa bản tin, cập nhật đồng thời:
> `server/src/core/dispatcher.c` · `client/src/renderer/net/protocol.ts` · `client/scripts/mock-server.cjs` · tài liệu này.
>
> `client/scripts/mock-server.cjs` là bản cài đặt mẫu chạy đúng tài liệu này (viết bằng Node).
> Khi viết handler C, đọc hàm tương ứng trong file đó để xem luồng xử lí.
> Kiểm tra server C bằng `npm run test:net` (15 bài, tầng truyền dòng) và `npm run test:mock` (43 bài, cả luồng chơi).

## 1. Tầng truyền dòng

Kết nối TCP, mỗi bản tin gồm:

```
+-------------------------------+----------------------------+
| 4 byte độ dài N (big-endian)  | N byte JSON (UTF-8)        |
+-------------------------------+----------------------------+
```

- Giới hạn: `1 ≤ N ≤ 65536`. Ngoài khoảng này server gửi lỗi `MESSAGE_TOO_LARGE` rồi đóng kết nối.
- Hai bên đều gom dữ liệu vào bộ đệm và chỉ xử lí khi đã đủ N byte, nên xử lí được cả bản tin bị chia nhỏ lẫn nhiều bản tin dính liền.
- Server ghi dữ liệu qua bộ đệm riêng của từng client: `send()` gửi thiếu thì phần còn lại được gửi tiếp khi `select()` báo socket ghi được.
- Client (chương trình mạng `bsnet`) gửi `PING` mỗi 5 giây. Server có thể đóng kết nối nếu quá `ping_timeout_sec` không nhận được gì.

## 2. Khung bản tin

| Loại | Dạng |
|---|---|
| Yêu cầu (client → server) | `{"type": "GAME_FIRE", "req_id": 7, "data": {...}}` |
| Phản hồi thành công | `{"type": "GAME_FIRE", "req_id": 7, "ok": true, "data": {...}}` |
| Phản hồi lỗi | `{"type": "GAME_FIRE", "req_id": 7, "ok": false, "error": {"code": "NOT_YOUR_TURN", "message": "..."}}` |
| Sự kiện (server → client) | `{"type": "FIRE_RESULT", "data": {...}}` (không có `req_id`) |

- `req_id` do client tự tăng. Server trả lại đúng `req_id` đó để client ghép phản hồi với yêu cầu.
- Khi một yêu cầu vừa có phản hồi vừa sinh sự kiện (ví dụ `GAME_FIRE` sinh `FIRE_RESULT`), server gửi **phản hồi trước, sự kiện sau**.
- Riêng `PING` được trả lời bằng `type: "PONG"`.

### Lỗi chung

| Mã | Khi nào |
|---|---|
| `BAD_JSON` | JSON sai định dạng |
| `MISSING_TYPE` | thiếu trường `type` |
| `UNKNOWN_TYPE` | `type` không tồn tại |
| `NOT_LOGGED_IN` | bản tin cần đăng nhập |
| `INVALID_STATE` | trạng thái hiện tại không cho phép thao tác này |
| `MESSAGE_TOO_LARGE` | độ dài bản tin không hợp lệ (server đóng kết nối) |
| `NOT_IMPLEMENTED` | chưa cài đặt (chỉ dùng khi đang phát triển) |

## 3. Máy trạng thái người chơi

```
                 AUTH_LOGIN
   OFFLINE  ───────────────►  ONLINE  ◄──────────────────────────┐
      ▲                       │    │                             │
      │ AUTH_LOGOUT /         │    │ CHALLENGE_SEND               │ MATCH_END
      │ hết thời gian chờ     │    ▼                             │
      │                       │  CHALLENGING ──huỷ/bị từ chối──► ONLINE
      │                       │    │ được chấp nhận
      │                       ▼    ▼                             │
      │                   PLACING_SHIPS ──cả hai sẵn sàng──► IN_GAME
      │                                                       │   ▲
      │                                          mất kết nối  │   │ AUTH_RESUME
      │                                                       ▼   │
      └───────── quá reconnect_wait_sec ───────── DISCONNECTED_IN_GAME
```

- Chỉ người ở trạng thái `ONLINE` mới nhận được lời thách đấu.
- `MATCH_FIND`: `ONLINE` → `IN_QUEUE`, huỷ các lời mời đang có. Ghép được thì sang `PLACING_SHIPS`; `MATCH_FIND_CANCEL` thì về `ONLINE`.
- Mất kết nối khi đang ở sảnh: huỷ lời mời ngay, nhưng giữ phiên thêm một lúc để `AUTH_RESUME` vẫn dùng được.
- Mất kết nối giữa trận (`PLACING_SHIPS`, `IN_GAME`): giữ trận, dừng đồng hồ lượt và đồng hồ trận, báo `OPPONENT_DISCONNECTED` cho đối thủ. Quá `reconnect_wait_sec` thì người mất kết nối bị xử thua (`RECONNECT_TIMEOUT`).

## 4. Luật chơi (nhóm đã chốt theo mock server)

- Bàn 10×10, toạ độ `row` và `col` tính từ 0. Đội hình 5 tàu dài 5, 4, 3, 3, 2 (không theo thứ tự). Tàu không được ra ngoài bàn cờ hoặc chồng lên nhau, được phép nằm sát nhau.
- Người đi trước được chọn ngẫu nhiên khi cả hai đã xếp tàu xong.
- **Mỗi phát bắn hợp lệ đều đổi lượt**, kể cả khi bắn trúng. Phát bắn bị từ chối thì không đổi lượt.
- Mỗi lượt 30 giây. Hết giờ thì chuyển lượt (`TURN_TIMEOUT`). Quá giờ 3 lần liên tiếp thì thua (`TURN_TIMEOUT_LIMIT`).
- ELO: K = 32, điểm không xuống dưới 0. Trận với máy không tính ELO và không tính vào số trận thắng/thua.

## 5. Danh sách bản tin

### 5.1 Hệ thống

| Bản tin | `data` gửi | Phản hồi `data` | Lỗi |
|---|---|---|---|
| `PING` | – | type `PONG`, `{server_time}` | – |
| `ECHO` | bất kì | trả lại nguyên `data` | – |

### 5.2 Tài khoản và phiên (Quân)

| Bản tin | `data` gửi | Phản hồi `data` | Lỗi |
|---|---|---|---|
| `AUTH_REGISTER` | `username, password, confirm_password` | `{user_id}` | `USERNAME_EXISTS`, `INVALID_ACCOUNT_DATA` |
| `AUTH_LOGIN` | `username, password` | `{session_id, user_id, username, elo}`. Nếu tài khoản đã có phiên thì thiết bị mới nhận luôn phiên đó (`session_id` mới, có thêm `state`, đang trong trận thì gửi tiếp `MATCH_SYNC`), thiết bị cũ nhận `SESSION_KICKED` | `INVALID_CREDENTIALS` |
| `AUTH_LOGOUT` | – | `{}` (đang trong trận thì giữ trận chờ đăng nhập lại, như mất kết nối) | – |
| `AUTH_RESUME` | `session_id` | `{user_id, username, elo, state}`, sau đó là `MATCH_SYNC` nếu `state` là `IN_GAME` hoặc `PLACING_SHIPS` | `INVALID_SESSION` |
| `ACCOUNT_GET_PROFILE` | – | `{user_id, username, elo, wins, losses, rank}` | – |

Quy tắc tài khoản: tên 3–31 kí tự gồm chữ, số hoặc `_`; mật khẩu 6–128 kí tự và phải khớp `confirm_password`. Mật khẩu được băm PBKDF2-HMAC-SHA256 (salt 16 byte, 100.000 vòng lặp).

`AUTH_LOGIN` khi tài khoản đã có phiên **không còn socket** (mất mạng, chưa hết hạn) thì gắn socket mới vào phiên đó, coi như kết nối lại.

### 5.3 Sảnh chờ (Quân)

| Bản tin | `data` gửi | Phản hồi `data` | Lỗi |
|---|---|---|---|
| `LOBBY_LIST` | – | `{players: [{user_id, username, elo, state}]}` | – |
| `CHALLENGE_SEND` | `to_user_id` | `{challenge_id}` | `PLAYER_NOT_AVAILABLE`, `DUPLICATE_CHALLENGE`, `INVALID_STATE` |
| `CHALLENGE_CANCEL` | `challenge_id` | `{}` | `CHALLENGE_NOT_FOUND` |
| `CHALLENGE_ACCEPT` | `challenge_id` | `{}`, sau đó cả hai nhận `MATCH_START` | `CHALLENGE_NOT_FOUND`, `PLAYER_NOT_AVAILABLE` |
| `CHALLENGE_DECLINE` | `challenge_id` | `{}` (người gửi nhận `CHALLENGE_CANCELLED` với `reason: "DECLINED"`) | `CHALLENGE_NOT_FOUND` |
| `MATCH_FIND` | – | `{}`, vào hàng chờ (`IN_QUEUE`). Có hai người cùng chờ thì cả hai nhận `MATCH_START` ngay, không cần chấp nhận | `INVALID_STATE` |
| `MATCH_FIND_CANCEL` | – | `{}`, rời hàng chờ. Đã được ghép trận thì bỏ qua | – |
| `AI_MATCH_CREATE` | `difficulty: "EASY" \| "MEDIUM" \| "HARD"` | `{}`, sau đó là `MATCH_START` | `INVALID_STATE` |
| `LEADERBOARD_GET` | `limit` | `{players: [{rank, user_id, username, elo, wins, losses}], me: {...cùng dạng}}` | – |

### 5.4 Trận đấu (Trâm · kết nối lại, hết giờ lượt và `MATCH_SYNC`: Quân)

| Bản tin | `data` gửi | Phản hồi `data` | Lỗi |
|---|---|---|---|
| `MATCH_PLACE_SHIPS` | `match_id, ships: [{length, row, col, dir: "H" \| "V"}]` | `{}`. Cả hai xếp xong thì gửi `MATCH_BEGIN` | `SHIP_OUT_OF_BOARD`, `SHIP_OVERLAP`, `WRONG_FLEET`, `NOT_IN_MATCH`, `INVALID_STATE` |
| `GAME_FIRE` | `match_id, move_no, row, col` | `{}`, sau đó cả hai nhận `FIRE_RESULT` | `NOT_YOUR_TURN`, `OUT_OF_BOARD`, `CELL_ALREADY_SHOT`, `WRONG_MOVE_NO`, `NOT_IN_MATCH`, `INVALID_STATE` (trận đang tạm dừng) |
| `MATCH_SURRENDER` | `match_id` | `{}`, sau đó là `MATCH_END` | `NOT_IN_MATCH` |
| `REMATCH_SEND` | `match_id` (trận vừa kết thúc) | `{}`. Đối thủ nhận `REMATCH_RECEIVED` | `MATCH_NOT_FOUND`, `OPPONENT_LEFT` |
| `REMATCH_ACCEPT` | `match_id` | `{}`, sau đó cả hai nhận `MATCH_START` | `MATCH_NOT_FOUND`, `OPPONENT_LEFT` |
| `REMATCH_DECLINE` | `match_id` | `{}`. Người đã xin nhận `REMATCH_CANCELLED` (`DECLINED`) | – |
| `REMATCH_CANCEL` | `match_id` | `{}`. Người xin tự huỷ; đối thủ nhận `REMATCH_CANCELLED` (`CANCELLED`) | – |
| `HISTORY_LIST` | – | `{matches: [{match_id, opponent_name, is_ai, winner_id, reason, started_at, ended_at, elo_change}]}` (mới nhất trước, `elo_change` là của người hỏi) | – |
| `HISTORY_GET` | `match_id` | xem bên dưới | `MATCH_NOT_FOUND` |

`move_no` của `GAME_FIRE` phải bằng số nước đã đi cộng 1, để chống gửi trùng.

Phản hồi `HISTORY_GET` (dùng cho màn xem lại):

```jsonc
{
  "match_id": 12, "is_ai": false,
  "player_a_id": 3, "player_b_id": 5,            // player_b_id = null nếu đấu với máy
  "player_a_name": "tram", "player_b_name": "quan",
  "ships_a": [{"length":5,"row":0,"col":0,"dir":"H"}, ...],
  "ships_b": [...],
  "moves": [{"move_no":1,"shooter_id":3,"row":4,"col":7,"result":"MISS"}, ...],   // shooter_id = null là máy bắn
  "winner_id": 3, "reason": "ALL_SHIPS_SUNK",
  "started_at": 1796269500, "ended_at": 1796270088,   // giây Unix
  "elo_change_a": 16, "elo_change_b": -16
}
```

### 5.5 Sự kiện server đẩy

| Sự kiện | `data` |
|---|---|
| `LOBBY_UPDATE` | `{players: [...]}` (giống `LOBBY_LIST`), gửi mỗi khi có người vào/ra hoặc đổi trạng thái |
| `CHALLENGE_RECEIVED` | `{challenge_id, from_user_id, from_username, from_elo}` |
| `CHALLENGE_CANCELLED` | `{challenge_id, reason}`. `reason`: `CANCELLED` (người gửi huỷ), `DECLINED` (bị từ chối), `BUSY` (một bên vừa vào trận khác), `LEFT` (một bên rời sảnh) |
| `MATCH_START` | `{match_id, opponent: {user_id, username, elo}, is_ai, ai_level}`. Với máy: `opponent.user_id = null`. Chuyển sang xếp tàu |
| `MATCH_BEGIN` | `{match_id, first_turn_user_id, turn_remaining_ms}` |
| `FIRE_RESULT` | `{match_id, move_no, shooter_id, row, col, result: "MISS" \| "HIT" \| "SUNK", sunk_ship?, next_turn_user_id, turn_remaining_ms}`. `sunk_ship` có dạng `{length,row,col,dir}`, chỉ có khi `SUNK`. `next_turn_user_id = null` nếu trận vừa kết thúc hoặc là lượt máy |
| `TURN_TIMEOUT` | `{match_id, timed_out_user_id, next_turn_user_id, turn_remaining_ms}` |
| `OPPONENT_DISCONNECTED` | `{match_id, reconnect_wait_sec, turn_remaining_ms, elapsed_ms}`. Hai đồng hồ dừng ở các giá trị này |
| `OPPONENT_RECONNECTED` | `{match_id, turn_remaining_ms, elapsed_ms}`. Đồng hồ chạy tiếp từ các giá trị này |
| `MATCH_SYNC` | xem bên dưới |
| `MATCH_END` | `{match_id, winner_id, loser_id, reason, saved, elo_change: {"<user_id>": delta}}`. `reason`: `ALL_SHIPS_SUNK`, `SURRENDER`, `RECONNECT_TIMEOUT`, `TURN_TIMEOUT_LIMIT`. `saved = false` khi lưu database lỗi: khi đó mọi `delta` là 0, ELO không đổi |
| `REMATCH_RECEIVED` | `{match_id, from_user_id, from_username, from_elo}` |
| `REMATCH_CANCELLED` | `{match_id, reason}`: lời xin đấu lại không còn. `reason`: `DECLINED` (bị từ chối), `CANCELLED` (người xin huỷ), `OPPONENT_BUSY` (người kia đã vào trận khác), `OPPONENT_LEFT` (người kia đăng xuất hoặc mất kết nối ở sảnh) |
| `SESSION_KICKED` | `{}`. Tài khoản vừa đăng nhập ở thiết bị khác; kết nối vẫn mở nhưng coi như chưa đăng nhập |

`MATCH_SYNC` gửi cho người vừa kết nối lại. Tuyệt đối **không** chứa tàu đối thủ chưa chìm.

```jsonc
{
  "match_id": 12, "is_ai": false, "ai_level": null,
  "opponent": {"user_id": 5, "username": "quan", "elo": 1016},
  "phase": "PLAYING",                // hoặc "PLACING"
  "placed": true,                    // mình đã gửi bố trí chưa
  "my_ships": [{"length":5,"row":0,"col":0,"dir":"H"}, ...],
  "shots_on_me":    [{"row":3,"col":4,"result":"HIT"}, ...],    // đối thủ đã bắn vào bàn mình
  "shots_on_enemy": [{"row":1,"col":1,"result":"MISS"}, ...],   // mình đã bắn vào bàn đối thủ
  "enemy_sunk_ships": [{"length":2,"row":8,"col":0,"dir":"H"}],
  "move_no": 14, "next_turn_user_id": 3, "turn_remaining_ms": 21000,
  "opponent_online": true,
  "opponent_wait_ms": 0,             // > 0: đối thủ cũng đang rớt mạng, còn chờ họ bấy lâu
  "elapsed_ms": 412000               // thời gian đã đấu, không tính lúc xếp tàu và lúc tạm dừng
}
```
