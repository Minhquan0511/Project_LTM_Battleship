/*
 * auth.c - Đăng kí, đăng nhập, đăng xuất, khôi phục phiên.
 *
 * Người làm: Nguyễn Minh Quân (mục 3, 4)  -  AUTH_RESUME: Đào Bảo Trâm (mục 19)
 *
 * AUTH_REGISTER {username, password, confirm_password}
 *   -> ok {user_id}  |  lỗi USERNAME_EXISTS, INVALID_ACCOUNT_DATA
 * AUTH_LOGIN {username, password}
 *   -> ok {session_id, user_id, username, elo}
 *   |  lỗi INVALID_CREDENTIALS, ALREADY_LOGGED_IN
 *   (client Electron tự giữ session_id, xem electron/net/tcpClient.cjs)
 * AUTH_LOGOUT {}
 * AUTH_RESUME {session_id}
 *   -> ok {user_id, username, elo, state}  rồi gửi tiếp MATCH_SYNC nếu đang trong trận
 *   |  lỗi INVALID_SESSION
 */
#include "handlers.h"
#include "reply.h"

void handle_auth_register(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    /* TODO(Quân):
     *  1. lấy username, password, confirm_password; kiểm tra rỗng, độ dài, kí tự
     *  2. user_repo_find_by_username -> USERNAME_EXISTS
     *  3. crypto_random_hex(salt) + crypto_hash_password -> user_repo_create */
    reply_not_implemented(c, type, req_id);
}

void handle_auth_login(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    /* TODO(Quân):
     *  1. tìm user, băm mật khẩu với salt đã lưu, so sánh
     *  2. đã có phiên đang online -> ALREADY_LOGGED_IN
     *  3. session_create, c->user_id = user.user_id, trả session_id */
    reply_not_implemented(c, type, req_id);
}

void handle_auth_logout(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    /* TODO(Quân): huỷ phiên, xoá khỏi hàng đợi, huỷ lời mời, OFFLINE */
    reply_not_implemented(c, type, req_id);
}

void handle_auth_resume(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    /* TODO(Trâm - mục 19):
     *  1. session_find_by_id(session_id) -> không có thì INVALID_SESSION
     *  2. nếu phiên còn gắn socket cũ -> đánh dấu socket cũ should_close
     *  3. gắn s->client = c, c->user_id = s->user_id
     *  4. nếu DISCONNECTED_IN_GAME -> IN_GAME, chạy lại đồng hồ lượt,
     *     gửi OPPONENT_RECONNECTED cho đối thủ, gửi MATCH_SYNC cho c */
    reply_not_implemented(c, type, req_id);
}

void handle_account_get_profile(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    reply_not_implemented(c, type, req_id); /* TODO(Quân) */
}
