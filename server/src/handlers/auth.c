/*
 * Đăng kí, đăng nhập, đăng xuất, khôi phục phiên.
 *
 * AUTH_REGISTER {username, password, confirm_password}
 *   -> ok {user_id}  |  lỗi USERNAME_EXISTS, INVALID_ACCOUNT_DATA
 * AUTH_LOGIN {username, password}
 *   -> ok {session_id, user_id, username, elo}  |  lỗi INVALID_CREDENTIALS
 *   Tài khoản đã có phiên thì thiết bị mới nhận luôn phiên đó (có thêm state),
 *   thiết bị cũ nhận SESSION_KICKED.
 * AUTH_LOGOUT {}: đang trong trận thì giữ trận chờ đăng nhập lại
 * AUTH_RESUME {session_id}
 *   -> ok {user_id, username, elo, state}  |  lỗi INVALID_SESSION
 * Vào lại phiên khi đang trong trận thì server gửi thêm MATCH_SYNC.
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

/* Đọc một chuỗi trong data, thiếu hoặc sai kiểu thì trả chuỗi rỗng */
static const char *field(cJSON *data, const char *name)
{
    const cJSON *v = cJSON_GetObjectItemCaseSensitive(data, name);
    return cJSON_IsString(v) ? v->valuestring : "";
}

/* Trả lỗi cho client, dùng luôn mã lỗi làm nội dung */
static void auth_error(client_t *c, const char *type, int id, const char *code)
{
    reply_error(c, type, id, code, code);
}

/* Đăng kí tài khoản mới. Đăng kí xong client phải gửi AUTH_LOGIN để vào sảnh */
void handle_auth_register(client_t *c, const char *type, int req_id, cJSON *data)
{
    const char *name = field(data, "username"), *pass = field(data, "password");
    /* Tên dài 3-31 kí tự, chỉ gồm chữ, số và dấu _ (strspn đếm số kí tự hợp lệ
     * ở đầu chuỗi). Mật khẩu dài 6-128 kí tự và phải nhập lại giống nhau */
    if (strlen(name) < 3 || strlen(name) > 31 ||
        strspn(name, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_") != strlen(name) ||
        strlen(pass) < 6 || strlen(pass) > 128 || strcmp(pass, field(data, "confirm_password"))) {
        auth_error(c, type, req_id, "INVALID_ACCOUNT_DATA"); return;
    }
    user_record_t user;
    /* found: 0 = tên đã có người dùng, 1 = chưa có, -1 = lỗi database */
    int found = user_repo_find_by_username(name, &user);
    if (found != 1) {
        auth_error(c, type, req_id, found == 0 ? "USERNAME_EXISTS" : "INTERNAL_ERROR"); return;
    }
    /* Không lưu mật khẩu, chỉ lưu salt ngẫu nhiên và mã băm của mật khẩu + salt */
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
 * Gắn socket c vào phiên s rồi cho người chơi quay lại trận.
 * Dùng chung cho AUTH_RESUME và AUTH_LOGIN nhận lại phiên cũ.
 * with_session_id = 1 thì gửi kèm session_id để client nhớ.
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
        lobby_leave(s->user_id, "LEFT"); /* màn hình mới không biết lời mời cũ */
        lobby_broadcast_update();
    }
}

/* Đăng nhập. Tài khoản chưa có phiên thì tạo phiên mới, đã có phiên thì
 * thiết bị này nhận luôn phiên đó */
void handle_auth_login(client_t *c, const char *type, int req_id, cJSON *data)
{
    const char *name = field(data, "username"), *pass = field(data, "password");
    user_record_t user;
    char hash[65];
    if (!*name || strlen(name) > 31 || !*pass || strlen(pass) > 128) {
        auth_error(c, type, req_id, "INVALID_CREDENTIALS"); return;
    }
    int found = user_repo_find_by_username(name, &user);
    if (found < 0) { auth_error(c, type, req_id, "INTERNAL_ERROR"); return; }
    /* Băm mật khẩu vừa nhập với salt đã lưu rồi so với mã băm trong database.
     * Sai tên hay sai mật khẩu đều trả cùng một lỗi để người lạ không dò được tên.
     * CRYPTO_memcmp luôn so hết chuỗi nên không lộ thông tin qua thời gian chạy */
    if (found || crypto_hash_password(pass, user.salt, hash, sizeof(hash)) ||
        strlen(user.password_hash) != 64 || CRYPTO_memcmp(hash, user.password_hash, 64)) {
        auth_error(c, type, req_id, "INVALID_CREDENTIALS"); return;
    }
    /* Socket này đang giữ tài khoản khác -> rời tài khoản đó trước */
    if (c->user_id != NO_USER && c->user_id != user.user_id) {
        session_on_disconnect(c);
        c->user_id = NO_USER;
    }
    session_t *old = session_find_by_user(user.user_id);
    if (old != NULL) {
        /* Đổi session_id để thiết bị cũ không AUTH_RESUME giành lại phiên */
        if (crypto_random_hex(old->session_id, SESSION_ID_LEN / 2)) {
            auth_error(c, type, req_id, "INTERNAL_ERROR"); return;
        }
        /* Báo cho thiết bị cũ là tài khoản vừa đăng nhập ở nơi khác */
        if (old->client != NULL && old->client != c) {
            reply_event(old->client, "SESSION_KICKED", NULL);
            old->client->user_id = NO_USER;
        }
        resume_session(c, old, type, req_id, 1);
        return;
    }
    /* Chưa có phiên nào: tạo phiên mới và trả session_id cho client nhớ */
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

/* Đăng xuất: tách tài khoản khỏi kết nối, còn socket vẫn mở để đăng nhập lại */
void handle_auth_logout(client_t *c, const char *type, int req_id, cJSON *data)
{
    (void)data;
    session_on_disconnect(c); /* ở sảnh thì xoá phiên, giữa trận thì giữ chờ đăng nhập lại */
    c->user_id = NO_USER;
    reply_ok(c, type, req_id, NULL);
}

/*
 * Client tự gửi AUTH_RESUME sau khi kết nối lại, nếu trước đó đã đăng nhập.
 * Chỉ cần gắn socket mới vào phiên cũ là người chơi quay lại đúng chỗ.
 */
void handle_auth_resume(client_t *c, const char *type, int req_id, cJSON *data)
{
    /* Tìm phiên theo session_id */
    const cJSON *sid = cJSON_GetObjectItemCaseSensitive(data, "session_id");
    session_t *s = cJSON_IsString(sid) ? session_find_by_id(sid->valuestring) : NULL;
    if (s == NULL) {
        reply_error(c, type, req_id, "INVALID_SESSION", "Phien da het han, hay dang nhap lai");
        return;
    }

    /* Phiên còn gắn socket cũ thì tách ra rồi đóng nó. Phải tách trước để khi
     * socket cũ đóng, session_on_disconnect không xử lí nhầm phiên này. */
    if (s->client != NULL && s->client != c) {
        s->client->user_id = NO_USER;
        s->client->should_close = 1;
        s->client->close_reason = "phien da chuyen sang ket noi moi";
    }

    /* Gắn socket mới và trả thông tin phiên */
    resume_session(c, s, type, req_id, 0);
}

/* Trả thông tin của chính mình: hạng, tên, ELO, số trận thắng / thua */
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
