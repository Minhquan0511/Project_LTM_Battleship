# Giao thức Battleship Online

> Bản nháp, cả nhóm cùng hoàn thiện. Mỗi khi thêm hoặc sửa bản tin, cập nhật đồng thời:
> `server/src/core/dispatcher.c`, `client/src/api/protocol.js` và tài liệu này.

## 1. Tầng truyền dòng

Kết nối TCP, mỗi bản tin gồm:

```
+-------------------------------+----------------------------+
| 4 byte độ dài N (big-endian)  | N byte JSON (UTF-8)        |
+-------------------------------+----------------------------+
```

- Giới hạn: `1 ≤ N ≤ 65536`. Ngoài khoảng này server gửi lỗi `MESSAGE_TOO_LARGE` rồi đóng kết nối.
- Hai bên đều gom dữ liệu vào bộ đệm và chỉ xử lí khi đã đủ N byte. Nhờ vậy xử lí được cả bản tin bị chia nhỏ lẫn nhiều bản tin dính liền.
- Server ghi dữ liệu qua bộ đệm riêng của từng client: `send()` gửi thiếu thì phần còn lại được gửi tiếp khi `select()` báo socket ghi được.

## 2. Khung bản tin

| Loại | Dạng |
|---|---|
| Yêu cầu (client → server) | `{"type": "GAME_FIRE", "req_id": 7, "data": {...}}` |
| Phản hồi thành công | `{"type": "GAME_FIRE", "req_id": 7, "ok": true, "data": {...}}` |
| Phản hồi lỗi | `{"type": "GAME_FIRE", "req_id": 7, "ok": false, "error": {"code": "NOT_YOUR_TURN", "message": "..."}}` |
| Sự kiện (server → client) | `{"type": "FIRE_RESULT", "data": {...}}` (không có `req_id`) |

`req_id` do client tự tăng. Server trả lại đúng `req_id` để client ghép phản hồi với yêu cầu.

### Lỗi chung

| Mã | Khi nào |
|---|---|
| `BAD_JSON` | JSON sai định dạng |
| `MISSING_TYPE` | thiếu trường `type` |
| `UNKNOWN_TYPE` | `type` không tồn tại |
| `NOT_LOGGED_IN` | bản tin cần đăng nhập |
| `INVALID_STATE` | trạng thái hiện tại không cho phép thao tác này |
| `MESSAGE_TOO_LARGE` | độ dài bản tin không hợp lệ (server đóng kết nối) |
| `NOT_IMPLEMENTED` | chưa cài đặt (chỉ dùng trong lúc phát triển) |

## 3. Máy trạng thái người chơi

```
                 AUTH_LOGIN
   OFFLINE  ───────────────►  ONLINE  ◄──────────────────────────┐
      ▲                       │    │                             │
      │ AUTH_LOGOUT /         │    │ CHALLENGE_SEND               │ MATCH_END
      │ mất kết nối ở sảnh    │    ▼                             │
      │                       │  CHALLENGING ──huỷ/từ chối──► ONLINE
      │                       │    │ được chấp nhận
      │                       ▼    ▼                             │
      │                   PLACING_SHIPS ──cả hai sẵn sàng──► IN_GAME
      │                                                       │   ▲
      │                                          mất kết nối  │   │ AUTH_RESUME
      │                                                       ▼   │
      └───────── quá reconnect_wait_sec ───────── DISCONNECTED_IN_GAME
```

TODO: ghi rõ những bản tin nào được phép ở mỗi trạng thái.

## 4. Danh sách bản tin

### 4.1 Hệ thống

| Bản tin | Dữ liệu gửi | Phản hồi `data` | Lỗi |
|---|---|---|---|
| `PING` | – | type `PONG`, `{server_time}` | – |
| `ECHO` | bất kì | trả lại nguyên `data` | – |

### 4.2 Tài khoản và phiên (Quân, `AUTH_RESUME`: Trâm)

| Bản tin | Dữ liệu gửi | Phản hồi `data` | Lỗi |
|---|---|---|---|
| `AUTH_REGISTER` | `username, password, confirm_password` | `{user_id}` | `USERNAME_EXISTS`, `INVALID_ACCOUNT_DATA` |
| `AUTH_LOGIN` | `username, password` | `{session_id, user_id, username, elo}` | `INVALID_CREDENTIALS`, `ALREADY_LOGGED_IN` |
| `AUTH_LOGOUT` | – | `{}` | – |
| `AUTH_RESUME` | `session_id` | `{user_id, username, elo, state}`, sau đó là `MATCH_SYNC` nếu đang trong trận | `INVALID_SESSION` |
| `ACCOUNT_GET_PROFILE` | – | `{username, elo, wins, losses}` | – |

### 4.3 Sảnh chờ (Quân)

| Bản tin | Dữ liệu gửi | Phản hồi `data` | Lỗi |
|---|---|---|---|
| `LOBBY_LIST` | – | `{players: [{user_id, username, elo, state}]}` | – |
| `CHALLENGE_SEND` | `to_user_id` | `{challenge_id}` | `PLAYER_NOT_AVAILABLE`, `DUPLICATE_CHALLENGE` |
| `CHALLENGE_CANCEL` | `challenge_id` | `{}` | `CHALLENGE_NOT_FOUND` |
| `CHALLENGE_ACCEPT` | `challenge_id` | `{}`, sau đó cả hai nhận `MATCH_START` | `CHALLENGE_NOT_FOUND`, `PLAYER_NOT_AVAILABLE` |
| `CHALLENGE_DECLINE` | `challenge_id` | `{}` | `CHALLENGE_NOT_FOUND` |
| `AI_MATCH_CREATE` | `difficulty: EASY/MEDIUM/HARD` | `{}`, sau đó là `MATCH_START` | `INVALID_STATE` |
| `LEADERBOARD_GET` | `limit` | `{players: [{user_id, username, elo, wins, losses}]}` | – |

### 4.4 Trận đấu (Trâm)

| Bản tin | Dữ liệu gửi | Phản hồi `data` | Lỗi |
|---|---|---|---|
| `MATCH_PLACE_SHIPS` | `match_id, ships: [{length, row, col, dir: "H"/"V"}]` | `{}` | `SHIP_OUT_OF_BOARD`, `SHIP_OVERLAP`, `WRONG_FLEET`, `NOT_IN_MATCH` |
| `GAME_FIRE` | `match_id, move_no, row, col` | `{}` (kết quả đi qua sự kiện `FIRE_RESULT`) | `NOT_YOUR_TURN`, `OUT_OF_BOARD`, `CELL_ALREADY_SHOT`, `WRONG_MOVE_NO` |
| `MATCH_SURRENDER` | `match_id` | `{}`, sau đó là `MATCH_END` | `NOT_IN_MATCH` |
| `REMATCH_SEND` | `match_id` | `{}` | `OPPONENT_LEFT` |
| `REMATCH_ACCEPT` / `REMATCH_DECLINE` | `match_id` | `{}` | – |
| `HISTORY_LIST` | – | `{matches: [{match_id, opponent_name, winner_id, reason, ended_at}]}` | – |
| `HISTORY_GET` | `match_id` | `{player_a_id, player_a_name, player_b_name, ships_a, ships_b, moves: [{move_no, shooter_id, row, col, result}]}` | `MATCH_NOT_FOUND` |

Đội hình: 5 tàu có độ dài 5, 4, 3, 3, 2. Toạ độ `row` và `col` tính từ 0 đến 9.

TODO (nhóm chốt): trúng thì được bắn tiếp hay đổi lượt?

### 4.5 Sự kiện server đẩy

| Sự kiện | `data` |
|---|---|
| `LOBBY_UPDATE` | `{players: [...]}` |
| `CHALLENGE_RECEIVED` | `{challenge_id, from_user_id, from_username, from_elo}` |
| `CHALLENGE_CANCELLED` | `{challenge_id}` |
| `MATCH_START` | `{match_id, opponent: {user_id, username, elo}}`, chuyển sang bố trí tàu |
| `MATCH_BEGIN` | `{match_id, first_turn_user_id, turn_remaining_ms}` |
| `FIRE_RESULT` | `{match_id, move_no, shooter_id, row, col, result: MISS/HIT/SUNK, sunk_ship?, next_turn_user_id, turn_remaining_ms}` |
| `TURN_TIMEOUT` | `{match_id, timed_out_user_id, next_turn_user_id, turn_remaining_ms}` |
| `OPPONENT_DISCONNECTED` | `{match_id, reconnect_wait_sec}` |
| `OPPONENT_RECONNECTED` | `{match_id}` |
| `MATCH_SYNC` | `{match_id, opponent, my_ships, my_board_shots, enemy_shots, enemy_sunk_ships, move_no, next_turn_user_id, turn_remaining_ms}`. Tuyệt đối **không** chứa tàu đối thủ chưa chìm. |
| `MATCH_END` | `{match_id, winner_id, loser_id, reason, elo_change: {"<user_id>": delta}}` |
| `REMATCH_RECEIVED` | `{match_id, from_user_id}` |
| `SESSION_KICKED` | `{}` |

`reason` trong `MATCH_END` nhận một trong các giá trị: `ALL_SHIPS_SUNK`, `SURRENDER`, `RECONNECT_TIMEOUT`, `TURN_TIMEOUT_LIMIT`.
