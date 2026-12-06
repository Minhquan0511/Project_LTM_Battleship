/*
 * match_repo.c - Lưu kết quả trận, nước đi và lịch sử.
 *
 * Người làm: Đào Bảo Trâm (mục 12, 13)
 *
 * Khi trận kết thúc, gọi theo thứ tự:
 *   match_repo_begin()
 *   INSERT INTO Matches ...           (lấy match_id bằng sqlite3_last_insert_rowid)
 *   INSERT INTO Moves ... (mỗi nước)  (dùng chung một prepared statement, reset sau mỗi lần)
 *   UPDATE Users SET elo, wins/losses (chỉ trận người - người)
 *   match_repo_commit()
 * Bất kì bước nào lỗi -> match_repo_rollback().
 */
#include <stddef.h>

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

/* TODO(Trâm): match_repo_save_result(...), match_repo_list_by_user(...),
 *             match_repo_get_replay(...) - khai báo thêm trong db.h */
