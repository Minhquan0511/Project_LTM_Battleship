/*
 * bsnet - chương trình mạng của client. Electron chạy nó như một tiến trình con:
 *     bin/bsnet <host> <port>
 *
 * Nói chuyện với server qua TCP: mỗi bản tin = 4 byte độ dài (big-endian) + JSON.
 * Nói chuyện với Electron qua stdin / stdout, mỗi dòng là một JSON:
 *   stdin : bản tin cần gửi server, vd {"type":"GAME_FIRE",...}
 *   stdout: {"kind":"status","state":"connecting|connected|disconnected","detail":"...","host":"...","port":5500}
 *           {"kind":"message","msg":{...bản tin server gửi...}}
 *           {"kind":"ping","ms":24}   thời gian từ lúc gửi PING tới lúc nhận PONG
 *
 * Gửi PING mỗi 5 giây, quá 15 giây không nhận được gì thì coi như mất kết nối.
 * Mất kết nối thì tự kết nối lại (chờ 1s, 2s, 4s, 8s, tối đa 10s) và gửi AUTH_RESUME
 * để vào lại phiên cũ. Electron đóng stdin thì chương trình kết thúc.
 */
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include <sys/select.h>

#include "cJSON.h"
#include "conn.h"

/* Các khoảng thời gian (mili giây): gửi PING mỗi 5 giây, 15 giây không nhận được gì
 * thì coi như mất kết nối, chờ kết nối tối đa 5 giây, thử lại sau 1 tới 10 giây */
#define PING_INTERVAL_MS 5000
#define DEAD_AFTER_MS 15000
#define CONNECT_TIMEOUT_MS 5000
#define RECONNECT_MIN_MS 1000
#define RECONNECT_MAX_MS 10000

#define SESSION_ID_MAX 128
#define FIRST_INTERNAL_REQ_ID 1000000 /* req_id cho bản tin bsnet tự gửi (PING, AUTH_RESUME) */

/* Một dòng từ stdin = một bản tin JSON, dài tối đa MAX_PAYLOAD_SIZE */
#define LINE_BUF_SIZE (MAX_PAYLOAD_SIZE + 2)

/* Địa chỉ server, có thể đổi bằng tham số dòng lệnh */
static const char *g_host = "127.0.0.1";
static const char *g_port = "5500";

static conn_t g_conn;

/* Các mốc thời gian (mili giây) theo now_ms().
 * g_reconnect_delay_ms: lần sau phải chờ bao lâu mới thử kết nối lại */
static long long g_reconnect_delay_ms = RECONNECT_MIN_MS;
static long long g_reconnect_at_ms = 0;   /* khi đang CLOSED: lúc thử kết nối lại */
static long long g_connect_deadline_ms = 0; /* khi đang CONNECTING: hết hạn bắt tay */
static long long g_last_recv_ms = 0;     /* lần cuối nhận được dữ liệu từ server */
static long long g_next_ping_ms = 0;     /* lúc gửi PING tiếp theo */
static long long g_ping_sent_ms = 0;     /* lúc gửi PING gần nhất, để tính RTT */
static int g_ping_req_id = 0;            /* req_id của PING gần nhất */

static char g_session_id[SESSION_ID_MAX] = ""; /* rỗng = chưa đăng nhập */
static int g_internal_req_id = FIRST_INTERNAL_REQ_ID;

static char g_line_buf[LINE_BUF_SIZE]; /* dữ liệu stdin chưa thành dòng trọn vẹn */
static size_t g_line_len = 0;

static char g_payload[MAX_PAYLOAD_SIZE + 1]; /* một bản tin vừa tách ra từ socket */

/* Đồng hồ đơn điệu: chỉ đi tới, không đổi khi chỉnh giờ máy */
static long long now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (long long)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

/* In một object JSON thành một dòng rồi xoá object */
static void print_line(cJSON *obj)
{
    char *text = cJSON_PrintUnformatted(obj);
    cJSON_Delete(obj);
    if (text == NULL) return;

    fputs(text, stdout);
    fputc('\n', stdout);
    fflush(stdout); /* đẩy ngay, Electron đọc theo từng dòng */
    free(text);
}

/* Báo trạng thái kết nối cho giao diện: connecting, connected hoặc disconnected */
static void emit_status(const char *state, const char *detail)
{
    cJSON *obj = cJSON_CreateObject();
    cJSON_AddStringToObject(obj, "kind", "status");
    cJSON_AddStringToObject(obj, "state", state);
    cJSON_AddStringToObject(obj, "detail", detail);
    cJSON_AddStringToObject(obj, "host", g_host);
    cJSON_AddNumberToObject(obj, "port", atoi(g_port));
    print_line(obj);
}

/* Chuyển một bản tin của server lên giao diện. Hàm nhận quyền sở hữu msg */
static void emit_message(cJSON *msg)
{
    cJSON *obj = cJSON_CreateObject();
    cJSON_AddStringToObject(obj, "kind", "message");
    cJSON_AddItemToObject(obj, "msg", msg);
    print_line(obj);
}

/* Báo thời gian phản hồi (ms) cho giao diện */
static void emit_ping(long long rtt_ms)
{
    cJSON *obj = cJSON_CreateObject();
    cJSON_AddStringToObject(obj, "kind", "ping");
    cJSON_AddNumberToObject(obj, "ms", (double)rtt_ms);
    print_line(obj);
}

/* Đưa payload vào bộ đệm ghi rồi gửi luôn. -1 nếu không gửi được */
static int send_payload(const char *payload, size_t len)
{
    if (g_conn.state != CONN_CONNECTED) return -1;
    if (conn_queue(&g_conn, payload, len) < 0) return -1;
    return conn_flush(&g_conn);
}

/* Gửi một bản tin bsnet tự tạo. Hàm xoá msg */
static void send_json(cJSON *msg)
{
    char *text = cJSON_PrintUnformatted(msg);
    cJSON_Delete(msg);
    if (text == NULL) return;
    send_payload(text, strlen(text));
    free(text);
}

/* Gửi PING, nhớ lại thời điểm và req_id để tính thời gian khi nhận PONG */
static void send_ping(long long now)
{
    g_ping_sent_ms = now;
    g_ping_req_id = g_internal_req_id++;

    cJSON *msg = cJSON_CreateObject();
    cJSON_AddStringToObject(msg, "type", "PING");
    cJSON_AddNumberToObject(msg, "req_id", g_ping_req_id);
    send_json(msg);
}

/* Kết nối lại xong mà trước đó đã đăng nhập thì xin khôi phục phiên */
static void send_auth_resume(void)
{
    cJSON *msg = cJSON_CreateObject();
    cJSON_AddStringToObject(msg, "type", "AUTH_RESUME");
    cJSON_AddNumberToObject(msg, "req_id", g_internal_req_id++);
    cJSON *data = cJSON_AddObjectToObject(msg, "data");
    cJSON_AddStringToObject(data, "session_id", g_session_id);
    send_json(msg);
}

/* Gọi khi vừa kết nối xong: đặt lại các mốc thời gian, báo giao diện,
 * trước đó đã đăng nhập thì xin vào lại phiên cũ */
static void on_connected(long long now)
{
    g_reconnect_delay_ms = RECONNECT_MIN_MS;
    g_last_recv_ms = now;
    g_next_ping_ms = now; /* đo ping ngay khi vừa kết nối */
    emit_status("connected", "");

    if (g_session_id[0] != '\0') {
        send_auth_resume();
    }
}

/* Gọi khi mất kết nối hoặc kết nối thất bại: đóng socket và hẹn giờ kết nối lại
 * (mỗi lần thất bại chờ lâu gấp đôi, tối đa 10 giây) */
static void on_lost(long long now, const char *reason)
{
    int was_connected = (g_conn.state == CONN_CONNECTED);
    conn_close(&g_conn);

    if (was_connected) {
        emit_status("disconnected", reason);
    }

    long long delay = g_reconnect_delay_ms;
    g_reconnect_delay_ms = delay * 2 > RECONNECT_MAX_MS ? RECONNECT_MAX_MS : delay * 2;
    g_reconnect_at_ms = now + delay;

    char detail[64];
    snprintf(detail, sizeof(detail), "thu lai sau %llds", delay / 1000);
    emit_status("disconnected", detail);
}

/* Thử kết nối tới server */
static void start_connect(long long now)
{
    emit_status("connecting", "");

    if (conn_start(&g_conn, g_host, g_port) < 0) {
        on_lost(now, strerror(errno));
        return;
    }
    /* Kết nối xong ngay thì chạy tiếp, không thì đặt hạn chờ */
    if (g_conn.state == CONN_CONNECTED) {
        on_connected(now);
    } else {
        g_connect_deadline_ms = now + CONNECT_TIMEOUT_MS;
    }
}

/* Nhớ / xoá session_id theo các phản hồi đăng nhập */
static void track_session(const cJSON *msg, const char *type)
{
    int ok = cJSON_IsTrue(cJSON_GetObjectItem(msg, "ok"));

    if (strcmp(type, "AUTH_LOGIN") == 0 && ok) {
        const cJSON *data = cJSON_GetObjectItem(msg, "data");
        const cJSON *sid = cJSON_GetObjectItem(data, "session_id");
        if (cJSON_IsString(sid) && strlen(sid->valuestring) < SESSION_ID_MAX) {
            strcpy(g_session_id, sid->valuestring);
        }
    } else if (strcmp(type, "AUTH_LOGOUT") == 0 && ok) {
        g_session_id[0] = '\0';
    } else if ((strcmp(type, "AUTH_RESUME") == 0 && !ok) || strcmp(type, "SESSION_KICKED") == 0) {
        g_session_id[0] = '\0'; /* phiên đã hết hạn hoặc bị thiết bị khác thay -> phải đăng nhập lại */
    }
}

/* Xử lí một bản tin. -1 nếu không phải JSON hợp lệ (giao thức hỏng -> ngắt kết nối) */
static int handle_server_message(const char *payload, long long now)
{
    cJSON *msg = cJSON_Parse(payload);
    const cJSON *type = cJSON_GetObjectItem(msg, "type");
    if (msg == NULL || !cJSON_IsString(type)) {
        cJSON_Delete(msg);
        return -1;
    }

    /* PONG chỉ dùng để đo thời gian phản hồi, không chuyển lên giao diện */
    if (strcmp(type->valuestring, "PONG") == 0) {
        const cJSON *req_id = cJSON_GetObjectItem(msg, "req_id");
        if (cJSON_IsNumber(req_id) && req_id->valueint == g_ping_req_id) {
            emit_ping(now - g_ping_sent_ms);
        }
        cJSON_Delete(msg);
        return 0;
    }

    track_session(msg, type->valuestring);
    emit_message(msg);
    return 0;
}

/* Socket đọc được: nhận byte, tách hết các bản tin trọn vẹn */
static void on_socket_readable(long long now)
{
    int n = conn_read(&g_conn);
    if (n == READ_AGAIN) return;
    if (n == READ_CLOSED) {
        on_lost(now, "server dong ket noi");
        return;
    }
    if (n == READ_ERROR) {
        on_lost(now, strerror(errno));
        return;
    }

    g_last_recv_ms = now;

    size_t len = 0;
    int rc;
    while ((rc = conn_extract(&g_conn, g_payload, &len)) == FRAME_OK) {
        if (handle_server_message(g_payload, now) < 0) {
            on_lost(now, "ban tin sai dinh dang");
            return;
        }
    }
    if (rc == FRAME_ERROR) {
        on_lost(now, "ban tin qua lon");
    }
}

/* Xử lí một dòng Electron gửi xuống: kiểm tra rồi gửi lên server */
static void handle_stdin_line(char *line)
{
    size_t len = strlen(line);
    if (len > 0 && line[len - 1] == '\r') line[--len] = '\0';
    if (len == 0) return;

    /* Chỉ gửi JSON hợp lệ có "type", để server không nhận rác */
    cJSON *msg = cJSON_Parse(line);
    int valid = cJSON_IsString(cJSON_GetObjectItem(msg, "type"));
    cJSON_Delete(msg);
    if (!valid) {
        fprintf(stderr, "[bsnet] bo qua dong khong hop le tu stdin\n");
        return;
    }

    if (send_payload(line, len) < 0) {
        /* Electron chỉ gửi khi đã thấy "connected"; lỡ đúng lúc mất mạng thì bản tin bị bỏ */
        fprintf(stderr, "[bsnet] chua ket noi, bo qua ban tin\n");
    }
}

/* stdin đọc được: ghép thành từng dòng. Trả về 0 khi Electron đã đóng stdin */
static int on_stdin_readable(void)
{
    ssize_t n = read(STDIN_FILENO, g_line_buf + g_line_len, LINE_BUF_SIZE - 1 - g_line_len);
    if (n == 0) return 0;
    if (n < 0) return (errno == EINTR || errno == EAGAIN) ? 1 : 0;
    g_line_len += (size_t)n;

    /* Xử lí mọi dòng trọn vẹn trong bộ đệm */
    size_t start = 0;
    for (size_t i = 0; i < g_line_len; i++) {
        if (g_line_buf[i] == '\n') {
            g_line_buf[i] = '\0';
            handle_stdin_line(g_line_buf + start);
            start = i + 1;
        }
    }
    /* Giữ lại phần chưa thành dòng, chờ lần đọc sau */
    memmove(g_line_buf, g_line_buf + start, g_line_len - start);
    g_line_len -= start;

    if (g_line_len == LINE_BUF_SIZE - 1) {
        fprintf(stderr, "[bsnet] dong qua dai, bo qua\n");
        g_line_len = 0;
    }
    return 1;
}

/* Hạn chót gần nhất cần xử lí, tuỳ trạng thái kết nối */
static long long next_deadline(void)
{
    switch (g_conn.state) {
    case CONN_CLOSED:
        return g_reconnect_at_ms;
    case CONN_CONNECTING:
        return g_connect_deadline_ms;
    case CONN_CONNECTED: {
        /* Việc nào tới trước: gửi PING tiếp theo hay kết luận mất kết nối */
        long long dead_at = g_last_recv_ms + DEAD_AFTER_MS;
        return g_next_ping_ms < dead_at ? g_next_ping_ms : dead_at;
    }
    }
    return 0;
}

/* Xử lí các hạn chót đã tới */
static void handle_timers(long long now)
{
    switch (g_conn.state) {
    case CONN_CLOSED:
        if (now >= g_reconnect_at_ms) {
            start_connect(now);
        }
        break;
    case CONN_CONNECTING:
        if (now >= g_connect_deadline_ms) {
            on_lost(now, "het thoi gian ket noi");
        }
        break;
    case CONN_CONNECTED:
        /* Rút dây mạng thì TCP không báo gì: chỉ biết nhờ lâu không nhận được PONG */
        if (now - g_last_recv_ms > DEAD_AFTER_MS) {
            on_lost(now, "khong nhan duoc gi qua lau");
        } else if (now >= g_next_ping_ms) {
            send_ping(now);
            g_next_ping_ms = now + PING_INTERVAL_MS;
        }
        break;
    }
}

int main(int argc, char *argv[])
{
    if (argc >= 2) g_host = argv[1];
    if (argc >= 3) g_port = argv[2];

    /* Electron thoát giữa chừng thì ghi stdout báo lỗi chứ không giết tiến trình */
    signal(SIGPIPE, SIG_IGN);

    conn_init(&g_conn);
    start_connect(now_ms());

    int running = 1;
    while (running) {
        fd_set readfds;
        fd_set writefds;
        FD_ZERO(&readfds);
        FD_ZERO(&writefds);
        FD_SET(STDIN_FILENO, &readfds);
        int max_fd = STDIN_FILENO;

        if (g_conn.state == CONN_CONNECTING) {
            FD_SET(g_conn.fd, &writefds); /* bắt tay xong thì socket "ghi được" */
        } else if (g_conn.state == CONN_CONNECTED) {
            FD_SET(g_conn.fd, &readfds);
            if (g_conn.out_len > 0) {
                FD_SET(g_conn.fd, &writefds); /* còn byte chưa gửi hết */
            }
        }
        if (g_conn.fd > max_fd) max_fd = g_conn.fd;

        /* Ngủ tới khi có dữ liệu HOẶC tới hạn chót gần nhất */
        long long wait = next_deadline() - now_ms();
        if (wait < 0) wait = 0;
        struct timeval tv;
        tv.tv_sec = (time_t)(wait / 1000);
        tv.tv_usec = (suseconds_t)((wait % 1000) * 1000);

        int ready = select(max_fd + 1, &readfds, &writefds, NULL, &tv);
        if (ready < 0) {
            if (errno == EINTR) continue;
            perror("select");
            break;
        }

        long long now = now_ms();

        if (FD_ISSET(STDIN_FILENO, &readfds)) {
            running = on_stdin_readable();
        }

        /* Đang kết nối mà socket ghi được: xem kết nối thành công hay thất bại */
        if (g_conn.state == CONN_CONNECTING && FD_ISSET(g_conn.fd, &writefds)) {
            if (conn_finish_connect(&g_conn) == 0) {
                on_connected(now);
            } else {
                on_lost(now, strerror(errno));
            }
        } else if (g_conn.state == CONN_CONNECTED) {
            if (FD_ISSET(g_conn.fd, &readfds)) {
                on_socket_readable(now);
            }
            /* Kiểm tra lại vì on_socket_readable có thể vừa đóng kết nối */
            if (g_conn.state == CONN_CONNECTED && FD_ISSET(g_conn.fd, &writefds)) {
                if (conn_flush(&g_conn) < 0) {
                    on_lost(now, strerror(errno));
                }
            }
        }

        handle_timers(now);
    }

    conn_close(&g_conn);
    free(g_conn.out_buf);
    return 0;
}
