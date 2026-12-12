/*
 * framing.c - Tách / đóng gói bản tin "4 byte độ dài + JSON".
 *
 * Người làm: Nguyễn Minh Quân (mục 1 - truyền dòng)
 * Mô tả từng hàm: include/framing.h
 */
#include "framing.h"

int framing_extract(client_t *c, char *out, size_t *out_len)
{
    (void)c;
    (void)out;
    (void)out_len;
    /* TODO(Quân):
     *  - chưa đủ 4 byte header           -> FRAME_NEED_MORE
     *  - độ dài = 0 hoặc > MAX_PAYLOAD    -> FRAME_ERROR
     *  - chưa đủ phần JSON                -> FRAME_NEED_MORE
     *  - đủ: chép ra out, thêm '\0', xoá khỏi in_buf (memmove) -> FRAME_OK */
    return FRAME_NEED_MORE;
}

int framing_queue(client_t *c, const char *payload, size_t len)
{
    (void)c;
    (void)payload;
    (void)len;
    /* TODO(Quân): thêm htonl(len) + payload vào out_buf (mở rộng bộ đệm,
     * không vượt OUT_BUF_LIMIT) */
    return -1;
}
