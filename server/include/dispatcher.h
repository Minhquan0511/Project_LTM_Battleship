/*
 * dispatcher.h - Phân tích JSON và chuyển bản tin tới handler phù hợp.
 */
#ifndef DISPATCHER_H
#define DISPATCHER_H

#include <stddef.h>
#include "cJSON.h"
#include "conn.h"

/* Kiểu chung của mọi handler.
 *   type   : tên bản tin (để handler trả lời đúng type)
 *   req_id : số yêu cầu do client đặt, NO_REQ_ID nếu không có
 *   data   : object "data" trong bản tin (không bao giờ NULL, có thể rỗng) */
typedef void (*handler_fn)(client_t *c, const char *type, int req_id, cJSON *data);

/* Xử lí một bản tin JSON đã được framing tách ra */
void dispatcher_handle(client_t *c, const char *json, size_t len);

#endif
