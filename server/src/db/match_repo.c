/*
 * match_repo.c - Lưu kết quả trận, nước đi; đọc lịch sử và dữ liệu xem lại.
 *
 * Người làm: Đào Bảo Trâm (mục 12, 13)
 *
 * Mọi câu SQL có tham số đều dùng sqlite3_prepare_v2 + sqlite3_bind_*,
 * KHÔNG ghép chuỗi, để tránh SQL injection.
 *
 * Mẫu dùng prepared statement (lặp lại nhiều lần trong file):
 *   sqlite3_stmt *st;
 *   sqlite3_prepare_v2(db, "SELECT ... WHERE id = ?", -1, &st, NULL);  // biên dịch câu SQL
 *   sqlite3_bind_int(st, 1, id);                                       // gắn giá trị cho dấu ? thứ 1
 *   while (sqlite3_step(st) == SQLITE_ROW) { ... sqlite3_column_int(st, 0) ... }  // đọc từng dòng
 *   sqlite3_finalize(st);                                              // giải phóng
 */
#include <stddef.h>
#include <stdlib.h>

#include "db.h"
#include "log.h"

/* Chạy một câu SQL không có tham số, trả 0 nếu thành công */
static int exec_simple(const char *sql)
{
    char *err = NULL;
    if (sqlite3_exec(db_get(), sql, NULL, NULL, &err) != SQLITE_OK) {
        log_write(LOG_ERROR, -1, -1, NULL, "SQL '%s' loi: %s", sql, err);
        sqlite3_free(err);
        return -1;
    }
    return 0;
}

int match_repo_begin(void)    { return exec_simple("BEGIN TRANSACTION;"); }
int match_repo_commit(void)   { return exec_simple("COMMIT;"); }
int match_repo_rollback(void) { return exec_simple("ROLLBACK;"); }

/* Gắn số nguyên, hoặc NULL nếu là máy (AI_USER_ID) */
static void bind_user_or_null(sqlite3_stmt *st, int pos, int user_id)
{
    if (user_id == AI_USER_ID) sqlite3_bind_null(st, pos);
    else sqlite3_bind_int(st, pos, user_id);
}

/* Đội tàu của bàn b dạng chuỗi JSON [{"length":5,"row":0,"col":0,"dir":"H"}, ...].
 * Bàn chưa bố trí (đầu hàng lúc đang xếp tàu) thì trả "[]". Người gọi phải free(). */
static char *fleet_to_json_text(const board_t *b, int placed)
{
    cJSON *arr = cJSON_CreateArray();
    for (int i = 0; placed && i < FLEET_SIZE; i++) {
        const ship_t *s = &b->ships[i];
        cJSON *o = cJSON_CreateObject();
        cJSON_AddNumberToObject(o, "length", s->length);
        cJSON_AddNumberToObject(o, "row", s->row);
        cJSON_AddNumberToObject(o, "col", s->col);
        cJSON_AddStringToObject(o, "dir", s->dir == DIR_HORIZONTAL ? "H" : "V");
        cJSON_AddItemToArray(arr, o);
    }
    char *text = cJSON_PrintUnformatted(arr);
    cJSON_Delete(arr);
    return text;
}

int match_repo_next_id(void)
{
    sqlite3_stmt *st = NULL;
    int next_id = 1;
    if (sqlite3_prepare_v2(db_get(), "SELECT IFNULL(MAX(match_id), 0) + 1 FROM Matches;", -1, &st, NULL) == SQLITE_OK &&
        sqlite3_step(st) == SQLITE_ROW) {
        next_id = sqlite3_column_int(st, 0);
    }
    sqlite3_finalize(st);
    return next_id;
}

int match_repo_user_elo(int user_id)
{
    sqlite3_stmt *st = NULL;
    int elo = -1;
    if (sqlite3_prepare_v2(db_get(), "SELECT elo FROM Users WHERE user_id = ?;", -1, &st, NULL) == SQLITE_OK) {
        sqlite3_bind_int(st, 1, user_id);
        if (sqlite3_step(st) == SQLITE_ROW) elo = sqlite3_column_int(st, 0);
    }
    sqlite3_finalize(st);
    return elo;
}

/* ---------- Ghi kết quả trận (mục 12) ---------- */

/* Bước 1: một dòng trong bảng Matches */
static int insert_match_row(const match_t *m, int winner_index, const char *reason,
                            const int elo_change[2], long ended_at)
{
    const char *sql =
        "INSERT INTO Matches (match_id, player_a_id, player_b_id, is_ai, ai_level, winner_id, end_reason,"
        " ships_a, ships_b, elo_change_a, elo_change_b, started_at, ended_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);";
    sqlite3_stmt *st = NULL;
    if (sqlite3_prepare_v2(db_get(), sql, -1, &st, NULL) != SQLITE_OK) return -1;

    char *ships_a = fleet_to_json_text(&m->boards[0], m->placed[0]);
    char *ships_b = fleet_to_json_text(&m->boards[1], m->placed[1]);

    sqlite3_bind_int(st, 1, m->match_id);
    sqlite3_bind_int(st, 2, m->user_ids[0]);
    bind_user_or_null(st, 3, m->user_ids[1]);
    sqlite3_bind_int(st, 4, m->is_ai);
    if (m->is_ai) sqlite3_bind_text(st, 5, ai_level_code(m->ai_level), -1, SQLITE_STATIC);
    else sqlite3_bind_null(st, 5);
    bind_user_or_null(st, 6, m->user_ids[winner_index]); /* máy thắng thì winner_id = NULL */
    sqlite3_bind_text(st, 7, reason, -1, SQLITE_STATIC);
    sqlite3_bind_text(st, 8, ships_a, -1, SQLITE_TRANSIENT);
    sqlite3_bind_text(st, 9, ships_b, -1, SQLITE_TRANSIENT);
    sqlite3_bind_int(st, 10, elo_change[0]);
    sqlite3_bind_int(st, 11, elo_change[1]);
    sqlite3_bind_int64(st, 12, m->started_at);
    sqlite3_bind_int64(st, 13, ended_at);

    int rc = sqlite3_step(st);
    sqlite3_finalize(st);
    free(ships_a);
    free(ships_b);
    return rc == SQLITE_DONE ? 0 : -1;
}

/* Bước 2: mỗi nước đi một dòng trong bảng Moves (dùng lại 1 statement, reset sau mỗi lần) */
static int insert_moves(const match_t *m)
{
    const char *sql = "INSERT INTO Moves (match_id, move_no, shooter_id, row, col, result) VALUES (?, ?, ?, ?, ?, ?);";
    sqlite3_stmt *st = NULL;
    if (sqlite3_prepare_v2(db_get(), sql, -1, &st, NULL) != SQLITE_OK) return -1;

    for (int i = 0; i < m->move_count; i++) {
        const move_t *mv = &m->moves[i];
        sqlite3_bind_int(st, 1, m->match_id);
        sqlite3_bind_int(st, 2, mv->move_no);
        bind_user_or_null(st, 3, mv->shooter_id);
        sqlite3_bind_int(st, 4, mv->row);
        sqlite3_bind_int(st, 5, mv->col);
        sqlite3_bind_text(st, 6, rules_fire_result_code(mv->result), -1, SQLITE_STATIC);
        if (sqlite3_step(st) != SQLITE_DONE) {
            sqlite3_finalize(st);
            return -1;
        }
        sqlite3_reset(st); /* dùng lại statement cho nước tiếp theo */
    }
    sqlite3_finalize(st);
    return 0;
}

/* Bước 3: cập nhật ELO và số trận thắng / thua của một người */
static int update_user(int user_id, int elo_delta, int won)
{
    const char *sql = "UPDATE Users SET elo = MAX(0, elo + ?), wins = wins + ?, losses = losses + ? WHERE user_id = ?;";
    sqlite3_stmt *st = NULL;
    if (sqlite3_prepare_v2(db_get(), sql, -1, &st, NULL) != SQLITE_OK) return -1;
    sqlite3_bind_int(st, 1, elo_delta);
    sqlite3_bind_int(st, 2, won ? 1 : 0);
    sqlite3_bind_int(st, 3, won ? 0 : 1);
    sqlite3_bind_int(st, 4, user_id);
    int rc = sqlite3_step(st);
    sqlite3_finalize(st);
    return rc == SQLITE_DONE ? 0 : -1;
}

int match_repo_save(const match_t *m, int winner_index, const char *reason,
                    const int elo_change[2], long ended_at)
{
    if (match_repo_begin() != 0) return -1;

    int ok = insert_match_row(m, winner_index, reason, elo_change, ended_at) == 0 &&
             insert_moves(m) == 0;

    /* Trận với máy không tính ELO và không tính vào số trận thắng / thua */
    if (ok && !m->is_ai) {
        ok = update_user(m->user_ids[winner_index], elo_change[winner_index], 1) == 0 &&
             update_user(m->user_ids[1 - winner_index], elo_change[1 - winner_index], 0) == 0;
    }

    if (!ok) {
        log_write(LOG_ERROR, -1, -1, NULL, "luu tran %d that bai: %s, rollback",
                  m->match_id, sqlite3_errmsg(db_get()));
        match_repo_rollback();
        return -1;
    }
    return match_repo_commit();
}

/* ---------- Đọc lịch sử (mục 13) ---------- */

/* Lấy cột text, NULL thì trả chuỗi rỗng */
static const char *column_text(sqlite3_stmt *st, int col)
{
    const unsigned char *t = sqlite3_column_text(st, col);
    return t != NULL ? (const char *)t : "";
}

/* Thêm cột số nguyên vào JSON; cột NULL thì ghi null */
static void add_int_or_null(cJSON *obj, const char *key, sqlite3_stmt *st, int col)
{
    if (sqlite3_column_type(st, col) == SQLITE_NULL) cJSON_AddNullToObject(obj, key);
    else cJSON_AddNumberToObject(obj, key, sqlite3_column_int64(st, col));
}

/* Các cột dùng chung cho cả HISTORY_LIST và HISTORY_GET */
#define MATCH_COLUMNS                                                                     \
    "SELECT m.match_id, m.is_ai, m.ai_level, m.player_a_id, m.player_b_id,"               \
    " ua.username, ub.username, m.winner_id, m.end_reason, m.started_at, m.ended_at,"     \
    " m.elo_change_a, m.elo_change_b, m.ships_a, m.ships_b"                               \
    " FROM Matches m JOIN Users ua ON ua.user_id = m.player_a_id"                         \
    " LEFT JOIN Users ub ON ub.user_id = m.player_b_id "

/* Tên người chơi B: là máy thì lấy tên theo độ khó */
static const char *player_b_name(sqlite3_stmt *st)
{
    if (sqlite3_column_int(st, 1)) return ai_display_name(column_text(st, 2));
    return column_text(st, 6);
}

cJSON *match_repo_history_list(int user_id)
{
    const char *sql = MATCH_COLUMNS "WHERE m.player_a_id = ?1 OR m.player_b_id = ?1 ORDER BY m.match_id DESC LIMIT 100;";
    sqlite3_stmt *st = NULL;
    if (sqlite3_prepare_v2(db_get(), sql, -1, &st, NULL) != SQLITE_OK) return NULL;
    sqlite3_bind_int(st, 1, user_id);

    cJSON *list = cJSON_CreateArray();
    while (sqlite3_step(st) == SQLITE_ROW) {
        int i_am_a = sqlite3_column_int(st, 3) == user_id;
        cJSON *o = cJSON_CreateObject();
        cJSON_AddNumberToObject(o, "match_id", sqlite3_column_int(st, 0));
        cJSON_AddStringToObject(o, "opponent_name", i_am_a ? player_b_name(st) : column_text(st, 5));
        cJSON_AddBoolToObject(o, "is_ai", sqlite3_column_int(st, 1));
        add_int_or_null(o, "winner_id", st, 7);
        cJSON_AddStringToObject(o, "reason", column_text(st, 8));
        cJSON_AddNumberToObject(o, "started_at", sqlite3_column_int64(st, 9));
        cJSON_AddNumberToObject(o, "ended_at", sqlite3_column_int64(st, 10));
        cJSON_AddNumberToObject(o, "elo_change", sqlite3_column_int(st, i_am_a ? 11 : 12));
        cJSON_AddItemToArray(list, o);
    }
    sqlite3_finalize(st);
    return list;
}

/* Danh sách nước đi của một trận, theo thứ tự */
static cJSON *load_moves(int match_id)
{
    const char *sql = "SELECT move_no, shooter_id, row, col, result FROM Moves WHERE match_id = ? ORDER BY move_no;";
    sqlite3_stmt *st = NULL;
    cJSON *arr = cJSON_CreateArray();
    if (sqlite3_prepare_v2(db_get(), sql, -1, &st, NULL) != SQLITE_OK) return arr;
    sqlite3_bind_int(st, 1, match_id);
    while (sqlite3_step(st) == SQLITE_ROW) {
        cJSON *o = cJSON_CreateObject();
        cJSON_AddNumberToObject(o, "move_no", sqlite3_column_int(st, 0));
        add_int_or_null(o, "shooter_id", st, 1); /* NULL = máy bắn */
        cJSON_AddNumberToObject(o, "row", sqlite3_column_int(st, 2));
        cJSON_AddNumberToObject(o, "col", sqlite3_column_int(st, 3));
        cJSON_AddStringToObject(o, "result", column_text(st, 4));
        cJSON_AddItemToArray(arr, o);
    }
    sqlite3_finalize(st);
    return arr;
}

cJSON *match_repo_history_get(int match_id, int user_id)
{
    const char *sql = MATCH_COLUMNS "WHERE m.match_id = ? AND (m.player_a_id = ? OR m.player_b_id = ?);";
    sqlite3_stmt *st = NULL;
    if (sqlite3_prepare_v2(db_get(), sql, -1, &st, NULL) != SQLITE_OK) return NULL;
    sqlite3_bind_int(st, 1, match_id);
    sqlite3_bind_int(st, 2, user_id);
    sqlite3_bind_int(st, 3, user_id);

    if (sqlite3_step(st) != SQLITE_ROW) { /* không có, hoặc không phải trận của người hỏi */
        sqlite3_finalize(st);
        return NULL;
    }

    cJSON *o = cJSON_CreateObject();
    cJSON_AddNumberToObject(o, "match_id", sqlite3_column_int(st, 0));
    cJSON_AddBoolToObject(o, "is_ai", sqlite3_column_int(st, 1));
    cJSON_AddNumberToObject(o, "player_a_id", sqlite3_column_int(st, 3));
    add_int_or_null(o, "player_b_id", st, 4);
    cJSON_AddStringToObject(o, "player_a_name", column_text(st, 5));
    cJSON_AddStringToObject(o, "player_b_name", player_b_name(st));
    add_int_or_null(o, "winner_id", st, 7);
    cJSON_AddStringToObject(o, "reason", column_text(st, 8));
    cJSON_AddNumberToObject(o, "started_at", sqlite3_column_int64(st, 9));
    cJSON_AddNumberToObject(o, "ended_at", sqlite3_column_int64(st, 10));
    cJSON_AddNumberToObject(o, "elo_change_a", sqlite3_column_int(st, 11));
    cJSON_AddNumberToObject(o, "elo_change_b", sqlite3_column_int(st, 12));

    /* Vị trí tàu được lưu dạng chuỗi JSON -> đọc lại thành mảng */
    cJSON *ships_a = cJSON_Parse(column_text(st, 13));
    cJSON *ships_b = cJSON_Parse(column_text(st, 14));
    cJSON_AddItemToObject(o, "ships_a", ships_a != NULL ? ships_a : cJSON_CreateArray());
    cJSON_AddItemToObject(o, "ships_b", ships_b != NULL ? ships_b : cJSON_CreateArray());
    sqlite3_finalize(st);

    cJSON_AddItemToObject(o, "moves", load_moves(match_id));
    return o;
}
