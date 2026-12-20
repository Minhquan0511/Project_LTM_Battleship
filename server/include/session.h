/*
 * session.h - Phiên đăng nhập và trạng thái người chơi.
 *
 * Phiên (session) TÁCH RỜI socket: mất socket giữa trận thì phiên vẫn còn,
 * client kết nối lại và gửi AUTH_RESUME {session_id} để gắn socket mới vào.
 *
 * Máy trạng thái (xem docs/protocol.md):
 *   OFFLINE -> ONLINE -> (IN_QUEUE | CHALLENGING) -> PLACING_SHIPS -> IN_GAME
 *   IN_GAME --mất kết nối--> DISCONNECTED_IN_GAME --resume--> IN_GAME
 */
#ifndef SESSION_H
#define SESSION_H

#include "conn.h"

typedef enum {
    PLAYER_OFFLINE = 0,
    PLAYER_ONLINE,
    PLAYER_IN_QUEUE,
    PLAYER_CHALLENGING,
    PLAYER_PLACING_SHIPS,
    PLAYER_IN_GAME,
    PLAYER_DISCONNECTED_IN_GAME
} player_state_t;

#define MAX_SESSIONS 128 /* đủ cho ~100 người chơi */
#define SESSION_ID_LEN 32 /* 16 byte ngẫu nhiên -> 32 kí tự hex */

typedef struct session {
    char session_id[SESSION_ID_LEN + 1];
    int user_id;
    char username[32];
    int elo;
    player_state_t state;
    client_t *client;       /* NULL khi đang mất kết nối  */
    int match_id;           /* -1 nếu không trong trận    */
    long disconnected_at;   /* thời điểm mất kết nối (s)  */
} session_t;

const char *session_state_name(player_state_t s);

/* Tạo / tìm / huỷ phiên. session_at(i): phiên ở ô i (0..MAX_SESSIONS-1), NULL nếu trống */
session_t *session_at(int i);
session_t *session_create(int user_id, const char *username, int elo, client_t *c);
session_t *session_find_by_user(int user_id);
session_t *session_find_by_id(const char *session_id);
session_t *session_find_by_client(const client_t *c);
void session_destroy(session_t *s);

/* Gọi khi socket bị đóng (client thoát hoặc mất mạng).
 * Trâm (mục 19, đã xong): đang trong trận thì gọi match_on_disconnect() -
 * giữ trận, chuyển DISCONNECTED_IN_GAME, báo OPPONENT_DISCONNECTED cho đối thủ.
 * Ở sảnh: huỷ lời mời (CHALLENGE_CANCELLED LEFT), xoá phiên, phát LOBBY_UPDATE. */
void session_on_disconnect(client_t *c);

#endif
