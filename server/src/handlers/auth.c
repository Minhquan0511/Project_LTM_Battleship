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
 *   Tài khoản đang có phiên mất socket giữa trận (chờ kết nối lại) thì đăng nhập
 *   đúng mật khẩu sẽ nhận lại phiên đó: ok {session_id, ..., state} rồi MATCH_SYNC.
 *   (client tự giữ session_id, xem client/netc/src/main.c)
 * AUTH_LOGOUT {}
 * AUTH_RESUME {session_id}
 *   -> ok {user_id, username, elo, state}  rồi gửi tiếp MATCH_SYNC nếu đang trong trận
 *   |  lỗi INVALID_SESSION
 */
#include "handlers.h"
#include "reply.h"
#include "db.h"
#include "session.h"
#include "util.h"
#include "config.h"
#include "match.h"
#include "timers.h"
#include "log.h"
#include <string.h>
#include <openssl/crypto.h>

static const char *field(cJSON *data, const char *name)
{
    const cJSON *v = cJSON_GetObjectItemCaseSensitive(data, name);
    return cJSON_IsString(v) ? v->valuestring : "";
}

static void auth_error(client_t *c, const char *type, int id, const char *code)
{
    reply_error(c, type, id, code, code);
}

void handle_auth_register(client_t *c, const char *type, int req_id, cJSON *data)
{
    const char *name = field(data, "username"), *pass = field(data, "password");
    if (strlen(name) < 3 || strlen(name) > 31 ||
        strspn(name, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_") != strlen(name) ||
        strlen(pass) < 6 || strlen(pass) > 128 || strcmp(pass, field(data, "confirm_password"))) {
        auth_error(c, type, req_id, "INVALID_ACCOUNT_DATA"); return;
    }
    user_record_t user;
    int found = user_repo_find_by_username(name, &user);
    if (found != 1) {
        auth_error(c, type, req_id, found == 0 ? "USERNAME_EXISTS" : "INTERNAL_ERROR"); return;
    }
    char salt[33], hash[65];
    if (crypto_random_hex(salt, 16) || crypto_hash_password(pass, salt, hash, sizeof(hash))) {
        auth_error(c, type, req_id, "INTERNAL_ERROR"); return;
    }
    int id = user_repo_create(name, hash, salt, g_config.elo_initial);
    if (id < 0) { auth_error(c, type, req_id, "INTERNAL_ERROR"); return; }
    cJSON *out = cJSON_CreateObject();
    cJSON_AddNumberToObject(out, "user_id", id);
    reply_ok(c, type, req_id, out);
}

/*
 * Gắn socket c vào phiên s rồi cho người chơi quay lại trận (mục 19, Trâm).
 * Dùng chung cho AUTH_RESUME (có session_id) và AUTH_LOGIN nhận lại phiên
 * đang mất kết nối (có mật khẩu). with_session_id = 1 thì gửi kèm session_id
 * để client nhớ lại (trường hợp AUTH_LOGIN: app đã tắt nên quên mất).
 */
static void resume_session(client_t *c, session_t *s, const char *type, int req_id, int with_session_id)
{
    /* Gắn socket mới vào phiên */
    s->client = c;
    c->user_id = s->user_id;

    /* Trả thông tin phiên; state cho client biết có đang trong trận không */
    match_t *m = match_find(s->match_id);
    cJSON *out = cJSON_CreateObject();
    if (with_session_id) {
        cJSON_AddStringToObject(out, "session_id", s->session_id);
    }
    cJSON_AddNumberToObject(out, "user_id", s->user_id);
    cJSON_AddStringToObject(out, "username", s->username);
    cJSON_AddNumberToObject(out, "elo", s->elo);
    cJSON_AddStringToObject(out, "state",
                            m == NULL ? "ONLINE" : (m->phase == MATCH_PLAYING ? "IN_GAME" : "PLACING_SHIPS"));
    reply_ok(c, type, req_id, out);
    log_write(LOG_INFO, c->conn_id, s->user_id, type, "khoi phuc phien");

    /* Đang trong trận -> chạy tiếp trận, gửi MATCH_SYNC, báo đối thủ */
    if (m != NULL) {
        match_on_resume(m, s->user_id, timers_now_ms());
    } else {
        s->state = PLAYER_ONLINE;
    }
}

void handle_auth_login(client_t *c, const char *type, int req_id, cJSON *data)
{
    if (c->user_id != NO_USER) { auth_error(c, type, req_id, "ALREADY_LOGGED_IN"); return; }
    const char *name = field(data, "username"), *pass = field(data, "password");
    user_record_t user;
    char hash[65];
    if (!*name || strlen(name) > 31 || !*pass || strlen(pass) > 128) {
        auth_error(c, type, req_id, "INVALID_CREDENTIALS"); return;
    }
    int found = user_repo_find_by_username(name, &user);
    if (found < 0) { auth_error(c, type, req_id, "INTERNAL_ERROR"); return; }
    if (found || crypto_hash_password(pass, user.salt, hash, sizeof(hash)) ||
        strlen(user.password_hash) != 64 || CRYPTO_memcmp(hash, user.password_hash, 64)) {
        auth_error(c, type, req_id, "INVALID_CREDENTIALS"); return;
    }
    session_t *old = session_find_by_user(user.user_id);
    if (old != NULL) {
        /* Phiên cũ còn socket -> đang dùng ở nơi khác */
        if (old->client != NULL) {
            auth_error(c, type, req_id, "ALREADY_LOGGED_IN"); return;
        }
        /* Mục 19 (Trâm): phiên cũ mất socket giữa trận (tắt app, đang chờ 60 giây).
         * Đúng mật khẩu thì nhận lại phiên đó thay cho session_id đã mất. */
        resume_session(c, old, type, req_id, 1);
        return;
    }
    session_t *s = session_create(user.user_id, user.username, user.elo, c);
    if (!s) { auth_error(c, type, req_id, "INTERNAL_ERROR"); return; }
    cJSON *out = cJSON_CreateObject();
    cJSON_AddStringToObject(out, "session_id", s->session_id);
    cJSON_AddNumberToObject(out, "user_id", s->user_id);
    cJSON_AddStringToObject(out, "username", s->username);
    cJSON_AddNumberToObject(out, "elo", s->elo);
    reply_ok(c, type, req_id, out);
    lobby_broadcast_update();
}

void handle_auth_logout(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    lobby_leave(c->user_id, "LEFT");
    session_destroy(session_find_by_client(c));
    c->user_id = NO_USER;
    reply_ok(c, type, req_id, NULL);
    lobby_broadcast_update();
}

/*
 * AUTH_RESUME {session_id} - Trâm, mục 19.
 *
 * Client (client/netc/src/main.c) tự gửi bản tin này ngay sau khi kết nối
 * lại được, nếu trước đó đã đăng nhập. Phiên đăng nhập tách rời socket nên
 * chỉ cần gắn socket mới vào phiên cũ là người chơi quay lại đúng chỗ.
 */
void handle_auth_resume(client_t *c, const char *type, int req_id, cJSON *data)
{
    /* Bước 1: tìm phiên theo session_id */
    const cJSON *sid = cJSON_GetObjectItemCaseSensitive(data, "session_id");
    session_t *s = cJSON_IsString(sid) ? session_find_by_id(sid->valuestring) : NULL;
    if (s == NULL) {
        reply_error(c, type, req_id, "INVALID_SESSION", "Phien da het han, hay dang nhap lai");
        return;
    }

    /* Bước 2: phiên còn gắn socket cũ (server chưa kịp phát hiện mất kết nối)
     * -> tách socket cũ ra rồi đóng nó. Tách trước để khi socket cũ đóng,
     * session_on_disconnect không tìm thấy phiên và không xử lí nhầm. */
    if (s->client != NULL && s->client != c) {
        s->client->user_id = NO_USER;
        s->client->should_close = 1;
    }

    /* Bước 3-5: gắn socket mới, trả thông tin phiên, đang trong trận thì gửi MATCH_SYNC */
    resume_session(c, s, type, req_id, 0);
}

void handle_account_get_profile(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    cJSON *arr = cJSON_CreateArray();
    if (user_repo_ranked(c->user_id, 1, arr) < 0 || cJSON_GetArraySize(arr) != 1) {
        auth_error(c, type, req_id, "INTERNAL_ERROR");
    } else {
        reply_ok(c, type, req_id, cJSON_DetachItemFromArray(arr, 0));
    }
    cJSON_Delete(arr);
}
