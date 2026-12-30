/*
 * Chương trình chính của server Battleship.
 *
 * Chỉ dùng một luồng. Mỗi vòng lặp, select() chờ tới khi có việc rồi:
 *   - nhận client mới
 *   - đọc dữ liệu từ client, tách thành bản tin và xử lí
 *   - gửi tiếp dữ liệu còn chờ
 *   - xử lí các hạn đã tới (hết giờ lượt, mất kết nối, ...)
 *
 * Cách chạy:  ./bin/server [đường dẫn server.conf]
 */
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <string.h>
#include <errno.h>
#include <signal.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <netinet/in.h>

#include "config.h"
#include "log.h"
#include "conn.h"
#include "framing.h"
#include "reply.h"
#include "dispatcher.h"
#include "session.h"
#include "timers.h"
#include "db.h"

/* Cờ dừng server, được đặt bởi signal handler (Ctrl+C) */
static volatile sig_atomic_t g_running = 1;

/* Chạy khi bấm Ctrl+C hoặc bị kill: chỉ đổi cờ, vòng lặp trong main sẽ tự dừng */
static void on_signal_stop(int sig)
{
    (void)sig;
    g_running = 0;
}

/* Tạo socket lắng nghe ở chế độ không chặn trên cổng port */
static int create_listen_socket(int port, int backlog)
{
    int listen_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (listen_fd < 0) {
        perror("socket");
        return -1;
    }

    /* Cho phép bind lại cổng ngay sau khi tắt server */
    int opt = 1;
    setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    /* INADDR_ANY: nhận kết nối tới mọi địa chỉ IP của máy */
    struct sockaddr_in server_addr;
    memset(&server_addr, 0, sizeof(server_addr));
    server_addr.sin_family = AF_INET;
    server_addr.sin_addr.s_addr = htonl(INADDR_ANY);
    server_addr.sin_port = htons((unsigned short)port);

    if (bind(listen_fd, (struct sockaddr *)&server_addr, sizeof(server_addr)) < 0) {
        perror("bind");
        close(listen_fd);
        return -1;
    }
    if (listen(listen_fd, backlog) < 0) {
        perror("listen");
        close(listen_fd);
        return -1;
    }

    /* Không chặn: accept() trả về EAGAIN khi hết kết nối chờ */
    int flags = fcntl(listen_fd, F_GETFL, 0);
    if (listen_fd >= FD_SETSIZE || flags < 0 ||
        fcntl(listen_fd, F_SETFL, flags | O_NONBLOCK) < 0) {
        close(listen_fd);
        return -1;
    }
    return listen_fd;
}

/* Đóng client: báo cho tầng phiên trước, sau đó mới đóng socket */
static void drop_client(client_t *c, const char *reason)
{
    log_write(LOG_INFO, c->conn_id, c->user_id, NULL,
              "ngat ket noi %s:%d (%s), lan cuoi nhan du lieu %ld giay truoc",
              c->ip, c->port, reason, (long)(time(NULL) - c->last_recv_time));
    session_on_disconnect(c);
    conn_close(c);
}

/* Socket của client đọc được: nhận dữ liệu và xử lí mọi bản tin hoàn chỉnh */
static void handle_readable(client_t *c)
{
    /* Bộ đệm tạm chứa một bản tin JSON (static để không chiếm stack 64 KB) */
    static char json_buf[MAX_PAYLOAD_SIZE + 1];

    int n = conn_read(c);
    if (n == 0) {
        c->should_close = 1; /* client đã đóng: gửi hết phản hồi rồi mới đóng */
        c->close_reason = "client dong ket noi";
        return;
    }
    if (n == -1) {
        drop_client(c, "loi recv");
        return;
    }
    if (n == -2) {
        return; /* chưa có dữ liệu thật sự, bỏ qua */
    }

    /* Một lần recv() có thể chứa nhiều bản tin -> lặp đến khi hết */
    while (!c->should_close) {
        size_t json_len = 0;
        int r = framing_extract(c, json_buf, &json_len);
        if (r == FRAME_NEED_MORE) {
            break;
        }
        if (r == FRAME_ERROR) {
            log_write(LOG_WARNING, c->conn_id, c->user_id, NULL,
                      "do dai ban tin khong hop le, dong ket noi");
            reply_error(c, "ERROR", NO_REQ_ID, "MESSAGE_TOO_LARGE",
                        "Ban tin rong hoac vuot qua kich thuoc cho phep");
            c->should_close = 1; /* gửi xong lỗi rồi đóng */
            c->close_reason = "ban tin sai do dai";
            break;
        }
        dispatcher_handle(c, json_buf, json_len);
    }
}

int main(int argc, char **argv)
{
    /* Đọc cấu hình, không có file thì dùng giá trị mặc định */
    const char *config_path = (argc > 1) ? argv[1] : "server.conf";
    if (config_load(config_path, &g_config) != 0) {
        fprintf(stderr, "Khong doc duoc %s, dung cau hinh mac dinh\n", config_path);
    }

    /* Ghi vào socket đã bị đóng sẽ sinh SIGPIPE và giết tiến trình -> bỏ qua */
    signal(SIGPIPE, SIG_IGN);
    signal(SIGINT, on_signal_stop);
    signal(SIGTERM, on_signal_stop);

    log_init(g_config.log_file);
    log_packet_init(g_config.packet_log_file);
    srand((unsigned)time(NULL)); /* cho AI và bố trí tàu ngẫu nhiên */

    if (db_init(g_config.db_file, g_config.schema_file) != 0) {
        log_write(LOG_ERROR, -1, -1, NULL, "khong khoi tao duoc database");
        log_close();
        return 1;
    }

    int listen_fd = create_listen_socket(g_config.port, g_config.backlog);
    if (listen_fd < 0) {
        db_close();
        log_close();
        return 1;
    }

    conn_table_init();
    log_write(LOG_INFO, -1, -1, NULL, "server dang lang nghe tren cong %d", g_config.port);

    while (g_running) {
        /* read_fds: các socket chờ đọc, write_fds: các socket chờ ghi.
         * select() ghi đè hai tập này nên mỗi vòng phải tạo lại từ đầu */
        fd_set read_fds, write_fds;
        FD_ZERO(&read_fds);
        FD_ZERO(&write_fds);
        FD_SET(listen_fd, &read_fds);
        int max_fd = listen_fd;

        /* Đăng kí các client: luôn theo dõi đọc, chỉ theo dõi ghi khi có dữ liệu chờ */
        for (int fd = 0; fd < FD_SETSIZE; fd++) {
            client_t *c = conn_get(fd);
            if (c == NULL) {
                continue;
            }
            if (!c->should_close) {
                FD_SET(fd, &read_fds);
            }
            if (c->out_len > 0) {
                FD_SET(fd, &write_fds);
            }
            if (fd > max_fd) {
                max_fd = fd;
            }
        }

        /* Không có dữ liệu thì select() vẫn thức dậy đúng lúc hạn gần nhất tới */
        int timeout_ms = timers_next_timeout_ms();
        struct timeval tv;
        tv.tv_sec = timeout_ms / 1000;
        tv.tv_usec = (timeout_ms % 1000) * 1000;

        /* Ngủ tới khi có socket đọc / ghi được hoặc hết timeout */
        int ready = select(max_fd + 1, &read_fds, &write_fds, NULL, &tv);
        if (ready < 0) {
            if (errno == EINTR) {
                continue; /* bị ngắt bởi signal, kiểm tra lại g_running */
            }
            log_write(LOG_ERROR, -1, -1, NULL, "loi select: %s", strerror(errno));
            break;
        }

        /* Nhận hết các kết nối mới */
        if (FD_ISSET(listen_fd, &read_fds)) {
            for (int i = 0; i < 100 && conn_accept(listen_fd) != NULL; i++) {
                /* conn_accept đã tự ghi log */
            }
        }

        /* Đọc / ghi cho từng client */
        for (int fd = 0; fd <= max_fd; fd++) {
            client_t *c = conn_get(fd);
            if (c == NULL) {
                continue;
            }
            if (FD_ISSET(fd, &read_fds)) {
                handle_readable(c);
                c = conn_get(fd); /* có thể đã bị đóng trong handle_readable */
                if (c == NULL) {
                    continue;
                }
            }
            /* Gửi luôn phản hồi vừa tạo, không đợi tới vòng sau */
            if (FD_ISSET(fd, &write_fds) || c->out_len > 0) {
                if (conn_flush(c) != 0) {
                    drop_client(c, "loi send");
                    continue;
                }
            }
            /* Client bị đánh dấu đóng và đã gửi hết dữ liệu */
            if (c->should_close && c->out_len == 0) {
                drop_client(c, c->close_reason != NULL ? c->close_reason : "server chu dong dong");
            }
        }

        /* Xử lí các hạn đã tới */
        timers_tick(timers_now_ms());
    }

    /* Ra khỏi vòng lặp: dọn dẹp rồi thoát */
    log_write(LOG_INFO, -1, -1, NULL, "server dang tat");
    conn_close_all();
    close(listen_fd);
    db_close();
    log_close();
    return 0;
}
