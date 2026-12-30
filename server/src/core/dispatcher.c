/*
 * Kiểm tra JSON và chuyển bản tin tới handler.
 *
 * Thêm loại bản tin mới: viết handler, khai báo trong handlers.h rồi thêm
 * một dòng vào bảng g_routes. Cập nhật cả docs/protocol.md và
 * client/src/renderer/net/protocol.ts.
 */
#include <stdio.h>
#include <string.h>
#include <time.h>

#include "dispatcher.h"
#include "handlers.h"
#include "reply.h"
#include "log.h"

/* PING -> PONG: client dùng để kiểm tra kết nối còn sống */
static void handle_ping(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)type;
    (void)data;
    cJSON *out = cJSON_CreateObject();
    cJSON_AddNumberToObject(out, "server_time", (double)time(NULL));
    reply_ok(c, "PONG", req_id, out);
}

/* ECHO: trả lại nguyên "data", dùng để test đường truyền */
static void handle_echo(client_t *c, const char *type, int req_id, cJSON *data)
{
    reply_ok(c, type, req_id, cJSON_Duplicate(data, 1));
}

/* Một dòng trong bảng: bản tin có type này thì gọi hàm fn */
typedef struct {
    const char *type;
    handler_fn fn;
    int need_login; /* 1 = phải đăng nhập mới được gửi */
} route_t;

/* Bảng các loại bản tin server nhận được, dòng NULL đánh dấu hết bảng */
static const route_t g_routes[] = {
    /* Hệ thống */
    { "PING",                handle_ping,                0 },
    { "ECHO",                handle_echo,                0 },

    /* Tài khoản và phiên */
    { "AUTH_REGISTER",       handle_auth_register,       0 },
    { "AUTH_LOGIN",          handle_auth_login,          0 },
    { "AUTH_RESUME",         handle_auth_resume,         0 },
    { "AUTH_LOGOUT",         handle_auth_logout,         1 },
    { "ACCOUNT_GET_PROFILE", handle_account_get_profile, 1 },

    /* Sảnh chờ */
    { "LOBBY_LIST",          handle_lobby_list,          1 },
    { "CHALLENGE_SEND",      handle_challenge_send,      1 },
    { "CHALLENGE_CANCEL",    handle_challenge_cancel,    1 },
    { "CHALLENGE_ACCEPT",    handle_challenge_accept,    1 },
    { "CHALLENGE_DECLINE",   handle_challenge_decline,   1 },
    { "MATCH_FIND",          handle_match_find,          1 },
    { "MATCH_FIND_CANCEL",   handle_match_find_cancel,   1 },
    { "AI_MATCH_CREATE",     handle_ai_match_create,     1 },
    { "LEADERBOARD_GET",     handle_leaderboard_get,     1 },

    /* Trận đấu */
    { "MATCH_PLACE_SHIPS",   handle_match_place_ships,   1 },
    { "GAME_FIRE",           handle_game_fire,           1 },
    { "MATCH_SURRENDER",     handle_match_surrender,     1 },
    { "REMATCH_SEND",        handle_rematch_send,        1 },
    { "REMATCH_ACCEPT",      handle_rematch_accept,      1 },
    { "REMATCH_DECLINE",     handle_rematch_decline,     1 },
    { "REMATCH_CANCEL",      handle_rematch_cancel,      1 },
    { "HISTORY_LIST",        handle_history_list,        1 },
    { "HISTORY_GET",         handle_history_get,         1 },

    { NULL, NULL, 0 }
};

/* Tìm dòng ứng với type, NULL nếu server không có loại bản tin này */
static const route_t *find_route(const char *type)
{
    for (int i = 0; g_routes[i].type != NULL; i++) {
        if (strcmp(g_routes[i].type, type) == 0) {
            return &g_routes[i];
        }
    }
    return NULL;
}

/* Xử lí một bản tin: đọc JSON, kiểm tra type và đăng nhập, rồi gọi handler.
 * main.c gọi hàm này với mỗi bản tin tách được từ dữ liệu client gửi lên */
void dispatcher_handle(client_t *c, const char *json, size_t len)
{
    const char *end = NULL;
    cJSON *msg = cJSON_ParseWithLengthOpts(json, len, &end, 0);
    /* Sau object JSON chỉ được có khoảng trắng, có kí tự khác thì báo lỗi */
    while (end && end < json + len &&
           (*end == ' ' || *end == '\t' || *end == '\r' || *end == '\n')) end++;
    if (msg == NULL || !cJSON_IsObject(msg) || end != json + len) {
        reply_error(c, "ERROR", NO_REQ_ID, "BAD_JSON", "JSON sai dinh dang");
        cJSON_Delete(msg);
        return;
    }

    /* req_id là tuỳ chọn; client dùng để ghép phản hồi với yêu cầu */
    int req_id = NO_REQ_ID;
    cJSON *req_item = cJSON_GetObjectItemCaseSensitive(msg, "req_id");
    if (cJSON_IsNumber(req_item)) {
        req_id = req_item->valueint;
    }

    /* Bản tin nào cũng phải có type là chuỗi khác rỗng */
    cJSON *type_item = cJSON_GetObjectItemCaseSensitive(msg, "type");
    if (!cJSON_IsString(type_item) || type_item->valuestring[0] == '\0') {
        reply_error(c, "ERROR", req_id, "MISSING_TYPE", "Thieu truong type");
        cJSON_Delete(msg);
        return;
    }
    const char *type = type_item->valuestring;

    /* Ghi log bản tin nhận được, bỏ qua PING vì quá nhiều */
    if (strcmp(type, "PING") != 0) {
        log_packet("NHAN", c->conn_id, c->user_id, msg, len);
        char text[400];
        log_write(LOG_INFO, c->conn_id, c->user_id, type, "NHAN req_id=%d %zuB: %s", req_id, len,
                  log_json(cJSON_GetObjectItemCaseSensitive(msg, "data"), text, sizeof(text)));
    }

    const route_t *route = find_route(type);
    if (route == NULL) {
        reply_error(c, type, req_id, "UNKNOWN_TYPE", "Loai ban tin khong ton tai");
        cJSON_Delete(msg);
        return;
    }

    /* Chặn người chưa đăng nhập dùng các chức năng cần tài khoản */
    if (route->need_login && c->user_id == NO_USER) {
        reply_error(c, type, req_id, "NOT_LOGGED_IN", "Can dang nhap truoc");
        cJSON_Delete(msg);
        return;
    }

    /* Bảo đảm handler luôn nhận được một object "data" (có thể rỗng) */
    cJSON *data = cJSON_GetObjectItemCaseSensitive(msg, "data");
    if (!cJSON_IsObject(data)) {
        cJSON_DeleteItemFromObjectCaseSensitive(msg, "data");
        data = cJSON_AddObjectToObject(msg, "data");
    }

    /* Gọi handler. Handler chỉ đọc data, xong thì msg được giải phóng ở đây */
    route->fn(c, type, req_id, data);
    cJSON_Delete(msg);
}
