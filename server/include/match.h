/*
 * Trận đấu đang diễn ra (lưu trong bộ nhớ server).
 *
 *   match_create()   tạo trận, gửi MATCH_START, hai người xếp tàu (MATCH_PLACING)
 *   begin_match()    cả hai xếp xong, gửi MATCH_BEGIN và bắt đầu bắn (MATCH_PLAYING)
 *   end_match()      lưu SQLite, gửi MATCH_END, giải phóng ô trong bảng trận
 */
#ifndef MATCH_H
#define MATCH_H

#include "board.h"
#include "rules.h"
#include "util.h"

#define MAX_MATCHES 64                          /* số trận chạy cùng lúc tối đa   */
#define MAX_MOVES (2 * BOARD_SIZE * BOARD_SIZE) /* mỗi bên bắn tối đa 100 ô      */
#define AI_USER_ID 0                            /* user_ids[1] = 0 khi đấu với máy */
#define AI_THINK_MS 800                         /* máy "suy nghĩ" trước khi bắn   */

typedef enum {
    MATCH_FREE = 0, /* ô trống trong bảng trận  */
    MATCH_PLACING,  /* đang bố trí tàu          */
    MATCH_PLAYING,  /* đang bắn                 */
    MATCH_ENDED     /* đã kết thúc (chống kết thúc 2 lần) */
} match_phase_t;

/* Một nước đi, lưu lại để ghi vào bảng Moves khi trận kết thúc */
typedef struct {
    int move_no;          /* 1, 2, 3 ...                  */
    int shooter_id;       /* AI_USER_ID nếu máy bắn       */
    int row, col;
    fire_result_t result; /* FIRE_MISS / FIRE_HIT / FIRE_SUNK */
} move_t;

typedef struct {
    match_phase_t phase;
    int match_id;

    int is_ai;            /* 1 = đấu với máy                       */
    ai_level_t ai_level;
    ai_state_t ai;        /* dữ liệu của máy, dùng trong game/ai.c */

    int user_ids[2];      /* người 0, người 1 (AI_USER_ID nếu là máy) */
    board_t boards[2];    /* boards[i] = bàn cờ của người i            */
    int placed[2];        /* người i đã bố trí tàu xong chưa          */

    int turn;             /* 0 hoặc 1: ai đang có lượt                */
    int move_count;       /* số nước đã đi                            */
    move_t moves[MAX_MOVES];

    /* Thời gian tính bằng mili giây theo timers_now_ms(); 0 = không đặt hẹn */
    long long turn_deadline_ms;          /* hết lượt lúc nào                    */
    long long ai_move_at_ms;             /* máy bắn lúc nào                     */
    int paused;                          /* 1 = đang tạm dừng vì có người rớt mạng */
    long long paused_remaining_ms;       /* thời gian lượt còn lại lúc tạm dừng */
    long long paused_at_ms;              /* tạm dừng lúc nào                    */
    long long begin_ms;                  /* bắt đầu bắn lúc nào, dời đi mỗi lần tạm dừng */
    long long reconnect_deadline_ms[2];  /* hạn chót kết nối lại của người i    */
    int timeouts[2];                     /* số lần quá giờ liên tiếp           */

    long started_at;      /* giây Unix, để lưu vào bảng Matches */
} match_t;

/* Tạo trận mới, gửi MATCH_START cho người chơi. user_b = AI_USER_ID nếu đấu máy.
 * Trả về NULL nếu bảng trận đã đầy. */
match_t *match_create(int user_a, int user_b, int is_ai, ai_level_t level);

/* Tìm trận đang chạy theo mã, NULL nếu không có */
match_t *match_find(int match_id);

/* Người user_id vừa mất kết nối giữa trận (gọi từ session_on_disconnect) */
void match_on_disconnect(match_t *m, int user_id, long long now_ms);

/* Rời sảnh: huỷ lời xin đấu lại và báo REMATCH_CANCELLED (OPPONENT_LEFT) */
void match_on_leave(int user_id);

/* Người user_id vừa kết nối lại (gọi sau AUTH_RESUME): chạy tiếp trận, gửi MATCH_SYNC */
void match_on_resume(match_t *m, int user_id, long long now_ms);

/* Hạn gần nhất trong mọi trận (mili giây), -1 nếu không có hạn nào */
long long match_next_deadline_ms(void);

/* Xử lí các hạn đã tới: hết giờ lượt, máy bắn, hết thời gian chờ kết nối lại */
void match_tick(long long now_ms);

const char *ai_level_code(ai_level_t level);  /* "EASY" / "MEDIUM" / "HARD" */
int ai_level_parse(const char *code, ai_level_t *out);
const char *ai_display_name(const char *code); /* "Hoa tiêu · AI" ... */

#endif
