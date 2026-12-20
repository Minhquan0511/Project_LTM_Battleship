/*
 * fakes.c - Bản GIẢ của các hàm thuộc phần Quân, CHỈ dùng cho tests/test_match.c.
 *
 * Phần của Trâm (match.c, match_repo.c, AUTH_RESUME...) gọi tới:
 *   - session_find_by_user / session_find_by_id / session_destroy  (session.c)
 *   - reply_ok / reply_error / reply_event                          (reply.c)
 *   - log_write                                                     (log.c)
 *   - elo_update                                                    (elo.c)
 * Các hàm đó của Quân hiện còn TODO, nên ở đây viết bản đơn giản để test được.
 *
 * Khác với bản thật: reply_* KHÔNG gửi qua socket mà lưu lại vào hộp thư của
 * từng client giả (fake_inbox), để test đọc xem server đã gửi gì.
 *
 * Khi Quân cài xong phần thật, file này vẫn giữ nguyên cho bài test.
 */
#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "fakes.h"
#include "reply.h"
#include "log.h"
#include "util.h"

/* ---------- Hộp thư của client giả ---------- */

static fake_client_t *g_clients[FAKE_MAX_CLIENTS];
static int g_client_count = 0;

fake_client_t *fake_client_new(void)
{
    fake_client_t *fc = calloc(1, sizeof(fake_client_t));
    fc->client.fd = 100 + g_client_count;
    fc->client.conn_id = g_client_count + 1;
    fc->client.user_id = NO_USER;
    g_clients[g_client_count++] = fc;
    return fc;
}

/* Tìm fake_client_t chứa client_t c */
static fake_client_t *owner_of(client_t *c)
{
    for (int i = 0; i < g_client_count; i++) {
        if (&g_clients[i]->client == c) return g_clients[i];
    }
    return NULL;
}

static void push(client_t *c, cJSON *msg)
{
    fake_client_t *fc = owner_of(c);
    if (fc == NULL || fc->count >= FAKE_INBOX_SIZE) {
        cJSON_Delete(msg);
        return;
    }
    fc->inbox[fc->count++] = msg;
}

cJSON *fake_last(fake_client_t *fc, const char *type)
{
    for (int i = fc->count - 1; i >= 0; i--) {
        const cJSON *t = cJSON_GetObjectItemCaseSensitive(fc->inbox[i], "type");
        if (cJSON_IsString(t) && strcmp(t->valuestring, type) == 0) return fc->inbox[i];
    }
    return NULL;
}

int fake_count(fake_client_t *fc, const char *type)
{
    int n = 0;
    for (int i = 0; i < fc->count; i++) {
        const cJSON *t = cJSON_GetObjectItemCaseSensitive(fc->inbox[i], "type");
        if (cJSON_IsString(t) && strcmp(t->valuestring, type) == 0) n++;
    }
    return n;
}

void fake_clear(fake_client_t *fc)
{
    for (int i = 0; i < fc->count; i++) cJSON_Delete(fc->inbox[i]);
    fc->count = 0;
}

/* ---------- reply.c giả ---------- */

static cJSON *envelope(const char *type, int req_id)
{
    cJSON *msg = cJSON_CreateObject();
    cJSON_AddStringToObject(msg, "type", type);
    if (req_id != NO_REQ_ID) cJSON_AddNumberToObject(msg, "req_id", req_id);
    return msg;
}

int reply_send_json(client_t *c, cJSON *msg)
{
    push(c, cJSON_Duplicate(msg, 1));
    return 0;
}

void reply_ok(client_t *c, const char *type, int req_id, cJSON *data)
{
    cJSON *msg = envelope(type, req_id);
    cJSON_AddBoolToObject(msg, "ok", 1);
    cJSON_AddItemToObject(msg, "data", data != NULL ? data : cJSON_CreateObject());
    push(c, msg);
}

void reply_error(client_t *c, const char *type, int req_id, const char *code, const char *message)
{
    cJSON *msg = envelope(type, req_id);
    cJSON_AddBoolToObject(msg, "ok", 0);
    cJSON *err = cJSON_AddObjectToObject(msg, "error");
    cJSON_AddStringToObject(err, "code", code);
    cJSON_AddStringToObject(err, "message", message != NULL ? message : "");
    push(c, msg);
}

void reply_event(client_t *c, const char *type, cJSON *data)
{
    cJSON *msg = envelope(type, NO_REQ_ID);
    cJSON_AddItemToObject(msg, "data", data != NULL ? data : cJSON_CreateObject());
    push(c, msg);
}

void reply_not_implemented(client_t *c, const char *type, int req_id)
{
    reply_error(c, type, req_id, "NOT_IMPLEMENTED", "");
}

/* ---------- session.c giả ---------- */

static session_t g_sessions[FAKE_MAX_CLIENTS];
static int g_session_used[FAKE_MAX_CLIENTS];
int g_fake_destroyed_user = 0;

session_t *session_create(int user_id, const char *username, int elo, client_t *c)
{
    for (int i = 0; i < FAKE_MAX_CLIENTS; i++) {
        if (g_session_used[i]) continue;
        session_t *s = &g_sessions[i];
        memset(s, 0, sizeof(*s));
        g_session_used[i] = 1;
        snprintf(s->session_id, sizeof(s->session_id), "sid-%d", user_id);
        s->user_id = user_id;
        snprintf(s->username, sizeof(s->username), "%s", username);
        s->elo = elo;
        s->state = PLAYER_ONLINE;
        s->client = c;
        s->match_id = -1;
        c->user_id = user_id;
        return s;
    }
    return NULL;
}

session_t *session_find_by_user(int user_id)
{
    for (int i = 0; i < FAKE_MAX_CLIENTS; i++) {
        if (g_session_used[i] && g_sessions[i].user_id == user_id) return &g_sessions[i];
    }
    return NULL;
}

session_t *session_find_by_id(const char *session_id)
{
    for (int i = 0; i < FAKE_MAX_CLIENTS; i++) {
        if (g_session_used[i] && strcmp(g_sessions[i].session_id, session_id) == 0) return &g_sessions[i];
    }
    return NULL;
}

session_t *session_find_by_client(const client_t *c)
{
    for (int i = 0; i < FAKE_MAX_CLIENTS; i++) {
        if (g_session_used[i] && g_sessions[i].client == c) return &g_sessions[i];
    }
    return NULL;
}

session_t *session_at(int i)
{
    return i < FAKE_MAX_CLIENTS && g_session_used[i] ? &g_sessions[i] : NULL;
}

const char *session_state_name(player_state_t s)
{
    (void)s;
    return "ONLINE";
}

void session_destroy(session_t *s)
{
    g_fake_destroyed_user = s->user_id;
    g_session_used[s - g_sessions] = 0;
}

/* ---------- log.c giả: in ra khi chạy với FAKE_LOG=1 ---------- */

void log_init(const char *path) { (void)path; }
void log_close(void) {}

void log_write(log_level_t level, int conn_id, int user_id, const char *msg_type, const char *fmt, ...)
{
    if (getenv("FAKE_LOG") == NULL) return;
    va_list args;
    va_start(args, fmt);
    fprintf(stderr, "[log %d] conn=%d user=%d type=%s | ", level, conn_id, user_id, msg_type ? msg_type : "-");
    vfprintf(stderr, fmt, args);
    fputc('\n', stderr);
    va_end(args);
}

/* ---------- elo.c giả: đúng công thức trong mô tả mục 14 ---------- */

void elo_update(int winner_elo, int loser_elo, int k, int *winner_delta, int *loser_delta)
{
    double expected = 1.0 / (1.0 + pow(10.0, (loser_elo - winner_elo) / 400.0));
    *winner_delta = (int)lround(k * (1.0 - expected));
    *loser_delta = -*winner_delta;
}
