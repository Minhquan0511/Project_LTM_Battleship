/*
 * Bảng client, nhận kết nối, đọc, gửi và đóng socket.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <arpa/inet.h>

#include "conn.h"
#include "log.h"

/* g_clients[fd] = client đang dùng fd đó, NULL nếu trống.
 * select() chỉ hỗ trợ fd < FD_SETSIZE nên bảng có đúng kích thước đó. */
static client_t *g_clients[FD_SETSIZE];
/* Số thứ tự của kết nối tiếp theo, chỉ dùng để ghi log */
static int g_next_conn_id = 1;

/* Đặt mọi ô trong bảng về trống, gọi một lần khi server khởi động */
void conn_table_init(void)
{
    memset(g_clients, 0, sizeof(g_clients));
}

/* Lấy client theo fd, NULL nếu không có */
client_t *conn_get(int fd)
{
    if (fd < 0 || fd >= FD_SETSIZE) {
        return NULL;
    }
    return g_clients[fd];
}

/* Nhận một kết nối mới và thêm vào bảng. Trả NULL nếu không còn ai chờ hoặc có lỗi */
client_t *conn_accept(int listen_fd)
{
    struct sockaddr_in client_addr;
    socklen_t addr_len = sizeof(client_addr);

    int fd = accept(listen_fd, (struct sockaddr *)&client_addr, &addr_len);
    /* EAGAIN nghĩa là đã nhận hết các kết nối đang chờ, không phải lỗi */
    if (fd < 0) {
        if (errno != EAGAIN && errno != EWOULDBLOCK) {
            log_write(LOG_ERROR, -1, -1, NULL, "loi accept: %s", strerror(errno));
        }
        return NULL;
    }

    /* fd quá lớn thì select() không theo dõi được -> từ chối */
    if (fd >= FD_SETSIZE) {
        log_write(LOG_WARNING, -1, -1, NULL, "qua nhieu ket noi, tu choi fd=%d", fd);
        close(fd);
        return NULL;
    }

    /* Cấp phát thông tin cho client mới, mọi trường ban đầu bằng 0 */
    client_t *c = calloc(1, sizeof(client_t));
    if (c == NULL) {
        close(fd);
        return NULL;
    }

    /* Socket client cũng để không chặn, để send()/recv() không bao giờ treo server */
    int flags = fcntl(fd, F_GETFL, 0);
    if (flags < 0 || fcntl(fd, F_SETFL, flags | O_NONBLOCK) < 0) {
        close(fd);
        free(c);
        return NULL;
    }

    c->fd = fd;
    c->conn_id = g_next_conn_id++;
    inet_ntop(AF_INET, &client_addr.sin_addr, c->ip, sizeof(c->ip));
    c->port = ntohs(client_addr.sin_port);
    c->user_id = NO_USER;
    c->last_recv_time = time(NULL);
    g_clients[fd] = c;

    log_write(LOG_INFO, c->conn_id, -1, NULL, "ket noi moi tu %s:%d", c->ip, c->port);
    return c;
}

/* Đọc dữ liệu client gửi, nối vào cuối in_buf.
 * Trả về: > 0 số byte đọc được, 0 client đã đóng kết nối,
 *         -1 lỗi, -2 hiện chưa có dữ liệu */
int conn_read(client_t *c)
{
    size_t space = IN_BUF_SIZE - c->in_len;
    if (space == 0) {
        /* Không xảy ra nếu framing hoạt động đúng: bộ đệm đủ cho bản tin lớn nhất */
        return -1;
    }

    ssize_t n = recv(c->fd, c->in_buf + c->in_len, space, 0);
    if (n > 0) {
        c->in_len += (size_t)n;
        /* Ghi lại thời điểm để biết client còn sống (xem check_ping_timeout) */
        c->last_recv_time = time(NULL);
        return (int)n;
    }
    if (n == 0) {
        return 0;
    }
    if (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR) {
        return -2;
    }
    return -1;
}

/* Gửi dữ liệu đang chờ trong out_buf. Trả 0 nếu ổn (có thể chưa gửi hết),
 * -1 nếu lỗi socket */
int conn_flush(client_t *c)
{
    while (c->out_len > 0) {
        /* MSG_NOSIGNAL: không sinh SIGPIPE nếu client đã đóng */
        ssize_t n = send(c->fd, c->out_buf, c->out_len, MSG_NOSIGNAL);
        if (n > 0) {
            /* Gửi được một phần: dời phần còn lại lên đầu bộ đệm */
            memmove(c->out_buf, c->out_buf + n, c->out_len - (size_t)n);
            c->out_len -= (size_t)n;
            continue;
        }
        if (n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK)) {
            return 0; /* bộ đệm kernel đầy, chờ select() báo ghi được */
        }
        if (n < 0 && errno == EINTR) {
            continue;
        }
        return -1;
    }
    return 0;
}

/* Đóng socket, bỏ client khỏi bảng và giải phóng bộ nhớ */
void conn_close(client_t *c)
{
    if (c == NULL) {
        return;
    }
    if (c->fd >= 0 && c->fd < FD_SETSIZE) {
        g_clients[c->fd] = NULL;
    }
    close(c->fd);
    free(c->out_buf);
    free(c);
}

/* Gọi hàm fn cho từng client đang kết nối */
void conn_foreach(void (*fn)(client_t *c, void *arg), void *arg)
{
    for (int fd = 0; fd < FD_SETSIZE; fd++) {
        if (g_clients[fd] != NULL) {
            fn(g_clients[fd], arg);
        }
    }
}

/* Đóng mọi kết nối khi tắt server */
void conn_close_all(void)
{
    for (int fd = 0; fd < FD_SETSIZE; fd++) {
        if (g_clients[fd] != NULL) {
            conn_close(g_clients[fd]);
        }
    }
}
