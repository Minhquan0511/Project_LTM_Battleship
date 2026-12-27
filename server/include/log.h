/*
 * Ghi log server. Mỗi dòng có dạng:
 *   2026-12-03 10:40:00.123 | INFO    | conn=3 | user=12 | type=GAME_FIRE | nội dung
 *
 * Không ghi mật khẩu, session_id đầy đủ hoặc vị trí tàu khi trận đang diễn ra.
 */
#ifndef LOG_H
#define LOG_H

#include <stddef.h>
#include "cJSON.h"

typedef enum {
    LOG_INFO,
    LOG_WARNING,
    LOG_ERROR
} log_level_t;

/* Mở file log (ghi nối tiếp). Chỉ khi không mở được file mới in ra stderr. */
void log_init(const char *path);
void log_close(void);

/* conn_id / user_id < 0 sẽ được in thành "-"; msg_type có thể là NULL. */
void log_write(log_level_t level, int conn_id, int user_id,
               const char *msg_type, const char *fmt, ...);

/* Ghi nội dung data vào buf thành "ten=gia_tri ..." để đưa vào log.
 * Mật khẩu và session_id thành ***, mảng (tàu, danh sách) chỉ ghi số phần tử. */
const char *log_json(const cJSON *data, char *buf, size_t size);

#endif
