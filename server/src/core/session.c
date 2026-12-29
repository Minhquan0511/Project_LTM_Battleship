/*
 * Quản lí phiên đăng nhập.
 * Phiên lưu trong mảng cố định, mỗi user chỉ có 1 phiên.
 */
#include <stddef.h>
#include <string.h>
#include <stdio.h>
#include "util.h"

#include "session.h"
#include "match.h"
#include "timers.h"
#include "log.h"
#include "handlers.h"

static session_t sessions[MAX_SESSIONS]; /* user_id == 0: ô trống */

/* Phiên ở ô thứ i, NULL nếu ô trống. Dùng để duyệt qua mọi phiên */
session_t *session_at(int i)
{
    return sessions[i].user_id ? &sessions[i] : NULL;
}

/* Tên trạng thái dạng chuỗi để gửi cho client */
const char *session_state_name(player_state_t s)
{
    switch (s) {
    case PLAYER_OFFLINE:              return "OFFLINE";
    case PLAYER_ONLINE:               return "ONLINE";
    case PLAYER_IN_QUEUE:             return "IN_QUEUE";
    case PLAYER_CHALLENGING:          return "CHALLENGING";
    case PLAYER_PLACING_SHIPS:        return "PLACING_SHIPS";
    case PLAYER_IN_GAME:              return "IN_GAME";
    case PLAYER_DISCONNECTED_IN_GAME: return "DISCONNECTED_IN_GAME";
    }
    return "?";
}

/* Tạo phiên khi đăng nhập thành công, trạng thái ban đầu là ONLINE.
 * Trả NULL nếu user hoặc kết nối này đã có phiên, hoặc hết ô trống */
session_t *session_create(int user_id, const char *username, int elo, client_t *c)
{
    if (session_find_by_user(user_id) || session_find_by_client(c)) return NULL;
    for (int i = 0; i < MAX_SESSIONS; i++) {
        session_t *s = &sessions[i];
        if (s->user_id) continue;
        /* session_id ngẫu nhiên để người khác không đoán được */
        if (crypto_random_hex(s->session_id, 16) != 0) return NULL;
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

/* Tìm phiên theo tài khoản, NULL nếu người đó chưa có phiên */
session_t *session_find_by_user(int user_id)
{
    for (int i = 0; i < MAX_SESSIONS; i++)
        if (sessions[i].user_id == user_id && user_id) return &sessions[i];
    return NULL;
}

/* Tìm phiên theo session_id, dùng khi client gửi AUTH_RESUME */
session_t *session_find_by_id(const char *session_id)
{
    for (int i = 0; i < MAX_SESSIONS; i++)
        if (sessions[i].user_id && strcmp(sessions[i].session_id, session_id) == 0) return &sessions[i];
    return NULL;
}

/* Tìm phiên đang gắn với kết nối c, NULL nếu chưa đăng nhập */
session_t *session_find_by_client(const client_t *c)
{
    for (int i = 0; i < MAX_SESSIONS; i++)
        if (sessions[i].user_id && sessions[i].client == c) return &sessions[i];
    return NULL;
}

/* Xoá phiên và trả lại ô trống. Kết nối (nếu còn) trở về trạng thái chưa đăng nhập */
void session_destroy(session_t *s)
{
    if (!s) return;
    if (s->client) s->client->user_id = NO_USER;
    memset(s, 0, sizeof(*s));
}

/* Gọi khi mất kết nối, đăng xuất, hoặc đăng nhập tài khoản khác trên cùng kết nối */
void session_on_disconnect(client_t *c)
{
    session_t *s = session_find_by_client(c);
    if (s == NULL) {
        return; /* chưa đăng nhập, không cần làm gì */
    }

    /* Phiên không còn gắn với kết nối nào */
    s->client = NULL;

    /* Mất kết nối giữa trận: giữ phiên và trận, chờ người chơi kết nối lại.
     * Quá hạn thì match_tick() xử thua. */
    if (s->state == PLAYER_IN_GAME || s->state == PLAYER_PLACING_SHIPS) {
        match_t *m = match_find(s->match_id);
        if (m != NULL) {
            match_on_disconnect(m, s->user_id, timers_now_ms());
            return;
        }
    }

    /* Không ở trong trận: huỷ lời mời, xoá phiên và báo cho mọi người ở sảnh */
    lobby_leave(s->user_id, "LEFT");
    match_on_leave(s->user_id);
    session_destroy(s);
    lobby_broadcast_update();
}
