/*
 * lobby.c - Sảnh chờ: danh sách online, thách đấu, đấu với máy, xếp hạng.
 *
 * Người làm: Nguyễn Minh Quân (mục 5, 6, 7, 18)
 *
 * LOBBY_LIST {}                 -> ok {players: [{user_id, username, elo, state}]}
 * CHALLENGE_SEND {to_user_id}   -> ok {challenge_id}; người nhận: CHALLENGE_RECEIVED
 * CHALLENGE_CANCEL {challenge_id}
 * CHALLENGE_ACCEPT {challenge_id} -> cả hai nhận MATCH_START {match_id, opponent}
 * CHALLENGE_DECLINE {challenge_id}
 * AI_MATCH_CREATE {difficulty: "EASY"|"MEDIUM"|"HARD"}
 * LEADERBOARD_GET {limit}
 *
 * Sự kiện server đẩy: LOBBY_UPDATE, CHALLENGE_RECEIVED, CHALLENGE_CANCELLED
 */
#include "handlers.h"
#include "reply.h"

void handle_lobby_list(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Quân) */
}

void handle_challenge_send(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Quân) */
}

void handle_challenge_cancel(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Quân) */
}

void handle_challenge_accept(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    /* TODO(Quân): tạo trận (gọi hàm tạo trận bên match.c), chuyển hai người
     * sang PLACING_SHIPS, huỷ mọi lời mời khác liên quan tới hai người */
    reply_not_implemented(c, type, req_id);
}

void handle_challenge_decline(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Quân) */
}

void handle_ai_match_create(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Quân) */
}

void lobby_broadcast_update(void)
{
    /* TODO(Quân): gửi LOBBY_UPDATE {players: [...]} cho mọi client đã đăng nhập */
}

void handle_leaderboard_get(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Quân) */
}
