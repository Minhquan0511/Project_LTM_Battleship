/*
 * framing.h - Đóng gói / tách bản tin trên luồng TCP.
 *
 *   +----------------------+---------------------------+
 *   | 4 byte độ dài (BE)   | JSON (độ dài byte ở trên) |
 *   +----------------------+---------------------------+
 *
 * TCP là luồng byte, không giữ ranh giới bản tin. Một lần recv() có thể
 * nhận được nửa bản tin, hoặc hai bản tin dính nhau. Vì vậy dữ liệu luôn
 * được gom vào in_buf rồi mới cắt.
 */
#ifndef FRAMING_H
#define FRAMING_H

#include <stddef.h>
#include "conn.h"

/* Kết quả của framing_extract */
#define FRAME_OK         1   /* đã lấy được một bản tin                 */
#define FRAME_NEED_MORE  0   /* chưa đủ dữ liệu, chờ recv() tiếp        */
#define FRAME_ERROR     -1   /* độ dài bằng 0 hoặc vượt MAX_PAYLOAD_SIZE */

/* Lấy một bản tin hoàn chỉnh ra khỏi c->in_buf.
 * out phải có ít nhất MAX_PAYLOAD_SIZE + 1 byte; kết quả kết thúc bằng '\0'.
 * Phần đã lấy được xoá khỏi in_buf. */
int framing_extract(client_t *c, char *out, size_t *out_len);

/* Thêm một bản tin (header + payload) vào c->out_buf.
 * Trả về 0 nếu ổn, -1 nếu bản tin quá lớn hoặc bộ đệm ghi đã đầy. */
int framing_queue(client_t *c, const char *payload, size_t len);

#endif
