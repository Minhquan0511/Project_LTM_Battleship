/*
 * reply.c - Tạo và xếp hàng gửi các bản tin JSON.
 *
 * Các hàm ở đây chỉ đưa dữ liệu vào out_buf; việc gửi thật sự do vòng
 * select() trong main.c thực hiện (conn_flush).
 */
#include <stdlib.h>
#include <string.h>

#include "reply.h"
#include "framing.h"
#include "log.h"

int reply_send_json(client_t *c, cJSON *msg)
{
    if (c == NULL || c->should_close) {
        return -1;
    }

    char *text = cJSON_PrintUnformatted(msg);
    if (text == NULL) {
        return -1;
    }

    int r = framing_queue(c, text, strlen(text));
    if (r != 0) {
        log_write(LOG_WARNING, c->conn_id, c->user_id, NULL,
                  "bo dem ghi day hoac ban tin qua lon, dong ket noi");
        c->should_close = 1;
        c->out_len = 0; /* client cham: dong ngay, khong cho gui buffer da day */
    }
    free(text);
    return r;
}

/* Tạo khung bản tin chung {"type":..., "req_id":...} */
static cJSON *make_envelope(const char *type, int req_id)
{
    cJSON *msg = cJSON_CreateObject();
    cJSON_AddStringToObject(msg, "type", type);
    if (req_id != NO_REQ_ID) {
        cJSON_AddNumberToObject(msg, "req_id", req_id);
    }
    return msg;
}

void reply_ok(client_t *c, const char *type, int req_id, cJSON *data)
{
    cJSON *msg = make_envelope(type, req_id);
    cJSON_AddBoolToObject(msg, "ok", 1);
    cJSON_AddItemToObject(msg, "data", data != NULL ? data : cJSON_CreateObject());
    reply_send_json(c, msg);
    cJSON_Delete(msg);
}

void reply_error(client_t *c, const char *type, int req_id,
                 const char *code, const char *message)
{
    cJSON *msg = make_envelope(type, req_id);
    cJSON_AddBoolToObject(msg, "ok", 0);
    cJSON *err = cJSON_AddObjectToObject(msg, "error");
    cJSON_AddStringToObject(err, "code", code);
    cJSON_AddStringToObject(err, "message", message != NULL ? message : "");
    reply_send_json(c, msg);
    cJSON_Delete(msg);

    log_write(LOG_WARNING, c->conn_id, c->user_id, type, "tra loi loi %s", code);
}

void reply_event(client_t *c, const char *type, cJSON *data)
{
    cJSON *msg = make_envelope(type, NO_REQ_ID);
    cJSON_AddItemToObject(msg, "data", data != NULL ? data : cJSON_CreateObject());
    reply_send_json(c, msg);
    cJSON_Delete(msg);
}

void reply_not_implemented(client_t *c, const char *type, int req_id)
{
    reply_error(c, type, req_id, "NOT_IMPLEMENTED", "Chuc nang chua duoc cai dat");
}
