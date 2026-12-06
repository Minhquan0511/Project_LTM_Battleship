/*
 * db.c - Mở SQLite và tạo bảng từ sql/schema.sql.
 *
 * Lưu ý: mọi lệnh SQLite chạy ngay trong luồng select(), nên mỗi truy vấn
 * phải ngắn. Với số người chơi của bài tập lớn thì không vấn đề gì.
 */
#include <stdio.h>
#include <stdlib.h>

#include "db.h"
#include "log.h"

static sqlite3 *g_db = NULL;

/* Đọc toàn bộ nội dung file vào chuỗi cấp phát động (caller free) */
static char *read_whole_file(const char *path)
{
    FILE *f = fopen(path, "rb");
    if (f == NULL) {
        return NULL;
    }
    fseek(f, 0, SEEK_END);
    long size = ftell(f);
    fseek(f, 0, SEEK_SET);

    char *buf = malloc((size_t)size + 1);
    if (buf != NULL) {
        size_t n = fread(buf, 1, (size_t)size, f);
        buf[n] = '\0';
    }
    fclose(f);
    return buf;
}

int db_init(const char *db_file, const char *schema_file)
{
    if (sqlite3_open(db_file, &g_db) != SQLITE_OK) {
        log_write(LOG_ERROR, -1, -1, NULL, "khong mo duoc %s: %s", db_file, sqlite3_errmsg(g_db));
        return -1;
    }

    /* Bật ràng buộc khoá ngoại (SQLite mặc định tắt) */
    sqlite3_exec(g_db, "PRAGMA foreign_keys = ON;", NULL, NULL, NULL);

    char *schema = read_whole_file(schema_file);
    if (schema == NULL) {
        log_write(LOG_ERROR, -1, -1, NULL, "khong doc duoc file schema %s", schema_file);
        return -1;
    }

    char *err = NULL;
    int rc = sqlite3_exec(g_db, schema, NULL, NULL, &err);
    free(schema);
    if (rc != SQLITE_OK) {
        log_write(LOG_ERROR, -1, -1, NULL, "loi tao bang: %s", err);
        sqlite3_free(err);
        return -1;
    }

    log_write(LOG_INFO, -1, -1, NULL, "da mo database %s", db_file);
    return 0;
}

void db_close(void)
{
    if (g_db != NULL) {
        sqlite3_close(g_db);
        g_db = NULL;
    }
}

sqlite3 *db_get(void)
{
    return g_db;
}
