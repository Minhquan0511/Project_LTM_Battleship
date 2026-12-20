/*
 * session.c - Quản lí phiên đăng nhập.
 *
 * Phiên lưu trong mảng cố định MAX_SESSIONS, session_id sinh bằng
 * crypto_random_hex(), mỗi user chỉ 1 phiên.
 * Trâm (mục 19, đã xong): phần mất kết nối giữa trận trong session_on_disconnect.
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

session_t *session_at(int i)
{
    return sessions[i].user_id ? &sessions[i] : NULL;
}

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

session_t *session_create(int user_id, const char *username, int elo, client_t *c)
{
    if (session_find_by_user(user_id) || session_find_by_client(c)) return NULL;
    for (int i = 0; i < MAX_SESSIONS; i++) {
        session_t *s = &sessions[i];
        if (s->user_id) continue;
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

session_t *session_find_by_user(int user_id)
{
    for (int i = 0; i < MAX_SESSIONS; i++)
        if (sessions[i].user_id == user_id && user_id) return &sessions[i];
    return NULL;
}

session_t *session_find_by_id(const char *session_id)
{
    for (int i = 0; i < MAX_SESSIONS; i++)
        if (sessions[i].user_id && strcmp(sessions[i].session_id, session_id) == 0) return &sessions[i];
    return NULL;
}

session_t *session_find_by_client(const client_t *c)
{
    for (int i = 0; i < MAX_SESSIONS; i++)
        if (sessions[i].user_id && sessions[i].client == c) return &sessions[i];
    return NULL;
}

void session_destroy(session_t *s)
{
    if (!s) return;
    if (s->client) s->client->user_id = NO_USER;
    memset(s, 0, sizeof(*s));
}

void session_on_disconnect(client_t *c)
{
    session_t *s = session_find_by_client(c);
    if (s == NULL) {
        return; /* chưa đăng nhập, không cần làm gì */
    }

    s->client = NULL;

    /* Trâm - mục 19: mất kết nối giữa trận -> GIỮ phiên và trận.
     * match_on_disconnect: chuyển DISCONNECTED_IN_GAME, dừng đồng hồ lượt,
     * báo OPPONENT_DISCONNECTED cho đối thủ, đặt hạn chót kết nối lại.
     * Quá hạn thì match_tick() (timers.c) xử thua RECONNECT_TIMEOUT. */
    if (s->state == PLAYER_IN_GAME || s->state == PLAYER_PLACING_SHIPS) {
        match_t *m = match_find(s->match_id);
        if (m != NULL) {
            match_on_disconnect(m, s->user_id, timers_now_ms());
            return;
        }
    }

    lobby_leave(s->user_id, "LEFT");
    session_destroy(s);
    lobby_broadcast_update();
}
