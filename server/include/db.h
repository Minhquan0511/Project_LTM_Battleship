/*
 * db.h - Kết nối SQLite và các hàm truy vấn.
 */
#ifndef DB_H
#define DB_H

#include <sqlite3.h>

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

/* TODO(Quân) */
int user_repo_find_by_username(const char *username, user_record_t *out);
int user_repo_create(const char *username, const char *password_hash,
                     const char *salt, int elo);

/* ---------- db/match_repo.c (Trâm - mục 12, 13) ---------- */
/* TODO(Trâm): lưu Matches + Moves + cập nhật ELO trong MỘT transaction.
 * Lỗi ở bất kì bước nào -> ROLLBACK. */
int match_repo_begin(void);
int match_repo_commit(void);
int match_repo_rollback(void);

#endif
