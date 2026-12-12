/*
 * dispatcher.c - Kiểm tra JSON và chuyển bản tin tới handler.
 *
 * Người làm: Nguyễn Minh Quân (mục 2 - khung giao thức).
 * Bảng g_routes dùng chung: ai cài handler nào thì thêm dòng của mình.
 *
 * Muốn thêm một loại bản tin mới:
 *   1. Viết handler trong handlers/xxx.c và khai báo trong handlers.h
 *   2. Thêm một dòng vào bảng g_routes bên dưới
 *   3. Cập nhật docs/protocol.md và client/src/api/protocol.js
 */
#include "dispatcher.h"
#include "handlers.h"
#include "reply.h"
#include "log.h"

/* ---------- Các handler hệ thống (Quân - mục 2) ---------- */

/* PING -> trả lời type "PONG" với {server_time} */
static void handle_ping(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)c; (void)type; (void)req_id; (void)data;
    /* TODO(Quân) */
}

/* ECHO: trả lại nguyên "data" */
static void handle_echo(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)c; (void)type; (void)req_id; (void)data;
    /* TODO(Quân) */
}

/* ---------- Bảng ánh xạ type -> handler ---------- */

typedef struct {
    const char *type;
    handler_fn fn;
    int need_login; /* 1 = phải đăng nhập mới được gửi */
} route_t;

static const route_t g_routes[] = {
    /* hệ thống */
    { "PING",                handle_ping,                0 },
    { "ECHO",                handle_echo,                0 },

    /* tài khoản & phiên (Quân) */
    { "AUTH_REGISTER",       handle_auth_register,       0 },
    { "AUTH_LOGIN",          handle_auth_login,          0 },
    { "AUTH_RESUME",         handle_auth_resume,         0 },
    { "AUTH_LOGOUT",         handle_auth_logout,         1 },
    { "ACCOUNT_GET_PROFILE", handle_account_get_profile, 1 },

    /* sảnh chờ (Quân) */
    { "LOBBY_LIST",          handle_lobby_list,          1 },
    { "CHALLENGE_SEND",      handle_challenge_send,      1 },
    { "CHALLENGE_CANCEL",    handle_challenge_cancel,    1 },
    { "CHALLENGE_ACCEPT",    handle_challenge_accept,    1 },
    { "CHALLENGE_DECLINE",   handle_challenge_decline,   1 },
    { "AI_MATCH_CREATE",     handle_ai_match_create,     1 },
    { "LEADERBOARD_GET",     handle_leaderboard_get,     1 },

    /* trận đấu (Trâm) */
    { "MATCH_PLACE_SHIPS",   handle_match_place_ships,   1 },
    { "GAME_FIRE",           handle_game_fire,           1 },
    { "MATCH_SURRENDER",     handle_match_surrender,     1 },
    { "REMATCH_SEND",        handle_rematch_send,        1 },
    { "REMATCH_ACCEPT",      handle_rematch_accept,      1 },
    { "REMATCH_DECLINE",     handle_rematch_decline,     1 },
    { "HISTORY_LIST",        handle_history_list,        1 },
    { "HISTORY_GET",         handle_history_get,         1 },

    { NULL, NULL, 0 }
};

void dispatcher_handle(client_t *c, const char *json, size_t len)
{
    (void)c;
    (void)json;
    (void)len;
    (void)g_routes;
    /* TODO(Quân):
     *  1. cJSON_ParseWithLength; sai -> lỗi BAD_JSON
     *  2. đọc "req_id" (tuỳ chọn) và "type"; thiếu type -> MISSING_TYPE
     *  3. tìm trong g_routes; không có -> UNKNOWN_TYPE
     *  4. need_login mà c->user_id == NO_USER -> NOT_LOGGED_IN
     *  5. bảo đảm có object "data" (có thể rỗng) rồi gọi route->fn(c, type, req_id, data)
     *  6. cJSON_Delete */
}
