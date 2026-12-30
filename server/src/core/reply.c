/*
 * Tạo các bản tin JSON và đưa vào bộ đệm ghi.
 * Việc gửi thật do vòng select() trong main.c thực hiện (conn_flush).
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "reply.h"
#include "framing.h"
#include "log.h"

/* Ghi log một bản tin gửi đi: phản hồi, lỗi hoặc sự kiện. Bỏ qua PONG vì quá nhiều */
static void log_sent(const client_t *c, const cJSON *msg, size_t len)
{
    const char *type = cJSON_GetStringValue(cJSON_GetObjectItemCaseSensitive(msg, "type"));
    const cJSON *req_id = cJSON_GetObjectItemCaseSensitive(msg, "req_id");
    const cJSON *err = cJSON_GetObjectItemCaseSensitive(msg, "error");
    if (type != NULL && strcmp(type, "PONG") == 0) return;
    log_packet("GUI", c->conn_id, c->user_id, msg, len);

    char head[48] = "GUI su kien";
    if (cJSON_IsNumber(req_id)) {
        snprintf(head, sizeof(head), "GUI %s req_id=%d", err != NULL ? "LOI" : "ok", req_id->valueint);
    } else if (err != NULL) {
        snprintf(head, sizeof(head), "GUI LOI");
    }
    char text[400];
    log_write(err != NULL ? LOG_WARNING : LOG_INFO, c->conn_id, c->user_id, type, "%s %zuB: %s", head, len,
              log_json(err != NULL ? err : cJSON_GetObjectItemCaseSensitive(msg, "data"), text, sizeof(text)));
}

/* Đổi JSON thành chuỗi rồi đưa vào bộ đệm ghi của client.
 * Trả 0 nếu ổn, -1 nếu client đang bị đóng hoặc bộ đệm đầy */
int reply_send_json(client_t *c, cJSON *msg)
{
    if (c == NULL || c->should_close) {
        return -1;
    }

    char *text = cJSON_PrintUnformatted(msg);
    if (text == NULL) {
        return -1;
    }

    log_sent(c, msg, strlen(text));
    int r = framing_queue(c, text, strlen(text));
    if (r != 0) {
        log_write(LOG_WARNING, c->conn_id, c->user_id, NULL,
                  "bo dem ghi day hoac ban tin qua lon, dong ket noi");
        c->should_close = 1;
        c->out_len = 0; /* client nhận quá chậm: đóng ngay, bỏ dữ liệu chờ gửi */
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

/* Trả lời thành công: {"type", "req_id", "ok": true, "data"} */
void reply_ok(client_t *c, const char *type, int req_id, cJSON *data)
{
    cJSON *msg = make_envelope(type, req_id);
    cJSON_AddBoolToObject(msg, "ok", 1);
    cJSON_AddItemToObject(msg, "data", data != NULL ? data : cJSON_CreateObject());
    reply_send_json(c, msg);
    cJSON_Delete(msg);
}

/* Trả lời lỗi: {"type", "req_id", "ok": false, "error": {code, message}} */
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
}

/* Sự kiện server tự gửi, không có req_id vì không trả lời yêu cầu nào */
void reply_event(client_t *c, const char *type, cJSON *data)
{
    cJSON *msg = make_envelope(type, NO_REQ_ID);
    cJSON_AddItemToObject(msg, "data", data != NULL ? data : cJSON_CreateObject());
    reply_send_json(c, msg);
    cJSON_Delete(msg);
}

/* Trả lỗi cho loại bản tin chưa được hỗ trợ */
void reply_not_implemented(client_t *c, const char *type, int req_id)
{
    reply_error(c, type, req_id, "NOT_IMPLEMENTED", "Chuc nang chua duoc cai dat");
}
