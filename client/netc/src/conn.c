/*
 * Socket TCP không chặn, đóng gói và tách bản tin.
 */
#include <errno.h>
#include <fcntl.h>
#include <netdb.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <sys/socket.h>

#include "conn.h"

/* Đưa kết nối về trạng thái ban đầu, gọi một lần khi chương trình bắt đầu */
void conn_init(conn_t *c)
{
    c->fd = -1;
    c->state = CONN_CLOSED;
    c->in_len = 0;
    c->out_buf = NULL;
    c->out_len = 0;
    c->out_cap = 0;
}

/* Đặt socket ở chế độ không chặn. Trả -1 nếu lỗi */
static int set_nonblocking(int fd)
{
    int flags = fcntl(fd, F_GETFL, 0);
    if (flags < 0) return -1;
    return fcntl(fd, F_SETFL, flags | O_NONBLOCK);
}

/* Bắt đầu kết nối tới server. Trả 0 nếu đang kết nối hoặc đã xong, -1 nếu lỗi */
int conn_start(conn_t *c, const char *host, const char *port)
{
    conn_close(c);

    /* Đổi tên máy (vd "localhost") thành địa chỉ IPv4 */
    struct addrinfo hints;
    memset(&hints, 0, sizeof(hints));
    hints.ai_family = AF_INET;
    hints.ai_socktype = SOCK_STREAM;

    struct addrinfo *res = NULL;
    if (getaddrinfo(host, port, &hints, &res) != 0 || res == NULL) {
        return -1;
    }

    int fd = socket(res->ai_family, res->ai_socktype, res->ai_protocol);
    if (fd < 0) {
        freeaddrinfo(res);
        return -1;
    }

    /* Không chặn: connect() trả về ngay, vòng select() chờ kết quả */
    set_nonblocking(fd);

    /* Gửi ngay từng bản tin nhỏ, không gom gói (tắt thuật toán Nagle) */
    int one = 1;
    setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof(one));

    int rc = connect(fd, res->ai_addr, res->ai_addrlen);
    freeaddrinfo(res);

    if (rc == 0) {
        c->fd = fd;
        c->state = CONN_CONNECTED; /* kết nối localhost có thể xong ngay */
        return 0;
    }
    if (errno == EINPROGRESS) {
        c->fd = fd;
        c->state = CONN_CONNECTING; /* bắt tay 3 bước đang diễn ra */
        return 0;
    }
    close(fd);
    return -1;
}

/* Gọi khi select() báo socket ghi được. Trả 0 nếu đã kết nối xong, -1 nếu thất bại */
int conn_finish_connect(conn_t *c)
{
    /* Socket "ghi được" nghĩa là bắt tay đã xong - thành công hay thất bại thì xem SO_ERROR */
    int err = 0;
    socklen_t len = sizeof(err);
    if (getsockopt(c->fd, SOL_SOCKET, SO_ERROR, &err, &len) < 0 || err != 0) {
        errno = err;
        return -1;
    }
    c->state = CONN_CONNECTED;
    return 0;
}

/* Thêm một bản tin vào bộ đệm ghi. Trả -1 nếu bản tin quá lớn hoặc bộ đệm đầy */
int conn_queue(conn_t *c, const char *payload, size_t len)
{
    if (len == 0 || len > MAX_PAYLOAD_SIZE) {
        return -1;
    }

    size_t need = c->out_len + FRAME_HEADER_SIZE + len;
    if (need > OUT_BUF_LIMIT) {
        return -1;
    }

    /* Mở rộng bộ đệm ghi (gấp đôi cho tới khi đủ) */
    if (need > c->out_cap) {
        size_t new_cap = c->out_cap > 0 ? c->out_cap : 4096;
        while (new_cap < need) {
            new_cap *= 2;
        }
        unsigned char *p = realloc(c->out_buf, new_cap);
        if (p == NULL) {
            return -1;
        }
        c->out_buf = p;
        c->out_cap = new_cap;
    }

    /* 4 byte độ dài theo thứ tự byte mạng (big-endian), rồi tới JSON */
    uint32_t net_len = htonl((uint32_t)len);
    memcpy(c->out_buf + c->out_len, &net_len, FRAME_HEADER_SIZE);
    memcpy(c->out_buf + c->out_len + FRAME_HEADER_SIZE, payload, len);
    c->out_len = need;
    return 0;
}

/* Gửi dữ liệu trong bộ đệm ghi. Trả 0 nếu ổn (có thể chưa gửi hết), -1 nếu lỗi */
int conn_flush(conn_t *c)
{
    while (c->out_len > 0) {
        ssize_t n = send(c->fd, c->out_buf, c->out_len, MSG_NOSIGNAL);
        if (n < 0) {
            if (errno == EAGAIN || errno == EWOULDBLOCK) {
                return 0; /* bộ đệm gửi của hệ điều hành đầy, chờ select() báo ghi được */
            }
            if (errno == EINTR) continue;
            return -1;
        }
        /* Gửi được n byte: dời phần còn lại lên đầu */
        memmove(c->out_buf, c->out_buf + n, c->out_len - (size_t)n);
        c->out_len -= (size_t)n;
    }
    return 0;
}

/* Đọc dữ liệu từ server, nối vào cuối in_buf. Trả về số byte đọc được,
 * hoặc READ_CLOSED, READ_ERROR, READ_AGAIN (chưa có dữ liệu) */
int conn_read(conn_t *c)
{
    size_t space = IN_BUF_SIZE - c->in_len;
    if (space == 0) {
        return READ_ERROR; /* không thể xảy ra nếu luôn gọi conn_extract sau mỗi lần đọc */
    }

    ssize_t n = recv(c->fd, c->in_buf + c->in_len, space, 0);
    if (n > 0) {
        c->in_len += (size_t)n;
        return (int)n;
    }
    if (n == 0) {
        return READ_CLOSED; /* server đóng kết nối */
    }
    if (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR) {
        return READ_AGAIN;
    }
    return READ_ERROR;
}

/* Lấy một bản tin hoàn chỉnh từ in_buf, chép vào out.
 * Trả về FRAME_OK, FRAME_NEED_MORE (chưa đủ dữ liệu) hoặc FRAME_ERROR (độ dài sai) */
int conn_extract(conn_t *c, char *out, size_t *out_len)
{
    /* Chưa đủ 4 byte header */
    if (c->in_len < FRAME_HEADER_SIZE) {
        return FRAME_NEED_MORE;
    }

    uint32_t net_len;
    memcpy(&net_len, c->in_buf, FRAME_HEADER_SIZE);
    uint32_t payload_len = ntohl(net_len);
    if (payload_len == 0 || payload_len > MAX_PAYLOAD_SIZE) {
        return FRAME_ERROR;
    }

    /* Có header nhưng chưa nhận đủ phần JSON */
    size_t frame_len = FRAME_HEADER_SIZE + payload_len;
    if (c->in_len < frame_len) {
        return FRAME_NEED_MORE;
    }

    memcpy(out, c->in_buf + FRAME_HEADER_SIZE, payload_len);
    out[payload_len] = '\0';
    *out_len = payload_len;

    /* Xoá bản tin vừa lấy, phần dư (bản tin dính liền phía sau) dời lên đầu */
    memmove(c->in_buf, c->in_buf + frame_len, c->in_len - frame_len);
    c->in_len -= frame_len;
    return FRAME_OK;
}

/* Đóng socket và xoá dữ liệu trong bộ đệm, sau đó có thể gọi conn_start lại */
void conn_close(conn_t *c)
{
    if (c->fd >= 0) {
        close(c->fd);
    }
    c->fd = -1;
    c->state = CONN_CLOSED;
    c->in_len = 0;
    c->out_len = 0; /* bản tin chưa gửi kịp bị bỏ: server không còn nhớ kết nối này */
}
