/*
 * Sảnh chờ: danh sách online, thách đấu, đấu với máy, xếp hạng.
 *
 * LOBBY_LIST {}                 -> ok {players: [{user_id, username, elo, state}]}
 * CHALLENGE_SEND {to_user_id}   -> ok {challenge_id}; người nhận: CHALLENGE_RECEIVED
 * CHALLENGE_CANCEL {challenge_id}
 * CHALLENGE_ACCEPT {challenge_id} -> cả hai nhận MATCH_START {match_id, opponent}
 * CHALLENGE_DECLINE {challenge_id}
 * MATCH_FIND {}: vào hàng chờ, có hai người cùng chờ thì ghép trận luôn
 * MATCH_FIND_CANCEL {}: rời hàng chờ
 * AI_MATCH_CREATE {difficulty: "EASY"|"MEDIUM"|"HARD"}
 * LEADERBOARD_GET {limit}
 *
 * Lời mời lưu trong mảng cố định (đủ cho ~100 người chơi).
 */
#include <string.h>
#include "handlers.h"
#include "reply.h"
#include "db.h"
#include "util.h"
#include "log.h"
#include "match.h"

#define MAX_CHALLENGES 256
typedef struct { int id, from, to; } challenge_t; /* id == 0: ô trống */
static challenge_t g_ch[MAX_CHALLENGES];
static int g_next_ch = 1;

static int num(cJSON *data, const char *key)
{
    cJSON *v = cJSON_GetObjectItemCaseSensitive(data, key);
    return cJSON_IsNumber(v) ? v->valueint : 0;
}

static void fail(client_t *c, const char *type, int req_id, const char *code)
{
    reply_error(c, type, req_id, code, code);
}

static void to_user(int user_id, const char *type, cJSON *data)
{
    session_t *s = session_find_by_user(user_id);
    if (s && s->client) reply_event(s->client, type, data);
    else cJSON_Delete(data);
}

static void send_cancelled(int user_id, int ch_id, const char *reason)
{
    cJSON *d = cJSON_CreateObject();
    cJSON_AddNumberToObject(d, "challenge_id", ch_id);
    cJSON_AddStringToObject(d, "reason", reason);
    to_user(user_id, "CHALLENGE_CANCELLED", d);
}

static challenge_t *find_ch(int id)
{
    for (int i = 0; id && i < MAX_CHALLENGES; i++)
        if (g_ch[i].id == id) return &g_ch[i];
    return NULL;
}

/* Xoá lời mời; người gửi không còn lời mời nào thì về ONLINE */
static void drop_ch(challenge_t *ch)
{
    int from = ch->from;
    ch->id = 0;
    for (int i = 0; i < MAX_CHALLENGES; i++)
        if (g_ch[i].id && g_ch[i].from == from) return;
    session_t *s = session_find_by_user(from);
    if (s && s->state == PLAYER_CHALLENGING) s->state = PLAYER_ONLINE;
}

static int available(session_t *s)
{
    return s && s->client && (s->state == PLAYER_ONLINE || s->state == PLAYER_CHALLENGING);
}

static cJSON *players_json(void)
{
    cJSON *arr = cJSON_CreateArray();
    for (int i = 0; i < MAX_SESSIONS; i++) {
        session_t *s = session_at(i);
        if (!s || (!s->client && s->state != PLAYER_DISCONNECTED_IN_GAME)) continue;
        cJSON *p = cJSON_CreateObject();
        cJSON_AddNumberToObject(p, "user_id", s->user_id);
        cJSON_AddStringToObject(p, "username", s->username);
        cJSON_AddNumberToObject(p, "elo", s->elo);
        cJSON_AddStringToObject(p, "state", session_state_name(s->state));
        cJSON_AddItemToArray(arr, p);
    }
    return arr;
}

void lobby_broadcast_update(void)
{
    cJSON *players = players_json();
    for (int i = 0; i < MAX_SESSIONS; i++) {
        session_t *s = session_at(i);
        if (!s || !s->client) continue;
        cJSON *d = cJSON_CreateObject();
        cJSON_AddItemToObject(d, "players", cJSON_Duplicate(players, 1));
        reply_event(s->client, "LOBBY_UPDATE", d);
    }
    cJSON_Delete(players);
}

void lobby_leave(int user_id, const char *reason)
{
    for (int i = 0; i < MAX_CHALLENGES; i++) {
        challenge_t *ch = &g_ch[i];
        if (!ch->id || (ch->from != user_id && ch->to != user_id)) continue;
        int id = ch->id, from = ch->from, to = ch->to;
        drop_ch(ch);
        send_cancelled(from, id, reason);
        send_cancelled(to, id, reason);
    }
}

/* Huỷ lời mời của hai người rồi tạo trận (match.c gửi MATCH_START, LOBBY_UPDATE) */
static void start_match(int a, int b, int is_ai, ai_level_t level)
{
    lobby_leave(a, "BUSY");
    if (!is_ai) lobby_leave(b, "BUSY");
    match_create(a, b, is_ai, level);
}

void handle_lobby_list(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    cJSON *out = cJSON_CreateObject();
    cJSON_AddItemToObject(out, "players", players_json());
    reply_ok(c, type, req_id, out);
}

void handle_challenge_send(client_t *c, const char *type, int req_id, cJSON *data)
{
    session_t *me = session_find_by_client(c), *to = session_find_by_user(num(data, "to_user_id"));
    if (!available(me)) { fail(c, type, req_id, "INVALID_STATE"); return; }
    if (!to || to == me || !to->client || to->state != PLAYER_ONLINE) {
        fail(c, type, req_id, "PLAYER_NOT_AVAILABLE"); return;
    }
    challenge_t *slot = NULL;
    for (int i = 0; i < MAX_CHALLENGES; i++) {
        if (g_ch[i].id && g_ch[i].from == me->user_id && g_ch[i].to == to->user_id) {
            fail(c, type, req_id, "DUPLICATE_CHALLENGE"); return;
        }
        if (!g_ch[i].id && !slot) slot = &g_ch[i];
    }
    if (!slot) { fail(c, type, req_id, "INTERNAL_ERROR"); return; }
    *slot = (challenge_t){ g_next_ch++, me->user_id, to->user_id };
    me->state = PLAYER_CHALLENGING;

    cJSON *out = cJSON_CreateObject();
    cJSON_AddNumberToObject(out, "challenge_id", slot->id);
    reply_ok(c, type, req_id, out);
    cJSON *ev = cJSON_CreateObject();
    cJSON_AddNumberToObject(ev, "challenge_id", slot->id);
    cJSON_AddNumberToObject(ev, "from_user_id", me->user_id);
    cJSON_AddStringToObject(ev, "from_username", me->username);
    cJSON_AddNumberToObject(ev, "from_elo", me->elo);
    reply_event(to->client, "CHALLENGE_RECEIVED", ev);
    lobby_broadcast_update();
}

void handle_challenge_cancel(client_t *c, const char *type, int req_id, cJSON *data)
{
    challenge_t *ch = find_ch(num(data, "challenge_id"));
    if (!ch || ch->from != c->user_id) { fail(c, type, req_id, "CHALLENGE_NOT_FOUND"); return; }
    int id = ch->id, to = ch->to;
    drop_ch(ch);
    reply_ok(c, type, req_id, NULL);
    send_cancelled(to, id, "CANCELLED");
    lobby_broadcast_update();
}

void handle_challenge_accept(client_t *c, const char *type, int req_id, cJSON *data)
{
    challenge_t *ch = find_ch(num(data, "challenge_id"));
    if (!ch || ch->to != c->user_id) { fail(c, type, req_id, "CHALLENGE_NOT_FOUND"); return; }
    session_t *me = session_find_by_client(c), *from = session_find_by_user(ch->from);
    if (!available(me) || !available(from)) { fail(c, type, req_id, "PLAYER_NOT_AVAILABLE"); return; }
    drop_ch(ch);
    reply_ok(c, type, req_id, NULL);
    start_match(from->user_id, me->user_id, 0, AI_MEDIUM);
}

void handle_challenge_decline(client_t *c, const char *type, int req_id, cJSON *data)
{
    challenge_t *ch = find_ch(num(data, "challenge_id"));
    if (!ch || ch->to != c->user_id) { fail(c, type, req_id, "CHALLENGE_NOT_FOUND"); return; }
    int id = ch->id, from = ch->from;
    drop_ch(ch);
    reply_ok(c, type, req_id, NULL);
    send_cancelled(from, id, "DECLINED");
    lobby_broadcast_update();
}

/* Hàng chờ là các phiên đang IN_QUEUE. Ghép ngay khi có người thứ hai
 * nên lúc nào cũng chỉ có nhiều nhất một người chờ. */
void handle_match_find(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    session_t *me = session_find_by_client(c), *other = NULL;
    if (!available(me)) { fail(c, type, req_id, "INVALID_STATE"); return; }
    for (int i = 0; i < MAX_SESSIONS && !other; i++) {
        session_t *s = session_at(i);
        if (s && s->client && s->state == PLAYER_IN_QUEUE) other = s;
    }
    reply_ok(c, type, req_id, NULL);
    lobby_leave(me->user_id, "BUSY"); /* đang tìm trận thì không giữ lời mời */
    me->state = PLAYER_IN_QUEUE;
    if (other) start_match(other->user_id, me->user_id, 0, AI_MEDIUM);
    else lobby_broadcast_update();
}

void handle_match_find_cancel(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    session_t *me = session_find_by_client(c);
    reply_ok(c, type, req_id, NULL);
    if (!me || me->state != PLAYER_IN_QUEUE) return; /* đã được ghép trận */
    me->state = PLAYER_ONLINE;
    lobby_broadcast_update();
}

void handle_ai_match_create(client_t *c, const char *type, int req_id, cJSON *data)
{
    cJSON *d = cJSON_GetObjectItemCaseSensitive(data, "difficulty");
    ai_level_t level;
    if (!ai_level_parse(cJSON_IsString(d) ? d->valuestring : "MEDIUM", &level) ||
        !available(session_find_by_client(c))) { fail(c, type, req_id, "INVALID_STATE"); return; }
    reply_ok(c, type, req_id, NULL);
    start_match(c->user_id, AI_USER_ID, 1, level);
}

void handle_leaderboard_get(client_t *c, const char *type, int req_id, cJSON *data)
{
    int limit = num(data, "limit");
    if (limit <= 0 || limit > 100) limit = 50;
    cJSON *out = cJSON_CreateObject(), *me = cJSON_CreateArray();
    if (user_repo_ranked(0, limit, cJSON_AddArrayToObject(out, "players")) < 0 ||
        user_repo_ranked(c->user_id, 1, me) < 0) {
        cJSON_Delete(out); cJSON_Delete(me);
        fail(c, type, req_id, "INTERNAL_ERROR"); return;
    }
    cJSON_AddItemToObject(out, "me", cJSON_DetachItemFromArray(me, 0));
    cJSON_Delete(me);
    reply_ok(c, type, req_id, out);
}
