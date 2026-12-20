/*
 * db.h - Kết nối SQLite và các hàm truy vấn.
 */
#ifndef DB_H
#define DB_H

#include <sqlite3.h>
#include "cJSON.h"
#include "match.h"

/* Mở database và chạy file schema (CREATE TABLE IF NOT EXISTS ...) */
int db_init(const char *db_file, const char *schema_file);
void db_close(void);
sqlite3 *db_get(void);

/* ---------- db/user_repo.c (Quân) ---------- */
typedef struct {
    int user_id;
    char username[32];
    char password_hash[129];
    char salt[65];
    int elo;
    int wins;
    int losses;
} user_record_t;

int user_repo_find_by_username(const char *username, user_record_t *out);
int user_repo_create(const char *username, const char *password_hash,
                     const char *salt, int elo);
/* Thêm vào arr các object {rank, user_id, username, elo, wins, losses}, xếp theo ELO.
 * user_id = 0: top `limit` người; user_id > 0: chỉ người đó. Trả 0 hoặc -1 nếu lỗi. */
int user_repo_ranked(int user_id, int limit, cJSON *arr);

/* ---------- db/match_repo.c (Trâm - mục 12, 13) ---------- */
int match_repo_begin(void);
int match_repo_commit(void);
int match_repo_rollback(void);

/* Mã trận tiếp theo = MAX(match_id) + 1, để không trùng trận đã lưu */
int match_repo_next_id(void);

/* ELO của user trong bảng Users, -1 nếu không có */
int match_repo_user_elo(int user_id);

/* Lưu Matches + Moves + cập nhật Users (ELO, thắng/thua) trong MỘT transaction.
 * Lỗi ở bất kì bước nào -> ROLLBACK, trả -1. Thành công trả 0. */
int match_repo_save(const match_t *m, int winner_index, const char *reason,
                    const int elo_change[2], long ended_at);

/* HISTORY_LIST: mảng các trận của user, mới nhất trước. NULL nếu lỗi SQL. */
cJSON *match_repo_history_list(int user_id);

/* HISTORY_GET: dữ liệu xem lại. NULL nếu không có hoặc không phải trận của user. */
cJSON *match_repo_history_get(int match_id, int user_id);

#endif
