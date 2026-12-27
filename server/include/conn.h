/*
 * Quản lí các kết nối TCP của client.
 *
 * Mỗi client có một bộ đệm đọc để gom dữ liệu cho đủ một bản tin, và một
 * bộ đệm ghi để giữ phần dữ liệu send() chưa gửi hết.
 * Bảng client dùng fd làm chỉ số nên tìm rất nhanh.
 */
#ifndef CONN_H
#define CONN_H

#include <stddef.h>
#include <time.h>
#include <netinet/in.h>
#include "common.h"

typedef struct client {
    int fd;                           /* socket của client                     */
    int conn_id;                      /* số thứ tự kết nối, dùng cho log       */
    char ip[INET_ADDRSTRLEN];         /* địa chỉ IP client                     */
    int port;                         /* cổng phía client                      */

    unsigned char in_buf[IN_BUF_SIZE];/* bộ đệm đọc                            */
    size_t in_len;                    /* số byte đang có trong in_buf          */

    unsigned char *out_buf;           /* bộ đệm ghi (cấp phát động)            */
    size_t out_len;                   /* số byte chờ gửi                       */
    size_t out_cap;                   /* dung lượng đã cấp phát                */

    int user_id;                      /* NO_USER nếu chưa đăng nhập            */
    time_t last_recv_time;            /* lần cuối nhận được dữ liệu            */
    int should_close;                 /* 1 = gửi hết out_buf rồi đóng          */
    const char *close_reason;         /* vì sao đóng, chỉ dùng cho log         */
} client_t;

/* Khởi tạo bảng client (gọi một lần lúc khởi động) */
void conn_table_init(void);

/* accept() một kết nối mới từ listen_fd. Trả về client mới hoặc NULL. */
client_t *conn_accept(int listen_fd);

/* Lấy client theo fd, NULL nếu fd không phải client */
client_t *conn_get(int fd);

/* Đọc dữ liệu từ socket vào in_buf.
 * Trả về: > 0 số byte đọc được, 0 client đóng kết nối,
 *         -1 lỗi, -2 tạm thời chưa có dữ liệu (EAGAIN). */
int conn_read(client_t *c);

/* Gửi dữ liệu trong out_buf. Trả về 0 nếu ổn, -1 nếu lỗi socket. */
int conn_flush(client_t *c);

/* Đóng socket và giải phóng client */
void conn_close(client_t *c);

/* Duyệt qua tất cả client đang kết nối */
void conn_foreach(void (*fn)(client_t *c, void *arg), void *arg);

/* Đóng tất cả kết nối (khi tắt server) */
void conn_close_all(void);

#endif
