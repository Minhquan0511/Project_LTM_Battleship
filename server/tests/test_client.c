/*
 * test_client.c - Client dòng lệnh để test server khi chưa có giao diện.
 *
 * Cách dùng:  ./bin/test_client [host] [port]
 * Mỗi dòng gõ vào là một bản tin JSON, ví dụ:
 *   {"type":"PING","req_id":1}
 *   {"type":"ECHO","req_id":2,"data":{"hello":"world"}}
 *   {"type":"AUTH_LOGIN","req_id":3,"data":{"username":"tram","password":"123456"}}
 * Client tự thêm 4 byte độ dài và in mọi bản tin server gửi về.
 *
 * Dùng select() trên stdin + socket nên vừa gõ vừa nhận được sự kiện
 * server tự đẩy (ví dụ lời mời thách đấu).
 */
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <unistd.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <arpa/inet.h>
#include <netdb.h>

#include "common.h"

/* Gửi đủ len byte (send có thể gửi thiếu) */
static int send_all(int fd, const void *buf, size_t len)
{
    const unsigned char *p = buf;
    while (len > 0) {
        ssize_t n = send(fd, p, len, 0);
        if (n <= 0) {
            return -1;
        }
        p += n;
        len -= (size_t)n;
    }
    return 0;
}

static int send_frame(int fd, const char *json)
{
    size_t len = strlen(json);
    uint32_t net_len = htonl((uint32_t)len);
    if (send_all(fd, &net_len, sizeof(net_len)) != 0) return -1;
    return send_all(fd, json, len);
}

static int connect_to(const char *host, const char *port)
{
    struct addrinfo hints, *res;
    memset(&hints, 0, sizeof(hints));
    hints.ai_family = AF_INET;
    hints.ai_socktype = SOCK_STREAM;
    if (getaddrinfo(host, port, &hints, &res) != 0) {
        fprintf(stderr, "Khong phan giai duoc %s\n", host);
        return -1;
    }
    int fd = socket(res->ai_family, res->ai_socktype, 0);
    if (fd >= 0 && connect(fd, res->ai_addr, res->ai_addrlen) != 0) {
        perror("connect");
        close(fd);
        fd = -1;
    }
    freeaddrinfo(res);
    return fd;
}

int main(int argc, char **argv)
{
    const char *host = argc > 1 ? argv[1] : "127.0.0.1";
    const char *port = argc > 2 ? argv[2] : "5500";

    int fd = connect_to(host, port);
    if (fd < 0) {
        return 1;
    }
    printf("Da ket noi %s:%s. Go JSON roi Enter, Ctrl+D de thoat.\n", host, port);

    static unsigned char in_buf[IN_BUF_SIZE];
    size_t in_len = 0;
    char line[MAX_PAYLOAD_SIZE];

    for (;;) {
        fd_set rfds;
        FD_ZERO(&rfds);
        FD_SET(STDIN_FILENO, &rfds);
        FD_SET(fd, &rfds);
        if (select(fd + 1, &rfds, NULL, NULL, NULL) < 0) {
            perror("select");
            break;
        }

        /* Người dùng gõ một dòng -> gửi một bản tin */
        if (FD_ISSET(STDIN_FILENO, &rfds)) {
            if (fgets(line, sizeof(line), stdin) == NULL) {
                break; /* Ctrl+D */
            }
            line[strcspn(line, "\r\n")] = '\0';
            if (line[0] != '\0' && send_frame(fd, line) != 0) {
                fprintf(stderr, "Gui that bai\n");
                break;
            }
        }

        /* Server gửi dữ liệu -> gom vào bộ đệm, in từng bản tin hoàn chỉnh */
        if (FD_ISSET(fd, &rfds)) {
            ssize_t n = recv(fd, in_buf + in_len, sizeof(in_buf) - in_len, 0);
            if (n <= 0) {
                printf("Server da dong ket noi\n");
                break;
            }
            in_len += (size_t)n;

            while (in_len >= FRAME_HEADER_SIZE) {
                uint32_t net_len;
                memcpy(&net_len, in_buf, FRAME_HEADER_SIZE);
                uint32_t payload_len = ntohl(net_len);
                if (payload_len > MAX_PAYLOAD_SIZE) {
                    fprintf(stderr, "Ban tin qua lon\n");
                    close(fd);
                    return 1;
                }
                if (in_len < FRAME_HEADER_SIZE + payload_len) {
                    break;
                }
                printf("<< %.*s\n", (int)payload_len, (char *)in_buf + FRAME_HEADER_SIZE);
                fflush(stdout);
                size_t frame_len = FRAME_HEADER_SIZE + payload_len;
                memmove(in_buf, in_buf + frame_len, in_len - frame_len);
                in_len -= frame_len;
            }
        }
    }

    close(fd);
    return 0;
}
