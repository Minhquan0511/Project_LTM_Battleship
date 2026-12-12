/*
 * log.c - Ghi log server.
 *
 * Người làm: Nguyễn Minh Quân (mục 11 - ghi log)
 * Định dạng mỗi dòng: include/log.h
 */
#include "log.h"

void log_init(const char *path)
{
    (void)path; /* TODO(Quân): fopen(path, "a"); không mở được thì chỉ in ra stderr */
}

void log_close(void)
{
    /* TODO(Quân) */
}

void log_write(log_level_t level, int conn_id, int user_id, const char *msg_type, const char *fmt, ...)
{
    (void)level;
    (void)conn_id;
    (void)user_id;
    (void)msg_type;
    (void)fmt;
    /* TODO(Quân): "thời gian | LEVEL | conn=.. | user=.. | type=.. | nội dung"
     * ghi vào file và stderr (dùng va_list + vfprintf) */
}
