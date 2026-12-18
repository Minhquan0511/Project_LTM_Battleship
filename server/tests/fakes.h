/*
 * fakes.h - Client giả và hộp thư, dùng cho tests/test_match.c.
 */
#ifndef FAKES_H
#define FAKES_H

#include "cJSON.h"
#include "conn.h"
#include "session.h"

#define FAKE_MAX_CLIENTS 16
#define FAKE_INBOX_SIZE 512

typedef struct {
    client_t client;               /* client_t thật để truyền vào các handler */
    cJSON *inbox[FAKE_INBOX_SIZE]; /* mọi bản tin server "gửi" cho client này  */
    int count;
} fake_client_t;

fake_client_t *fake_client_new(void);

/* Bản tin gần nhất có type này, NULL nếu chưa có */
cJSON *fake_last(fake_client_t *fc, const char *type);

/* Đếm số bản tin có type này */
int fake_count(fake_client_t *fc, const char *type);

/* Xoá hộp thư */
void fake_clear(fake_client_t *fc);

/* user_id của phiên vừa bị session_destroy (để kiểm tra RECONNECT_TIMEOUT) */
extern int g_fake_destroyed_user;

#endif
