/*
 * session.c - Quản lí phiên đăng nhập.
 *
 * Người làm: Nguyễn Minh Quân (mục 4), phần mất kết nối giữa trận: Đào Bảo Trâm (mục 19)
 *
 * TODO(Quân): lưu danh sách phiên (mảng cố định hoặc danh sách liên kết),
 *             sinh session_id bằng crypto_random_hex(), mỗi user chỉ 1 phiên.
 * TODO(Trâm - mục 19): phần mất kết nối giữa trận trong session_on_disconnect.
 */
#include <stddef.h>

#include "session.h"
#include "log.h"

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
    (void)user_id; (void)username; (void)elo; (void)c;
    return NULL; /* TODO(Quân) */
}

session_t *session_find_by_user(int user_id)
{
    (void)user_id;
    return NULL; /* TODO(Quân) */
}

session_t *session_find_by_id(const char *session_id)
{
    (void)session_id;
    return NULL; /* TODO(Quân) */
}

session_t *session_find_by_client(const client_t *c)
{
    (void)c;
    return NULL; /* TODO(Quân) */
}

void session_destroy(session_t *s)
{
    (void)s; /* TODO(Quân) */
}

void session_on_disconnect(client_t *c)
{
    session_t *s = session_find_by_client(c);
    if (s == NULL) {
        return; /* chưa đăng nhập, không cần làm gì */
    }

    s->client = NULL;

    if (s->state == PLAYER_IN_GAME || s->state == PLAYER_PLACING_SHIPS) {
        /* TODO(Trâm - mục 19):
         *  - s->state = PLAYER_DISCONNECTED_IN_GAME, ghi s->disconnected_at
         *  - tạm dừng đồng hồ lượt của trận
         *  - gửi OPPONENT_DISCONNECTED {reconnect_wait_sec} cho đối thủ
         *  - timers.c sẽ xử thua RECONNECT_TIMEOUT nếu quá hạn */
        log_write(LOG_INFO, c->conn_id, s->user_id, NULL, "mat ket noi giua tran");
        return;
    }

    /* TODO(Quân): ở sảnh -> xoá khỏi hàng đợi, huỷ lời mời, OFFLINE,
     *             phát LOBBY_UPDATE, rồi session_destroy(s) */
}
