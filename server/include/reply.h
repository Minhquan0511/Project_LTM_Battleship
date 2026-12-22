/*
 * Các hàm tạo và gửi bản tin JSON về client (xem docs/protocol.md).
 *
 *   Yêu cầu   : {"type": "...", "req_id": 7, "data": {...}}
 *   Thành công: {"type": "<cùng type>", "req_id": 7, "ok": true,  "data": {...}}
 *   Thất bại  : {"type": "<cùng type>", "req_id": 7, "ok": false,
 *                "error": {"code": "...", "message": "..."}}
 *   Sự kiện   : {"type": "FIRE_RESULT", "data": {...}}   (không có req_id)
 */
#ifndef REPLY_H
#define REPLY_H

#include "cJSON.h"
#include "conn.h"

/* Gửi một object JSON bất kì. Không giải phóng msg. */
int reply_send_json(client_t *c, cJSON *msg);

/* Phản hồi thành công. Hàm này nhận quyền sở hữu data (có thể NULL). */
void reply_ok(client_t *c, const char *type, int req_id, cJSON *data);

/* Phản hồi lỗi. */
void reply_error(client_t *c, const char *type, int req_id,
                 const char *code, const char *message);

/* Sự kiện do server chủ động gửi. Nhận quyền sở hữu data (có thể NULL). */
void reply_event(client_t *c, const char *type, cJSON *data);

/* Trả lỗi NOT_IMPLEMENTED cho loại bản tin chưa được hỗ trợ */
void reply_not_implemented(client_t *c, const char *type, int req_id);

#endif
