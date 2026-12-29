/*
 * Tách / đóng gói bản tin "4 byte độ dài + JSON".
 */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <arpa/inet.h>

#include "framing.h"

/* Lấy một bản tin hoàn chỉnh ra khỏi in_buf, chép vào out.
 * Trả về: FRAME_OK lấy được, FRAME_NEED_MORE chưa đủ dữ liệu, FRAME_ERROR độ dài sai */
int framing_extract(client_t *c, char *out, size_t *out_len)
{
    /* Chưa đủ 4 byte header */
    if (c->in_len < FRAME_HEADER_SIZE) {
        return FRAME_NEED_MORE;
    }

    /* Đọc độ dài: dùng memcpy vì in_buf có thể không căn lề 4 byte */
    uint32_t net_len;
    memcpy(&net_len, c->in_buf, FRAME_HEADER_SIZE);
    uint32_t payload_len = ntohl(net_len);

    /* Độ dài vô lí: không biết bản tin sau bắt đầu ở đâu nên phải ngắt kết nối */
    if (payload_len == 0 || payload_len > MAX_PAYLOAD_SIZE) {
        return FRAME_ERROR;
    }

    /* Có header nhưng chưa nhận đủ phần JSON */
    size_t frame_len = FRAME_HEADER_SIZE + payload_len;
    if (c->in_len < frame_len) {
        return FRAME_NEED_MORE;
    }

    /* Chép phần JSON ra, thêm '\0' để dùng như chuỗi C */
    memcpy(out, c->in_buf + FRAME_HEADER_SIZE, payload_len);
    out[payload_len] = '\0';
    *out_len = payload_len;

    /* Xoá bản tin vừa lấy, phần dư (bản tin dính liền phía sau) dời lên đầu */
    memmove(c->in_buf, c->in_buf + frame_len, c->in_len - frame_len);
    c->in_len -= frame_len;
    return FRAME_OK;
}

/* Thêm 4 byte độ dài + JSON vào cuối out_buf, conn_flush sẽ gửi sau.
 * Trả 0 nếu ổn, -1 nếu bản tin quá lớn hoặc bộ đệm đầy */
int framing_queue(client_t *c, const char *payload, size_t len)
{
    if (len == 0 || len > MAX_PAYLOAD_SIZE) {
        return -1;
    }

    size_t need = c->out_len + FRAME_HEADER_SIZE + len;
    if (need > OUT_BUF_LIMIT) {
        return -1; /* client không đọc kịp -> để caller quyết định đóng */
    }

    /* Mở rộng bộ đệm ghi (gấp đôi cho đến khi đủ) */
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

    /* htonl đổi độ dài sang big-endian để máy nào đọc cũng ra cùng một số */
    uint32_t net_len = htonl((uint32_t)len);
    memcpy(c->out_buf + c->out_len, &net_len, FRAME_HEADER_SIZE);
    memcpy(c->out_buf + c->out_len + FRAME_HEADER_SIZE, payload, len);
    c->out_len = need;
    return 0;
}
