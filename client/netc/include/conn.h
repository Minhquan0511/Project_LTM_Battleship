/*
 * conn.h - Một kết nối TCP từ client tới server Battleship.
 *
 * Gồm: socket không chặn, bộ đệm đọc / ghi, đóng gói và tách bản tin
 * "4 byte độ dài (big-endian) + JSON". Giống server/src/net/framing.c.
 */
#ifndef CONN_H
#define CONN_H

#include <stddef.h>

/* Phải khớp với server/include/common.h */
#define FRAME_HEADER_SIZE 4
#define MAX_PAYLOAD_SIZE (64 * 1024)
#define IN_BUF_SIZE (FRAME_HEADER_SIZE + MAX_PAYLOAD_SIZE)
#define OUT_BUF_LIMIT (1024 * 1024)

typedef enum {
    CONN_CLOSED,     /* chưa có socket */
    CONN_CONNECTING, /* đã gọi connect(), đang chờ bắt tay TCP xong */
    CONN_CONNECTED   /* gửi / nhận được */
} conn_state_t;

typedef struct {
    int fd;
    conn_state_t state;

    unsigned char in_buf[IN_BUF_SIZE]; /* byte đã nhận nhưng chưa đủ thành bản tin */
    size_t in_len;

    unsigned char *out_buf; /* byte chờ gửi (send() có thể chỉ gửi được một phần) */
    size_t out_len;
    size_t out_cap;
} conn_t;

/* Kết quả của conn_extract */
#define FRAME_OK 1
#define FRAME_NEED_MORE 0
#define FRAME_ERROR (-1)

/* Kết quả của conn_read */
#define READ_CLOSED 0
#define READ_ERROR (-1)
#define READ_AGAIN (-2)

void conn_init(conn_t *c);

/* Bắt đầu kết nối (không chặn). 0 = đang kết nối hoặc đã xong, -1 = lỗi */
int conn_start(conn_t *c, const char *host, const char *port);

/* Gọi khi socket đang kết nối báo "ghi được": 0 = kết nối xong, -1 = thất bại */
int conn_finish_connect(conn_t *c);

/* Đóng gói payload và thêm vào bộ đệm ghi. -1 nếu quá lớn hoặc bộ đệm đầy */
int conn_queue(conn_t *c, const char *payload, size_t len);

/* Gửi bớt bộ đệm ghi. 0 = ổn (có thể còn dư), -1 = lỗi socket */
int conn_flush(conn_t *c);

/* Đọc thêm byte vào in_buf. Trả về số byte đọc được, READ_CLOSED, READ_ERROR hoặc READ_AGAIN */
int conn_read(conn_t *c);

/* Lấy một bản tin trọn vẹn ra out (cỡ ít nhất MAX_PAYLOAD_SIZE + 1), thêm '\0' ở cuối */
int conn_extract(conn_t *c, char *out, size_t *out_len);

/* Đóng socket, xoá bộ đệm. Gọi nhiều lần không sao */
void conn_close(conn_t *c);

#endif
