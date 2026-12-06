/*
 * user_repo.c - Truy vấn bảng Users.
 *
 * Người làm: Nguyễn Minh Quân (mục 3, 4)
 *
 * Luôn dùng sqlite3_prepare_v2 + sqlite3_bind_* (không ghép chuỗi SQL)
 * để tránh SQL injection.
 */
#include "db.h"

int user_repo_find_by_username(const char *username, user_record_t *out)
{
    (void)username;
    (void)out;
    /* TODO(Quân): SELECT ... FROM Users WHERE username = ?
     * trả 0 nếu tìm thấy, 1 nếu không có, -1 nếu lỗi */
    return 1;
}

int user_repo_create(const char *username, const char *password_hash,
                     const char *salt, int elo)
{
    (void)username; (void)password_hash; (void)salt; (void)elo;
    /* TODO(Quân): INSERT INTO Users(...) VALUES (?, ?, ?, ?); trả user_id mới hoặc -1 */
    return -1;
}
