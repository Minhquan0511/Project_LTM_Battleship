/*
 * conn.c - Bảng client, accept / recv / send / close.
 *
 * Người làm: Nguyễn Minh Quân (mục 2 - vào/ra socket)
 * Mô tả từng hàm: include/conn.h
 */
#include "conn.h"

void conn_table_init(void)
{
    /* TODO(Quân): bảng client đánh chỉ số theo fd (kích thước FD_SETSIZE) */
}

client_t *conn_accept(int listen_fd)
{
    (void)listen_fd;
    /* TODO(Quân): accept(), từ chối fd >= FD_SETSIZE, đặt O_NONBLOCK,
     * cấp phát client_t, gán conn_id, ip, port, user_id = NO_USER */
    return NULL;
}

client_t *conn_get(int fd)
{
    (void)fd;
    return NULL; /* TODO(Quân) */
}

int conn_read(client_t *c)
{
    (void)c;
    /* TODO(Quân): recv() nối vào in_buf, cập nhật last_recv_time.
     * Trả > 0 / 0 (client đóng) / -1 (lỗi) / -2 (EAGAIN) */
    return -1;
}

int conn_flush(client_t *c)
{
    (void)c;
    /* TODO(Quân): send(..., MSG_NOSIGNAL) phần trong out_buf, gửi thiếu thì
     * dời phần còn lại lên đầu, EAGAIN thì chờ select() báo ghi được */
    return -1;
}

void conn_close(client_t *c)
{
    (void)c; /* TODO(Quân): xoá khỏi bảng, close(fd), free(out_buf), free(c) */
}

void conn_foreach(void (*fn)(client_t *c, void *arg), void *arg)
{
    (void)fn;
    (void)arg; /* TODO(Quân): gọi fn cho mọi client đang kết nối */
}

void conn_close_all(void)
{
    /* TODO(Quân) */
}
