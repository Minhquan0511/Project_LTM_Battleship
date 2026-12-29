/*
 * Xử lí trận đấu: tạo trận, xếp tàu, bắn, máy bắn, đầu hàng, tái đấu,
 * lịch sử, mất kết nối và đồng hồ lượt.
 *
 * File này đọc yêu cầu của client, gọi board.c và rules.c để áp dụng luật,
 * gửi kết quả cho hai người và lưu trận qua match_repo.c.
 * Định dạng từng bản tin xem docs/protocol.md.
 *
 * Các trận đang chạy nằm trong mảng g_matches, phase == MATCH_FREE là ô trống.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include "handlers.h"
#include "reply.h"
#include "match.h"
#include "session.h"
#include "config.h"
#include "timers.h"
#include "log.h"
#include "db.h"

static match_t g_matches[MAX_MATCHES];

/* Mã trận tiếp theo. 0 = chưa khởi tạo; lần đầu tạo trận sẽ đọc từ bảng Matches
 * để không trùng với các trận đã lưu. */
static int g_next_match_id = 0;

/* Trận giữa hai người vừa kết thúc, giữ lại để xin đấu lại */
#define MAX_RECENT 64
typedef struct {
    int match_id;    /* 0 = ô trống                         */
    int user_ids[2];
    int offer_from;  /* ai đang xin đấu lại, 0 = chưa có ai */
} recent_t;
static recent_t g_recent[MAX_RECENT];
static int g_recent_next = 0; /* ghi vòng tròn: đầy thì ghi đè trận cũ nhất */

/* Đổi độ khó thành chuỗi để gửi cho client và lưu database */
const char *ai_level_code(ai_level_t level)
{
    switch (level) {
    case AI_EASY:   return "EASY";
    case AI_MEDIUM: return "MEDIUM";
    case AI_HARD:   return "HARD";
    }
    return "MEDIUM";
}

/* Đổi chuỗi thành độ khó. Trả 1 nếu hợp lệ, 0 nếu không */
int ai_level_parse(const char *code, ai_level_t *out)
{
    if (code == NULL) return 0;
    if (strcmp(code, "EASY") == 0)   { *out = AI_EASY;   return 1; }
    if (strcmp(code, "MEDIUM") == 0) { *out = AI_MEDIUM; return 1; }
    if (strcmp(code, "HARD") == 0)   { *out = AI_HARD;   return 1; }
    return 0;
}

/* Tên của máy hiện cho người chơi, theo độ khó */
const char *ai_display_name(const char *code)
{
    if (code != NULL && strcmp(code, "EASY") == 0) return "Tân binh · AI";
    if (code != NULL && strcmp(code, "HARD") == 0) return "Đô đốc · AI";
    return "Hoa tiêu · AI";
}

/* Tìm trận đang chạy theo mã, NULL nếu không có */
match_t *match_find(int match_id)
{
    for (int i = 0; i < MAX_MATCHES; i++) {
        if (g_matches[i].phase != MATCH_FREE && g_matches[i].match_id == match_id) {
            return &g_matches[i];
        }
    }
    return NULL;
}

/* Người user_id là người số mấy trong trận (0 / 1), -1 nếu không thuộc trận */
static int player_index(const match_t *m, int user_id)
{
    if (m->user_ids[0] == user_id) return 0;
    if (m->user_ids[1] == user_id && user_id != AI_USER_ID) return 1;
    return -1;
}

/* Thêm user_id vào JSON; máy (AI_USER_ID) thì ghi null */
static void add_user_id(cJSON *obj, const char *key, int user_id)
{
    if (user_id == AI_USER_ID) cJSON_AddNullToObject(obj, key);
    else cJSON_AddNumberToObject(obj, key, user_id);
}

/* Gửi sự kiện tới một người (nếu đang có kết nối). Hàm nhận quyền sở hữu data. */
static void send_to_user(int user_id, const char *type, cJSON *data)
{
    session_t *s = (user_id == AI_USER_ID) ? NULL : session_find_by_user(user_id);
    if (s != NULL && s->client != NULL) {
        reply_event(s->client, type, data);
    } else {
        cJSON_Delete(data);
    }
}

/* Gửi cùng một sự kiện cho cả hai người chơi */
static void send_to_both(const match_t *m, const char *type, cJSON *data)
{
    send_to_user(m->user_ids[0], type, cJSON_Duplicate(data, 1));
    send_to_user(m->user_ids[1], type, data);
}

/* Đổi trạng thái người chơi trong phiên đăng nhập */
static void set_player_state(int user_id, player_state_t state, int match_id)
{
    session_t *s = (user_id == AI_USER_ID) ? NULL : session_find_by_user(user_id);
    if (s != NULL) {
        s->state = state;
        s->match_id = match_id;
    }
}

/* Thông tin đối thủ của người viewer_index, dạng {user_id, username, elo} */
static cJSON *opponent_json(const match_t *m, int viewer_index)
{
    cJSON *o = cJSON_CreateObject();
    int other_id = m->user_ids[1 - viewer_index];
    if (other_id == AI_USER_ID) {
        cJSON_AddNullToObject(o, "user_id");
        cJSON_AddStringToObject(o, "username", ai_display_name(ai_level_code(m->ai_level)));
        cJSON_AddNumberToObject(o, "elo", 0);
        return o;
    }
    session_t *s = session_find_by_user(other_id);
    cJSON_AddNumberToObject(o, "user_id", other_id);
    cJSON_AddStringToObject(o, "username", s != NULL ? s->username : "?");
    cJSON_AddNumberToObject(o, "elo", s != NULL ? s->elo : 0);
    return o;
}

/* Một con tàu dạng {length, row, col, dir: "H"/"V"} */
static cJSON *ship_json(const ship_t *s)
{
    cJSON *o = cJSON_CreateObject();
    cJSON_AddNumberToObject(o, "length", s->length);
    cJSON_AddNumberToObject(o, "row", s->row);
    cJSON_AddNumberToObject(o, "col", s->col);
    cJSON_AddStringToObject(o, "dir", s->dir == DIR_HORIZONTAL ? "H" : "V");
    return o;
}

/* Thời gian lượt còn lại (mili giây) để client hiển thị đồng hồ */
static long long remaining_ms(const match_t *m, long long now_ms)
{
    if (m->paused) return m->paused_remaining_ms;
    if (m->turn_deadline_ms == 0) return 0; /* lượt của máy hoặc chưa bắt đầu */
    long long left = m->turn_deadline_ms - now_ms;
    return left > 0 ? left : 0;
}

/* Thời gian trận đã đấu (mili giây), không tính lúc xếp tàu và lúc tạm dừng */
static long long elapsed_ms(const match_t *m, long long now_ms)
{
    if (m->phase != MATCH_PLAYING) return 0;
    return (m->paused ? m->paused_at_ms : now_ms) - m->begin_ms;
}

/* Tên người số i để ghi log */
static const char *log_name(const match_t *m, int i)
{
    if (m->user_ids[i] == AI_USER_ID) return "may";
    session_t *s = session_find_by_user(m->user_ids[i]);
    return s != NULL ? s->username : "?";
}

/* Trạng thái hai đồng hồ để ghi log, ví dụ "luot tram con 21.3s, da dau 118.0s".
 * Trả về chuỗi dùng chung, lần gọi sau ghi đè. */
static const char *clock_text(const match_t *m, long long now_ms)
{
    static char buf[128];
    if (m->phase != MATCH_PLAYING) return "dang xep tau, chua tinh gio";
    if (m->user_ids[m->turn] == AI_USER_ID) {
        snprintf(buf, sizeof(buf), "luot may, da dau %.1fs", elapsed_ms(m, now_ms) / 1000.0);
    } else {
        snprintf(buf, sizeof(buf), "luot %s con %.1fs, da dau %.1fs", log_name(m, m->turn),
                 remaining_ms(m, now_ms) / 1000.0, elapsed_ms(m, now_ms) / 1000.0);
    }
    return buf;
}

/* Báo cho user_id biết lời xin đấu lại của trận match_id không còn nữa.
 * reason: DECLINED (bị từ chối), CANCELLED (người xin huỷ), OPPONENT_BUSY (người kia vào trận khác) */
static void send_rematch_cancelled(int user_id, int match_id, const char *reason)
{
    cJSON *ev = cJSON_CreateObject();
    cJSON_AddNumberToObject(ev, "match_id", match_id);
    cJSON_AddStringToObject(ev, "reason", reason);
    send_to_user(user_id, "REMATCH_CANCELLED", ev);
}

/* Xoá các lời xin đấu lại liên quan tới user_id (người đó vào trận khác hoặc
 * rời sảnh) và báo cho người còn lại để họ không phải ngồi chờ */
static void clear_rematch_offers_reason(int user_id, const char *reason)
{
    for (int i = 0; i < MAX_RECENT; i++) {
        recent_t *r = &g_recent[i];
        if (r->match_id == 0 || (r->user_ids[0] != user_id && r->user_ids[1] != user_id)) continue;
        if (r->offer_from != 0) {
            int other_id = (r->user_ids[0] == user_id) ? r->user_ids[1] : r->user_ids[0];
            send_rematch_cancelled(other_id, r->match_id, reason);
        }
        r->offer_from = 0;
    }
}

static void clear_rematch_offers(int user_id)
{
    clear_rematch_offers_reason(user_id, "OPPONENT_BUSY");
}

/* Người chơi rời sảnh (đăng xuất hoặc mất kết nối khi không trong trận) */
void match_on_leave(int user_id)
{
    clear_rematch_offers_reason(user_id, "OPPONENT_LEFT");
}

/* Bố trí cố định, dùng dự phòng khi đội tàu ngẫu nhiên không hợp lệ */
static void fallback_fleet(ship_t ships[FLEET_SIZE])
{
    for (int i = 0; i < FLEET_SIZE; i++) {
        ships[i].length = FLEET_LENGTHS[i];
        ships[i].row = i * 2;
        ships[i].col = 0;
        ships[i].dir = DIR_HORIZONTAL;
        ships[i].hits = 0;
    }
}

/* Tạo trận mới và gửi MATCH_START để hai người bắt đầu xếp tàu.
 * Được gọi khi nhận lời thách đấu, tìm trận nhanh, đấu với máy hoặc đấu lại */
match_t *match_create(int user_a, int user_b, int is_ai, ai_level_t level)
{
    /* Lần đầu: tiếp nối mã trận lớn nhất đã lưu trong SQLite */
    if (g_next_match_id == 0) {
        g_next_match_id = match_repo_next_id();
    }

    /* Tìm ô trống */
    match_t *m = NULL;
    for (int i = 0; i < MAX_MATCHES; i++) {
        if (g_matches[i].phase == MATCH_FREE) {
            m = &g_matches[i];
            break;
        }
    }
    if (m == NULL) {
        log_write(LOG_ERROR, -1, user_a, NULL, "bang tran da day");
        return NULL;
    }

    memset(m, 0, sizeof(*m));
    m->phase = MATCH_PLACING;
    m->match_id = g_next_match_id++;
    m->is_ai = is_ai;
    m->ai_level = level;
    m->user_ids[0] = user_a;
    m->user_ids[1] = is_ai ? AI_USER_ID : user_b;
    m->started_at = (long)time(NULL);
    board_init(&m->boards[0]);
    board_init(&m->boards[1]);

    /* Đấu với máy: máy bố trí ngay */
    if (is_ai) {
        ship_t ships[FLEET_SIZE];
        memset(ships, 0, sizeof(ships));
        ai_init(&m->ai, level);
        ai_random_fleet(ships);
        if (board_place_fleet(&m->boards[1], ships) != PLACE_OK) {
            fallback_fleet(ships);
            board_place_fleet(&m->boards[1], ships);
        }
        m->placed[1] = 1;
    }

    /* Chuyển trạng thái và báo cho từng người chơi thật */
    for (int i = 0; i < 2; i++) {
        int uid = m->user_ids[i];
        if (uid == AI_USER_ID) continue;
        set_player_state(uid, PLAYER_PLACING_SHIPS, m->match_id);
        clear_rematch_offers(uid);

        cJSON *data = cJSON_CreateObject();
        cJSON_AddNumberToObject(data, "match_id", m->match_id);
        cJSON_AddItemToObject(data, "opponent", opponent_json(m, i));
        cJSON_AddBoolToObject(data, "is_ai", is_ai);
        if (is_ai) cJSON_AddStringToObject(data, "ai_level", ai_level_code(level));
        else cJSON_AddNullToObject(data, "ai_level");
        send_to_user(uid, "MATCH_START", data);
    }

    log_write(LOG_INFO, -1, user_a, "MATCH_START", "tao tran %d voi %s", m->match_id,
              is_ai ? ai_level_code(level) : "nguoi choi");
    lobby_broadcast_update();
    return m;
}

/* Bắt đầu lượt của người m->turn. Gọi khi bắt đầu trận, sau mỗi phát bắn và khi
 * hết giờ lượt. Chỉ một trong hai hẹn giờ được đặt, cái còn lại bằng 0 (không dùng):
 *   turn_deadline_ms: lượt của người, tới lúc này mà chưa bắn là hết giờ
 *   ai_move_at_ms   : lượt của máy, tới lúc này thì máy bắn */
static void start_turn(match_t *m, long long now_ms)
{
    if (m->user_ids[m->turn] == AI_USER_ID) {
        m->turn_deadline_ms = 0;
        m->ai_move_at_ms = now_ms + AI_THINK_MS;
    } else {
        m->turn_deadline_ms = now_ms + (long long)g_config.turn_time_sec * 1000;
        m->ai_move_at_ms = 0;
    }
}

/* Cả hai đã bố trí xong: chọn ngẫu nhiên người đi trước, gửi MATCH_BEGIN */
static void begin_match(match_t *m, long long now_ms)
{
    m->phase = MATCH_PLAYING;
    m->turn = rand() % 2;
    m->begin_ms = now_ms;
    m->paused_at_ms = now_ms; /* đối thủ có thể đã rớt mạng từ lúc xếp tàu */
    start_turn(m, now_ms);

    for (int i = 0; i < 2; i++) {
        if (m->reconnect_deadline_ms[i] != 0) continue; /* vẫn đang mất kết nối */
        set_player_state(m->user_ids[i], PLAYER_IN_GAME, m->match_id);
    }

    cJSON *data = cJSON_CreateObject();
    cJSON_AddNumberToObject(data, "match_id", m->match_id);
    add_user_id(data, "first_turn_user_id", m->user_ids[m->turn]);
    cJSON_AddNumberToObject(data, "turn_remaining_ms", (double)remaining_ms(m, now_ms));
    send_to_both(m, "MATCH_BEGIN", data);

    log_write(LOG_INFO, -1, -1, "MATCH_BEGIN", "tran %d bat dau: %s%s", m->match_id,
              clock_text(m, now_ms), m->paused ? ", dang tam dung vi co nguoi mat ket noi" : "");
    lobby_broadcast_update();
}

/* Ghi nhớ trận người - người vừa xong để có thể xin đấu lại */
static void remember_recent(const match_t *m)
{
    if (m->is_ai) return;
    recent_t *r = &g_recent[g_recent_next];
    g_recent_next = (g_recent_next + 1) % MAX_RECENT;
    r->match_id = m->match_id;
    r->user_ids[0] = m->user_ids[0];
    r->user_ids[1] = m->user_ids[1];
    r->offer_from = 0;
}

/* Điểm ELO hiện tại: lấy từ phiên nếu người đó đang online, không thì đọc DB */
static int current_elo(int user_id)
{
    session_t *s = session_find_by_user(user_id);
    if (s != NULL) return s->elo;
    int elo = match_repo_user_elo(user_id);
    return elo >= 0 ? elo : g_config.elo_initial;
}

/*
 * Kết thúc trận, người winner_index thắng. reason: ALL_SHIPS_SUNK, SURRENDER,
 * RECONNECT_TIMEOUT, TURN_TIMEOUT_LIMIT.
 */
static void end_match(match_t *m, int winner_index, const char *reason)
{
    /* Mỗi trận chỉ được kết thúc một lần (ví dụ đầu hàng đúng lúc hết giờ) */
    if (m->phase == MATCH_ENDED || m->phase == MATCH_FREE) return;
    long long now_ms = timers_now_ms();
    log_write(LOG_INFO, -1, m->user_ids[winner_index], "MATCH_END", "tran %d ket thuc: %s thang %s, ly do %s, %d nuoc, %s",
              m->match_id, log_name(m, winner_index), log_name(m, 1 - winner_index), reason,
              m->move_count, clock_text(m, now_ms));
    m->phase = MATCH_ENDED;

    int winner_id = m->user_ids[winner_index];
    int loser_id = m->user_ids[1 - winner_index];
    int elo_change[2] = { 0, 0 };

    /* ELO chỉ tính cho trận giữa hai người */
    if (!m->is_ai) {
        int winner_elo = current_elo(winner_id);
        int loser_elo = current_elo(loser_id);
        int winner_delta = 0;
        int loser_delta = 0;
        elo_update(winner_elo, loser_elo, g_config.elo_k, &winner_delta, &loser_delta);
        if (loser_elo + loser_delta < 0) loser_delta = -loser_elo; /* ELO không âm */
        elo_change[winner_index] = winner_delta;
        elo_change[1 - winner_index] = loser_delta;
    }

    /* Lưu trận, nước đi và điểm người chơi (một transaction).
     * Lưu lỗi thì transaction đã ROLLBACK: ELO trong database không đổi, nên
     * cũng không cộng ELO trong phiên và báo saved = false cho người chơi. */
    int saved = (match_repo_save(m, winner_index, reason, elo_change, (long)time(NULL)) == 0);
    if (!saved) {
        log_write(LOG_ERROR, -1, -1, "MATCH_END", "khong luu duoc tran %d", m->match_id);
        elo_change[0] = 0;
        elo_change[1] = 0;
    }

    /* Cập nhật ELO trong phiên và gửi MATCH_END cho cả hai */
    cJSON *data = cJSON_CreateObject();
    cJSON_AddNumberToObject(data, "match_id", m->match_id);
    add_user_id(data, "winner_id", winner_id);
    add_user_id(data, "loser_id", loser_id);
    cJSON_AddStringToObject(data, "reason", reason);
    cJSON_AddBoolToObject(data, "saved", saved);
    cJSON *changes = cJSON_AddObjectToObject(data, "elo_change");
    for (int i = 0; i < 2; i++) {
        int uid = m->user_ids[i];
        if (uid == AI_USER_ID) continue;
        char key[16];
        snprintf(key, sizeof(key), "%d", uid);
        cJSON_AddNumberToObject(changes, key, elo_change[i]);

        session_t *s = session_find_by_user(uid);
        if (s != NULL) s->elo += elo_change[i];
    }
    send_to_both(m, "MATCH_END", data);

    /* Hai người về ONLINE. Người đang mất kết nối thì xoá phiên luôn: trận của họ
     * đã hết nên không còn gì để quay lại, giữ phiên sẽ làm họ kẹt mãi ở sảnh */
    for (int i = 0; i < 2; i++) {
        session_t *s = (m->user_ids[i] == AI_USER_ID) ? NULL : session_find_by_user(m->user_ids[i]);
        if (s == NULL) continue;
        s->match_id = -1;
        if (s->client == NULL) {
            log_write(LOG_INFO, -1, s->user_id, "MATCH_END", "xoa phien nguoi choi dang mat ket noi");
            session_destroy(s);
        } else {
            s->state = PLAYER_ONLINE;
        }
    }

    remember_recent(m);
    m->phase = MATCH_FREE; /* giải phóng ô trận */
    lobby_broadcast_update();
}

/*
 * Người shooter_index bắn vào (row, col) trên bàn đối thủ (nước đi đã được kiểm tra).
 * Ghi lại nước đi, đổi lượt, gửi FIRE_RESULT cho cả hai, hết tàu thì kết thúc trận.
 */
static void apply_fire(match_t *m, int shooter_index, int row, int col,
                       fire_result_t result, int sunk_index, long long now_ms)
{
    board_t *target = &m->boards[1 - shooter_index];
    double left_sec = remaining_ms(m, now_ms) / 1000.0; /* đọc trước khi đổi lượt, để ghi log */

    /* Ghi lại nước đi để lưu vào bảng Moves và xem lại */
    move_t *mv = &m->moves[m->move_count];
    m->move_count++;
    mv->move_no = m->move_count;
    mv->shooter_id = m->user_ids[shooter_index];
    mv->row = row;
    mv->col = col;
    mv->result = result;
    m->timeouts[shooter_index] = 0; /* bắn được thì không còn tính quá giờ liên tiếp */

    /* Mỗi phát bắn hợp lệ đều đổi lượt */
    int over = rules_all_sunk(target);
    if (!over) {
        m->turn = 1 - shooter_index;
        start_turn(m, now_ms);
    } else {
        m->turn_deadline_ms = 0;
        m->ai_move_at_ms = 0;
    }
    log_write(LOG_INFO, -1, mv->shooter_id, "FIRE_RESULT", "tran %d nuoc %d: %s ban %c%d %s luc con %.1fs -> %s",
              m->match_id, mv->move_no, log_name(m, shooter_index), 'A' + col, row + 1,
              rules_fire_result_code(result), left_sec, over ? "het tau" : clock_text(m, now_ms));

    cJSON *data = cJSON_CreateObject();
    cJSON_AddNumberToObject(data, "match_id", m->match_id);
    cJSON_AddNumberToObject(data, "move_no", mv->move_no);
    add_user_id(data, "shooter_id", mv->shooter_id);
    cJSON_AddNumberToObject(data, "row", row);
    cJSON_AddNumberToObject(data, "col", col);
    cJSON_AddStringToObject(data, "result", rules_fire_result_code(result));
    /* Chỉ khi tàu chìm mới tiết lộ vị trí tàu đó */
    if (result == FIRE_SUNK && sunk_index != NO_SHIP) {
        cJSON_AddItemToObject(data, "sunk_ship", ship_json(&target->ships[sunk_index]));
    }
    if (over) cJSON_AddNullToObject(data, "next_turn_user_id");
    else add_user_id(data, "next_turn_user_id", m->user_ids[m->turn]);
    cJSON_AddNumberToObject(data, "turn_remaining_ms", over ? 0 : (double)remaining_ms(m, now_ms));
    send_to_both(m, "FIRE_RESULT", data);

    if (over) {
        end_match(m, shooter_index, "ALL_SHIPS_SUNK");
    }
}

/* Máy bắn một phát (gọi từ match_tick khi tới giờ) */
static void ai_move(match_t *m, long long now_ms)
{
    int row = 0;
    int col = 0;
    ai_choose_shot(&m->ai, (const shot_state_t (*)[BOARD_SIZE])m->boards[0].shots, &row, &col);

    /* Dự phòng khi máy chọn ô không hợp lệ: lấy ô chưa bắn đầu tiên */
    if (!board_in_range(row, col) || m->boards[0].shots[row][col] != SHOT_NONE) {
        for (int r = 0; r < BOARD_SIZE; r++) {
            for (int c = 0; c < BOARD_SIZE; c++) {
                if (m->boards[0].shots[r][c] == SHOT_NONE) {
                    row = r;
                    col = c;
                    goto found;
                }
            }
        }
    }
found:;
    int sunk_index = NO_SHIP;
    fire_result_t result = rules_fire(&m->boards[0], row, col, &sunk_index);
    apply_fire(m, 1, row, col, result, sunk_index, now_ms);
}

/* Đọc số nguyên trong data; trả 0 nếu thiếu hoặc không phải số */
static int get_int(const cJSON *data, const char *key, int *out)
{
    const cJSON *item = cJSON_GetObjectItemCaseSensitive(data, key);
    if (!cJSON_IsNumber(item)) return 0;
    *out = item->valueint;
    return 1;
}

/*
 * Tìm trận theo data.match_id và kiểm tra người gửi thuộc trận đó.
 * Trả về trận và đặt *index = người số mấy; lỗi thì tự gửi NOT_IN_MATCH và trả NULL.
 */
static match_t *require_match(client_t *c, const char *type, int req_id, const cJSON *data, int *index)
{
    int match_id = 0;
    match_t *m = get_int(data, "match_id", &match_id) ? match_find(match_id) : NULL;
    int idx = (m != NULL) ? player_index(m, c->user_id) : -1;
    if (m == NULL || idx < 0) {
        reply_error(c, type, req_id, "NOT_IN_MATCH", "Ban khong o trong tran nay");
        return NULL;
    }
    *index = idx;
    return m;
}

/* Đọc mảng "ships" thành ship_t[FLEET_SIZE]; sai định dạng trả 0 */
static int parse_ships(const cJSON *data, ship_t ships[FLEET_SIZE])
{
    const cJSON *arr = cJSON_GetObjectItemCaseSensitive(data, "ships");
    if (!cJSON_IsArray(arr) || cJSON_GetArraySize(arr) != FLEET_SIZE) return 0;

    for (int i = 0; i < FLEET_SIZE; i++) {
        const cJSON *s = cJSON_GetArrayItem(arr, i);
        const cJSON *dir = cJSON_GetObjectItemCaseSensitive(s, "dir");
        if (!get_int(s, "length", &ships[i].length) || !get_int(s, "row", &ships[i].row) ||
            !get_int(s, "col", &ships[i].col) || !cJSON_IsString(dir)) {
            return 0;
        }
        if (strcmp(dir->valuestring, "H") == 0) ships[i].dir = DIR_HORIZONTAL;
        else if (strcmp(dir->valuestring, "V") == 0) ships[i].dir = DIR_VERTICAL;
        else return 0;
        ships[i].hits = 0;
    }
    return 1;
}

/* MATCH_PLACE_SHIPS {match_id, ships}: nhận vị trí tàu của người chơi */
void handle_match_place_ships(client_t *c, const char *type, int req_id, cJSON *data)
{
    int idx = 0;
    match_t *m = require_match(c, type, req_id, data, &idx);
    if (m == NULL) return;

    if (m->phase != MATCH_PLACING || m->placed[idx]) {
        reply_error(c, type, req_id, "INVALID_STATE", "Khong the bo tri luc nay");
        return;
    }

    ship_t ships[FLEET_SIZE];
    if (!parse_ships(data, ships)) {
        reply_error(c, type, req_id, "WRONG_FLEET", "Doi tau sai dinh dang");
        return;
    }

    place_result_t r = board_place_fleet(&m->boards[idx], ships);
    if (r != PLACE_OK) {
        reply_error(c, type, req_id, board_place_result_code(r), "Bo tri tau khong hop le");
        return;
    }

    m->placed[idx] = 1;
    reply_ok(c, type, req_id, NULL);
    log_write(LOG_INFO, -1, c->user_id, type, "tran %d: da bo tri tau", m->match_id);

    if (m->placed[0] && m->placed[1]) {
        begin_match(m, timers_now_ms());
    }
}

/* GAME_FIRE {match_id, move_no, row, col}: người chơi bắn một ô */
void handle_game_fire(client_t *c, const char *type, int req_id, cJSON *data)
{
    int idx = 0;
    match_t *m = require_match(c, type, req_id, data, &idx);
    if (m == NULL) return;

    if (m->phase != MATCH_PLAYING) {
        reply_error(c, type, req_id, "NOT_IN_MATCH", "Tran chua bat dau hoac da ket thuc");
        return;
    }
    if (m->paused) {
        reply_error(c, type, req_id, "INVALID_STATE", "Tran dang tam dung");
        return;
    }
    if (m->turn != idx) {
        reply_error(c, type, req_id, "NOT_YOUR_TURN", "Chua den luot cua ban");
        return;
    }

    int move_no = 0;
    int row = 0;
    int col = 0;
    if (!get_int(data, "move_no", &move_no) || move_no != m->move_count + 1) {
        reply_error(c, type, req_id, "WRONG_MOVE_NO", "Sai so thu tu nuoc di");
        return;
    }
    if (!get_int(data, "row", &row) || !get_int(data, "col", &col)) {
        reply_error(c, type, req_id, "OUT_OF_BOARD", "Toa do khong hop le");
        return;
    }

    /* rules_fire tự kiểm tra ngoài bàn / đã bắn; sai thì bàn cờ không đổi */
    int sunk_index = NO_SHIP;
    fire_result_t result = rules_fire(&m->boards[1 - idx], row, col, &sunk_index);
    if (result == FIRE_OUT_OF_BOARD || result == FIRE_ALREADY_SHOT) {
        reply_error(c, type, req_id, rules_fire_result_code(result), "Nuoc di khong hop le");
        return;
    }

    /* Trả lời người bắn trước, sau đó mới gửi FIRE_RESULT cho cả hai */
    reply_ok(c, type, req_id, NULL);
    apply_fire(m, idx, row, col, result, sunk_index, timers_now_ms());
}

/* MATCH_SURRENDER {match_id}: đầu hàng */
void handle_match_surrender(client_t *c, const char *type, int req_id, cJSON *data)
{
    int idx = 0;
    match_t *m = require_match(c, type, req_id, data, &idx);
    if (m == NULL) return;

    reply_ok(c, type, req_id, NULL);
    log_write(LOG_INFO, -1, c->user_id, type, "tran %d: dau hang", m->match_id);
    end_match(m, 1 - idx, "SURRENDER"); /* người đầu hàng thua */
}

/* Tìm trận vừa kết thúc theo mã, NULL nếu không có hoặc người này không chơi trận đó */
static recent_t *find_recent(int match_id, int user_id)
{
    for (int i = 0; i < MAX_RECENT; i++) {
        recent_t *r = &g_recent[i];
        if (r->match_id == match_id && match_id != 0 &&
            (r->user_ids[0] == user_id || r->user_ids[1] == user_id)) {
            return r;
        }
    }
    return NULL;
}

/* Người đang online, có kết nối và rảnh (không ở trận nào) */
static session_t *available_session(int user_id)
{
    session_t *s = session_find_by_user(user_id);
    if (s == NULL || s->client == NULL || s->state != PLAYER_ONLINE) return NULL;
    return s;
}

/* REMATCH_SEND {match_id}: xin đấu lại người vừa chơi */
void handle_rematch_send(client_t *c, const char *type, int req_id, cJSON *data)
{
    int match_id = 0;
    recent_t *r = get_int(data, "match_id", &match_id) ? find_recent(match_id, c->user_id) : NULL;
    if (r == NULL) {
        reply_error(c, type, req_id, "MATCH_NOT_FOUND", "Khong tim thay tran vua choi");
        return;
    }

    int other_id = (r->user_ids[0] == c->user_id) ? r->user_ids[1] : r->user_ids[0];
    session_t *me = session_find_by_user(c->user_id);
    session_t *other = available_session(other_id);
    if (other == NULL || me == NULL) {
        reply_error(c, type, req_id, "OPPONENT_LEFT", "Doi thu da roi sanh hoac dang ban");
        return;
    }

    r->offer_from = c->user_id;
    reply_ok(c, type, req_id, NULL);

    cJSON *ev = cJSON_CreateObject();
    cJSON_AddNumberToObject(ev, "match_id", r->match_id);
    cJSON_AddNumberToObject(ev, "from_user_id", me->user_id);
    cJSON_AddStringToObject(ev, "from_username", me->username);
    cJSON_AddNumberToObject(ev, "from_elo", me->elo);
    send_to_user(other_id, "REMATCH_RECEIVED", ev);
}

/* REMATCH_ACCEPT {match_id}: đồng ý, tạo trận mới, hai người bố trí lại tàu */
void handle_rematch_accept(client_t *c, const char *type, int req_id, cJSON *data)
{
    int match_id = 0;
    recent_t *r = get_int(data, "match_id", &match_id) ? find_recent(match_id, c->user_id) : NULL;
    if (r == NULL || r->offer_from == 0 || r->offer_from == c->user_id) {
        reply_error(c, type, req_id, "MATCH_NOT_FOUND", "Khong co loi xin dau lai");
        return;
    }

    int from_id = r->offer_from;
    if (available_session(from_id) == NULL || available_session(c->user_id) == NULL) {
        reply_error(c, type, req_id, "OPPONENT_LEFT", "Doi thu da roi sanh hoac dang ban");
        return;
    }

    r->offer_from = 0;
    reply_ok(c, type, req_id, NULL);
    match_create(from_id, c->user_id, 0, AI_MEDIUM);
}

/* REMATCH_DECLINE {match_id}: từ chối đấu lại, báo cho người đã xin */
void handle_rematch_decline(client_t *c, const char *type, int req_id, cJSON *data)
{
    int match_id = 0;
    recent_t *r = get_int(data, "match_id", &match_id) ? find_recent(match_id, c->user_id) : NULL;
    int from_id = (r != NULL) ? r->offer_from : 0;
    if (r != NULL) r->offer_from = 0;
    reply_ok(c, type, req_id, NULL);
    if (from_id != 0 && from_id != c->user_id) {
        send_rematch_cancelled(from_id, r->match_id, "DECLINED");
    }
}

/* REMATCH_CANCEL {match_id}: người xin đấu lại tự huỷ lời xin, báo cho đối thủ */
void handle_rematch_cancel(client_t *c, const char *type, int req_id, cJSON *data)
{
    int match_id = 0;
    recent_t *r = get_int(data, "match_id", &match_id) ? find_recent(match_id, c->user_id) : NULL;
    int had_offer = (r != NULL && r->offer_from == c->user_id);
    if (had_offer) r->offer_from = 0;
    reply_ok(c, type, req_id, NULL); /* không còn lời xin thì cũng coi như đã huỷ */
    if (had_offer) {
        int other_id = (r->user_ids[0] == c->user_id) ? r->user_ids[1] : r->user_ids[0];
        send_rematch_cancelled(other_id, r->match_id, "CANCELLED");
    }
}

/* HISTORY_LIST {}: danh sách các trận đã chơi */
void handle_history_list(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    cJSON *list = match_repo_history_list(c->user_id);
    if (list == NULL) {
        reply_error(c, type, req_id, "SERVER_ERROR", "Khong doc duoc lich su");
        return;
    }
    cJSON *out = cJSON_CreateObject();
    cJSON_AddItemToObject(out, "matches", list);
    reply_ok(c, type, req_id, out);
}

/* HISTORY_GET {match_id}: dữ liệu để xem lại một trận */
void handle_history_get(client_t *c, const char *type, int req_id, cJSON *data)
{
    int match_id = 0;
    cJSON *replay = get_int(data, "match_id", &match_id) ? match_repo_history_get(match_id, c->user_id) : NULL;
    if (replay == NULL) {
        reply_error(c, type, req_id, "MATCH_NOT_FOUND", "Khong tim thay tran");
        return;
    }
    reply_ok(c, type, req_id, replay);
}

/* Danh sách ô đã bắn trên bàn b: [{row, col, result}] */
static cJSON *shots_json(const board_t *b)
{
    cJSON *arr = cJSON_CreateArray();
    for (int r = 0; r < BOARD_SIZE; r++) {
        for (int col = 0; col < BOARD_SIZE; col++) {
            shot_state_t s = b->shots[r][col];
            if (s == SHOT_NONE) continue;
            cJSON *o = cJSON_CreateObject();
            cJSON_AddNumberToObject(o, "row", r);
            cJSON_AddNumberToObject(o, "col", col);
            cJSON_AddStringToObject(o, "result", s == SHOT_MISS ? "MISS" : s == SHOT_HIT ? "HIT" : "SUNK");
            cJSON_AddItemToArray(arr, o);
        }
    }
    return arr;
}

/*
 * Gửi MATCH_SYNC để người user_id vẽ lại trận sau khi kết nối lại.
 * Tàu của mình gửi đầy đủ, tàu đối phương chỉ gửi tàu đã chìm.
 */
static void send_match_sync(const match_t *m, int user_id, long long now_ms)
{
    int idx = player_index(m, user_id);
    if (idx < 0) return;
    const board_t *mine = &m->boards[idx];
    const board_t *theirs = &m->boards[1 - idx];
    int other_id = m->user_ids[1 - idx];

    cJSON *d = cJSON_CreateObject();
    cJSON_AddNumberToObject(d, "match_id", m->match_id);
    cJSON_AddBoolToObject(d, "is_ai", m->is_ai);
    if (m->is_ai) cJSON_AddStringToObject(d, "ai_level", ai_level_code(m->ai_level));
    else cJSON_AddNullToObject(d, "ai_level");
    cJSON_AddItemToObject(d, "opponent", opponent_json(m, idx));
    cJSON_AddStringToObject(d, "phase", m->phase == MATCH_PLAYING ? "PLAYING" : "PLACING");
    cJSON_AddBoolToObject(d, "placed", m->placed[idx]);

    cJSON *my_ships = cJSON_AddArrayToObject(d, "my_ships");
    if (m->placed[idx]) {
        for (int i = 0; i < FLEET_SIZE; i++) cJSON_AddItemToArray(my_ships, ship_json(&mine->ships[i]));
    }
    cJSON_AddItemToObject(d, "shots_on_me", shots_json(mine));
    cJSON_AddItemToObject(d, "shots_on_enemy", shots_json(theirs));

    cJSON *sunk = cJSON_AddArrayToObject(d, "enemy_sunk_ships");
    if (m->placed[1 - idx]) {
        for (int i = 0; i < FLEET_SIZE; i++) {
            if (theirs->ships[i].hits == theirs->ships[i].length) {
                cJSON_AddItemToArray(sunk, ship_json(&theirs->ships[i]));
            }
        }
    }

    cJSON_AddNumberToObject(d, "move_no", m->move_count);
    if (m->phase == MATCH_PLAYING) add_user_id(d, "next_turn_user_id", m->user_ids[m->turn]);
    else cJSON_AddNullToObject(d, "next_turn_user_id");
    cJSON_AddNumberToObject(d, "turn_remaining_ms", (double)remaining_ms(m, now_ms));

    session_t *os = (other_id == AI_USER_ID) ? NULL : session_find_by_user(other_id);
    int other_online = (other_id == AI_USER_ID) || (os != NULL && os->client != NULL && m->reconnect_deadline_ms[1 - idx] == 0);
    cJSON_AddBoolToObject(d, "opponent_online", other_online);
    /* Đối thủ cũng đang rớt mạng: còn chờ họ bao lâu */
    long long wait_left = m->reconnect_deadline_ms[1 - idx] - now_ms;
    cJSON_AddNumberToObject(d, "opponent_wait_ms", wait_left > 0 ? (double)wait_left : 0);
    cJSON_AddNumberToObject(d, "elapsed_ms", (double)elapsed_ms(m, now_ms));

    send_to_user(user_id, "MATCH_SYNC", d);
}

/* Tạm dừng đồng hồ khi có người mất kết nối. Nhớ lại thời gian còn lại của lượt
 * (paused_remaining_ms) và lúc dừng (paused_at_ms) để sau này chạy tiếp */
static void pause_match(match_t *m, long long now_ms)
{
    if (m->paused) return;
    m->paused_remaining_ms = remaining_ms(m, now_ms);
    /* Đang xếp tàu hoặc vừa hết giờ: khi chạy tiếp người đó có trọn một lượt */
    if (m->paused_remaining_ms == 0 && m->user_ids[m->turn] != AI_USER_ID) {
        m->paused_remaining_ms = (long long)g_config.turn_time_sec * 1000;
    }
    m->paused_at_ms = now_ms;
    m->paused = 1;
}

/* Chạy tiếp đồng hồ khi không còn ai mất kết nối. Hạn chót mới tính từ bây giờ cộng
 * thời gian còn lại lúc dừng, nên không ai bị mất giờ vì mạng */
static void resume_match(match_t *m, long long now_ms)
{
    if (!m->paused) return;
    m->paused = 0;
    /* Đang xếp tàu thì chưa có đồng hồ lượt để chạy tiếp */
    if (m->phase != MATCH_PLAYING) return;
    m->begin_ms += now_ms - m->paused_at_ms; /* bỏ khoảng tạm dừng khỏi thời gian trận */
    if (m->user_ids[m->turn] == AI_USER_ID) {
        m->ai_move_at_ms = now_ms + AI_THINK_MS;
    } else {
        m->turn_deadline_ms = now_ms + m->paused_remaining_ms;
    }
}

/* Người user_id mất kết nối giữa trận: tạm dừng trận và chờ người đó quay lại
 * trong reconnect_wait_sec giây. Được gọi từ session_on_disconnect */
void match_on_disconnect(match_t *m, int user_id, long long now_ms)
{
    int idx = player_index(m, user_id);
    if (idx < 0 || m->phase == MATCH_FREE || m->phase == MATCH_ENDED) return;

    /* Giữ trận, chuyển người đó sang DISCONNECTED_IN_GAME */
    set_player_state(user_id, PLAYER_DISCONNECTED_IN_GAME, m->match_id);
    session_t *s = session_find_by_user(user_id);
    if (s != NULL) s->disconnected_at = (long)time(NULL);

    /* Dừng đồng hồ lượt, đặt hạn chót kết nối lại */
    pause_match(m, now_ms);
    m->reconnect_deadline_ms[idx] = now_ms + (long long)g_config.reconnect_wait_sec * 1000;

    /* Báo đối thủ, kèm hai đồng hồ đã dừng để hai máy hiện giống nhau */
    cJSON *ev = cJSON_CreateObject();
    cJSON_AddNumberToObject(ev, "match_id", m->match_id);
    cJSON_AddNumberToObject(ev, "reconnect_wait_sec", g_config.reconnect_wait_sec);
    cJSON_AddNumberToObject(ev, "turn_remaining_ms", (double)remaining_ms(m, now_ms));
    cJSON_AddNumberToObject(ev, "elapsed_ms", (double)elapsed_ms(m, now_ms));
    send_to_user(m->user_ids[1 - idx], "OPPONENT_DISCONNECTED", ev);

    log_write(LOG_WARNING, -1, user_id, "DISCONNECT", "tran %d: %s mat ket noi, dung dong ho (%s), cho toi da %d giay",
              m->match_id, log_name(m, idx), clock_text(m, now_ms), g_config.reconnect_wait_sec);
}

/* Người user_id đã kết nối lại: bỏ hạn chờ, chạy tiếp đồng hồ, báo đối thủ
 * và gửi MATCH_SYNC để người đó vẽ lại trận. Được gọi từ auth.c */
void match_on_resume(match_t *m, int user_id, long long now_ms)
{
    int idx = player_index(m, user_id);
    if (idx < 0 || m->phase == MATCH_FREE || m->phase == MATCH_ENDED) return;

    /* Vắng mặt bao lâu, để ghi log; không có hạn chót tức là chưa hề mất kết nối */
    double away_sec = 0;
    if (m->reconnect_deadline_ms[idx] != 0) {
        away_sec = g_config.reconnect_wait_sec - (m->reconnect_deadline_ms[idx] - now_ms) / 1000.0;
    }
    m->reconnect_deadline_ms[idx] = 0;
    set_player_state(user_id, m->phase == MATCH_PLAYING ? PLAYER_IN_GAME : PLAYER_PLACING_SHIPS, m->match_id);

    /* Chỉ chạy tiếp khi không còn ai đang mất kết nối */
    if (m->reconnect_deadline_ms[1 - idx] == 0) {
        resume_match(m, now_ms);
    }

    cJSON *ev = cJSON_CreateObject();
    cJSON_AddNumberToObject(ev, "match_id", m->match_id);
    cJSON_AddNumberToObject(ev, "turn_remaining_ms", (double)remaining_ms(m, now_ms));
    cJSON_AddNumberToObject(ev, "elapsed_ms", (double)elapsed_ms(m, now_ms));
    send_to_user(m->user_ids[1 - idx], "OPPONENT_RECONNECTED", ev);

    send_match_sync(m, user_id, now_ms);
    log_write(LOG_INFO, -1, user_id, "MATCH_SYNC", "tran %d: %s vao lai sau %.1fs, %s (%s)", m->match_id,
              log_name(m, idx), away_sec, m->paused ? "van tam dung cho nguoi kia" : "dong ho chay tiep",
              clock_text(m, now_ms));
}

/* Giữ giá trị nhỏ hơn giữa best và t (bỏ qua t = 0 nghĩa là không đặt hẹn) */
static long long earlier(long long best, long long t)
{
    if (t == 0) return best;
    if (best < 0 || t < best) return t;
    return best;
}

/* Hạn chót gần nhất trong mọi trận, -1 nếu không có. timers.c dùng để biết
 * select() được ngủ bao lâu */
long long match_next_deadline_ms(void)
{
    long long best = -1;
    for (int i = 0; i < MAX_MATCHES; i++) {
        const match_t *m = &g_matches[i];
        if (m->phase == MATCH_FREE) continue;
        best = earlier(best, m->reconnect_deadline_ms[0]);
        best = earlier(best, m->reconnect_deadline_ms[1]);
        /* Trận đang tạm dừng thì giờ lượt và giờ máy bắn không được tính */
        if (m->phase == MATCH_PLAYING && !m->paused) {
            best = earlier(best, m->turn_deadline_ms);
            best = earlier(best, m->ai_move_at_ms);
        }
    }
    return best;
}

/* Người đang có lượt hết giờ: chuyển lượt cho đối thủ. Hết giờ liên tiếp đủ
 * max_turn_timeouts lần thì thua (bắn được một phát thì đếm lại từ 0) */
static void handle_turn_timeout(match_t *m, long long now_ms)
{
    int idx = m->turn;
    m->timeouts[idx]++;
    log_write(LOG_INFO, -1, m->user_ids[idx], "TURN_TIMEOUT", "tran %d: %s qua gio lan %d/%d, xu li tre %lldms",
              m->match_id, log_name(m, idx), m->timeouts[idx], g_config.max_turn_timeouts, now_ms - m->turn_deadline_ms);

    if (m->timeouts[idx] >= g_config.max_turn_timeouts) {
        end_match(m, 1 - idx, "TURN_TIMEOUT_LIMIT");
        return;
    }

    m->turn = 1 - idx;
    start_turn(m, now_ms);

    cJSON *ev = cJSON_CreateObject();
    cJSON_AddNumberToObject(ev, "match_id", m->match_id);
    add_user_id(ev, "timed_out_user_id", m->user_ids[idx]);
    add_user_id(ev, "next_turn_user_id", m->user_ids[m->turn]);
    cJSON_AddNumberToObject(ev, "turn_remaining_ms", (double)remaining_ms(m, now_ms));
    send_to_both(m, "TURN_TIMEOUT", ev);
}

/* Kiểm tra mọi trận xem có hạn nào đã tới thì xử lí. timers_tick gọi hàm này
 * sau mỗi lần select() thức dậy */
void match_tick(long long now_ms)
{
    for (int i = 0; i < MAX_MATCHES; i++) {
        match_t *m = &g_matches[i];
        if (m->phase == MATCH_FREE) continue;

        /* Quá thời gian chờ kết nối lại thì người mất kết nối thua */
        for (int p = 0; p < 2; p++) {
            /* Trận vừa kết thúc ở vòng trước (người kia bị xử thua) thì dừng */
            if (m->phase == MATCH_FREE) break;
            long long deadline = m->reconnect_deadline_ms[p];
            if (deadline != 0 && now_ms >= deadline) {
                int loser_id = m->user_ids[p];
                log_write(LOG_WARNING, -1, loser_id, "RECONNECT_TIMEOUT", "tran %d: %s khong quay lai sau %d giay, xu thua",
                          m->match_id, log_name(m, p), g_config.reconnect_wait_sec);
                m->reconnect_deadline_ms[p] = 0;
                end_match(m, 1 - p, "RECONNECT_TIMEOUT");
                /* Người đó vẫn chưa quay lại thì xoá phiên */
                session_t *s = session_find_by_user(loser_id);
                if (s != NULL && s->client == NULL) session_destroy(s);
            }
        }
        /* Đang xếp tàu hoặc tạm dừng thì không tính giờ lượt */
        if (m->phase != MATCH_PLAYING || m->paused) continue;

        /* Hết giờ lượt của người chơi */
        if (m->turn_deadline_ms != 0 && now_ms >= m->turn_deadline_ms) {
            handle_turn_timeout(m, now_ms);
            continue;
        }

        /* Tới giờ máy bắn */
        if (m->ai_move_at_ms != 0 && now_ms >= m->ai_move_at_ms) {
            m->ai_move_at_ms = 0;
            ai_move(m, now_ms);
        }
    }
}
