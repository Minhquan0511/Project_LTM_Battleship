/*
 * match.c - Xử lí trận đấu: bố trí tàu, bắn, đầu hàng, tái đấu, lịch sử.
 *
 * Người làm: Đào Bảo Trâm (mục 8, 9, 10, 12, 13, 15, 16)
 *
 * File này CHỈ lo phần giao tiếp: đọc JSON, kiểm tra trạng thái người chơi,
 * gọi game/board.c + game/rules.c để áp dụng luật, rồi gửi kết quả.
 * Luật chơi thuần nằm trong game/ để test riêng được (tests/test_board.c).
 *
 * MATCH_PLACE_SHIPS {match_id, ships: [{length, row, col, dir: "H"|"V"}]}
 *   -> ok {}  |  lỗi SHIP_OUT_OF_BOARD, SHIP_OVERLAP, WRONG_FLEET, NOT_IN_MATCH
 *   Khi cả hai đã đặt xong: MATCH_BEGIN {match_id, first_turn_user_id, turn_remaining_ms}
 *
 * GAME_FIRE {match_id, move_no, row, col}
 *   -> FIRE_RESULT gửi CẢ HAI client:
 *      {match_id, move_no, shooter_id, row, col, result: "MISS"|"HIT"|"SUNK",
 *       sunk_ship?: {length,row,col,dir}, next_turn_user_id, turn_remaining_ms}
 *   |  lỗi NOT_YOUR_TURN, OUT_OF_BOARD, CELL_ALREADY_SHOT, WRONG_MOVE_NO
 *   Nước đi sai KHÔNG đổi lượt. Nước đi hợp lệ LUÔN đổi lượt (kể cả bắn trúng).
 *   Gửi phản hồi {} cho người bắn TRƯỚC, rồi mới gửi FIRE_RESULT cho cả hai.
 *
 * MATCH_SURRENDER {match_id}
 * REMATCH_SEND / REMATCH_ACCEPT / REMATCH_DECLINE {match_id}
 * HISTORY_LIST {}                -> ok {matches: [...]}
 * HISTORY_GET {match_id}         -> ok {ships_a, ships_b, moves: [...], ...}  (dùng cho replay)
 *
 * Định dạng đầy đủ của từng bản tin: docs/protocol.md
 * Cài đặt mẫu chạy được (Node): client/scripts/mock-server.cjs - xem ROUTES.GAME_FIRE, doFire(), endMatch()
 *
 * Kết thúc trận: MATCH_END {match_id, winner_id, loser_id, reason, elo_change}
 *   reason: ALL_SHIPS_SUNK | SURRENDER | RECONNECT_TIMEOUT | TURN_TIMEOUT_LIMIT
 */
#include "handlers.h"
#include "reply.h"
#include "board.h"
#include "rules.h"

/* TODO(Trâm): định nghĩa struct trận đấu, ví dụ:
 *
 * typedef struct {
 *     int match_id;
 *     int user_ids[2];
 *     board_t boards[2];       // boards[i] = bàn cờ của người i
 *     int ships_placed[2];
 *     int turn;                // 0 hoặc 1
 *     int move_no;             // số nước đã đi
 *     long long turn_deadline_ms;
 *     int timeouts[2];
 *     int is_ai;
 *     int result_saved;        // tránh lưu kết quả hai lần
 *     // danh sách nước đi để lưu vào bảng Moves khi kết thúc
 * } match_t;
 */

void handle_match_place_ships(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    /* TODO(Trâm - mục 9):
     *  1. đọc mảng "ships" -> ship_t[FLEET_SIZE]
     *  2. board_place_fleet(); lỗi -> reply_error(board_place_result_code(r))
     *  3. đánh dấu đã đặt; nếu cả hai xong -> gửi MATCH_BEGIN cho cả hai */
    reply_not_implemented(c, type, req_id);
}

void handle_game_fire(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    /* TODO(Trâm - mục 8, 9, 10):
     *  1. kiểm tra đúng trận, đúng lượt, move_no == match.move_no + 1
     *  2. rules_fire() trên bàn của đối thủ
     *  3. hợp lệ -> tăng move_no, lưu nước đi, gửi FIRE_RESULT cho CẢ HAI
     *  4. rules_all_sunk() -> kết thúc trận (MATCH_END, lưu DB)
     *     ngược lại -> đổi lượt (luật nhóm đã chốt: mỗi phát bắn đều đổi lượt) */
    reply_not_implemented(c, type, req_id);
}

void handle_match_surrender(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Trâm - mục 15) */
}

void handle_rematch_send(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Trâm - mục 16) */
}

void handle_rematch_accept(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Trâm - mục 16) */
}

void handle_rematch_decline(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Trâm - mục 16) */
}

void handle_history_list(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Trâm - mục 13) */
}

void handle_history_get(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Trâm - mục 13) */
}
