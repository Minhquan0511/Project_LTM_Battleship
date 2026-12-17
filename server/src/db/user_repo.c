/*
 * user_repo.c - Truy vấn bảng Users.
 *
 * Người làm: Nguyễn Minh Quân (mục 3, 4)
 *
 * Luôn dùng sqlite3_prepare_v2 + sqlite3_bind_* (không ghép chuỗi SQL)
 * để tránh SQL injection.
 */
#include "db.h"
#include <stdio.h>

int user_repo_find_by_username(const char *username, user_record_t *out)
{
    sqlite3_stmt *s = NULL;
    const char *sql = "SELECT user_id,username,password_hash,salt,elo,wins,losses FROM Users WHERE username=?";
    if (sqlite3_prepare_v2(db_get(), sql, -1, &s, NULL) != SQLITE_OK) return -1;
    sqlite3_bind_text(s, 1, username, -1, SQLITE_TRANSIENT);
    int rc = sqlite3_step(s);
    if (rc == SQLITE_ROW) {
        out->user_id = sqlite3_column_int(s, 0);
        snprintf(out->username, sizeof(out->username), "%s", sqlite3_column_text(s, 1));
        snprintf(out->password_hash, sizeof(out->password_hash), "%s", sqlite3_column_text(s, 2));
        snprintf(out->salt, sizeof(out->salt), "%s", sqlite3_column_text(s, 3));
        out->elo = sqlite3_column_int(s, 4);
        out->wins = sqlite3_column_int(s, 5);
        out->losses = sqlite3_column_int(s, 6);
    }
    sqlite3_finalize(s);
    return rc == SQLITE_ROW ? 0 : rc == SQLITE_DONE ? 1 : -1;
}

int user_repo_create(const char *username, const char *password_hash,
                     const char *salt, int elo)
{
    sqlite3_stmt *s = NULL;
    const char *sql = "INSERT INTO Users(username,password_hash,salt,elo) VALUES(?,?,?,?)";
    if (sqlite3_prepare_v2(db_get(), sql, -1, &s, NULL) != SQLITE_OK) return -1;
    sqlite3_bind_text(s, 1, username, -1, SQLITE_TRANSIENT);
    sqlite3_bind_text(s, 2, password_hash, -1, SQLITE_TRANSIENT);
    sqlite3_bind_text(s, 3, salt, -1, SQLITE_TRANSIENT);
    sqlite3_bind_int(s, 4, elo);
    int rc = sqlite3_step(s);
    sqlite3_finalize(s);
    return rc == SQLITE_DONE ? (int)sqlite3_last_insert_rowid(db_get()) : -1;
}
