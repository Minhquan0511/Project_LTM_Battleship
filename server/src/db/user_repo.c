/*
 * Truy vấn bảng Users.
 * Dùng sqlite3_bind_* để truyền giá trị, không ghép chuỗi, để tránh SQL injection.
 */
#include "db.h"
#include <stdio.h>

/* Tìm tài khoản theo tên, ghi thông tin vào out.
 * Trả về 0 nếu tìm thấy, 1 nếu không có, -1 nếu lỗi database */
int user_repo_find_by_username(const char *username, user_record_t *out)
{
    sqlite3_stmt *s = NULL;
    const char *sql = "SELECT user_id,username,password_hash,salt,elo,wins,losses FROM Users WHERE username=?";
    if (sqlite3_prepare_v2(db_get(), sql, -1, &s, NULL) != SQLITE_OK) return -1;
    sqlite3_bind_text(s, 1, username, -1, SQLITE_TRANSIENT);
    /* SQLITE_ROW: có một dòng kết quả, chép từng cột vào out */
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

/* Thêm tài khoản mới. Trả về user_id vừa tạo, -1 nếu lỗi (ví dụ trùng tên) */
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

/* Lấy xếp hạng theo ELO, thêm từng người vào mảng arr.
 * user_id = 0: lấy top limit người, user_id > 0: chỉ lấy hạng của người đó.
 * Trả 0 nếu ổn, -1 nếu lỗi */
int user_repo_ranked(int user_id, int limit, cJSON *arr)
{
    sqlite3_stmt *s = NULL;
    /* RANK() đánh số hạng theo ELO giảm dần, bằng ELO thì cùng hạng.
     * Phải xếp hạng tất cả trước rồi mới lọc theo user_id thì hạng mới đúng */
    const char *sql = "SELECT * FROM (SELECT RANK() OVER (ORDER BY elo DESC) AS rank,"
                      " user_id, username, elo, wins, losses FROM Users)"
                      " WHERE ?1 = 0 OR user_id = ?1 ORDER BY rank, user_id LIMIT ?2";
    static const char *cols[] = { "rank", "user_id", "username", "elo", "wins", "losses" };
    if (sqlite3_prepare_v2(db_get(), sql, -1, &s, NULL) != SQLITE_OK) return -1;
    sqlite3_bind_int(s, 1, user_id);
    sqlite3_bind_int(s, 2, limit);
    int rc;
    while ((rc = sqlite3_step(s)) == SQLITE_ROW) {
        cJSON *o = cJSON_CreateObject();
        for (int i = 0; i < 6; i++) {
            /* Cột thứ 2 (username) là chuỗi, các cột còn lại là số */
            if (i == 2) cJSON_AddStringToObject(o, cols[i], (const char *)sqlite3_column_text(s, i));
            else cJSON_AddNumberToObject(o, cols[i], sqlite3_column_int(s, i));
        }
        cJSON_AddItemToArray(arr, o);
    }
    sqlite3_finalize(s);
    return rc == SQLITE_DONE ? 0 : -1;
}
