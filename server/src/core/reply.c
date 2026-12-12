/*
 * reply.c - Tạo và xếp hàng gửi các bản tin JSON.
 *
 * Người làm: Nguyễn Minh Quân (mục 2 - khung giao thức)
 * Định dạng bản tin: docs/protocol.md mục 2. Mô tả từng hàm: include/reply.h
 */
#include "reply.h"

int reply_send_json(client_t *c, cJSON *msg)
{
    (void)c;
    (void)msg;
    /* TODO(Quân): cJSON_PrintUnformatted -> framing_queue; lỗi thì c->should_close = 1 */
    return -1;
}

void reply_ok(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)c;
    (void)type;
    (void)req_id;
    /* TODO(Quân): {"type", "req_id", "ok": true, "data"} rồi reply_send_json */
    cJSON_Delete(data); /* hàm nhận quyền sở hữu data */
}

void reply_error(client_t *c, const char *type, int req_id, const char *code, const char *message)
{
    (void)c;
    (void)type;
    (void)req_id;
    (void)code;
    (void)message;
    /* TODO(Quân): {"type", "req_id", "ok": false, "error": {"code", "message"}} */
}

void reply_event(client_t *c, const char *type, cJSON *data)
{
    (void)c;
    (void)type;
    /* TODO(Quân): {"type", "data"} (không có req_id) */
    cJSON_Delete(data);
}

void reply_not_implemented(client_t *c, const char *type, int req_id)
{
    reply_error(c, type, req_id, "NOT_IMPLEMENTED", "Chuc nang chua duoc cai dat");
}
