/*
 * handlers.h - Khai báo tất cả handler. Mỗi handler ứng với một loại bản tin
 * client gửi lên. Bảng ánh xạ "type" -> handler nằm trong dispatcher.c.
 */
#ifndef HANDLERS_H
#define HANDLERS_H

#include "dispatcher.h"
#include "session.h"

/* ---------- handlers/auth.c (Quân) ---------- */
void handle_auth_register(client_t *c, const char *type, int req_id, cJSON *data);
void handle_auth_login(client_t *c, const char *type, int req_id, cJSON *data);
void handle_auth_logout(client_t *c, const char *type, int req_id, cJSON *data);
void handle_auth_resume(client_t *c, const char *type, int req_id, cJSON *data);
void handle_account_get_profile(client_t *c, const char *type, int req_id, cJSON *data);

/* ---------- handlers/lobby.c (Quân) ---------- */
void handle_lobby_list(client_t *c, const char *type, int req_id, cJSON *data);
void handle_challenge_send(client_t *c, const char *type, int req_id, cJSON *data);
void handle_challenge_cancel(client_t *c, const char *type, int req_id, cJSON *data);
void handle_challenge_accept(client_t *c, const char *type, int req_id, cJSON *data);
void handle_challenge_decline(client_t *c, const char *type, int req_id, cJSON *data);
void handle_ai_match_create(client_t *c, const char *type, int req_id, cJSON *data);
void handle_leaderboard_get(client_t *c, const char *type, int req_id, cJSON *data);
/* Huỷ mọi lời mời liên quan tới user, báo CHALLENGE_CANCELLED {reason} cho hai bên */
void lobby_leave(int user_id, const char *reason);

/* Gửi LOBBY_UPDATE cho mọi người đang ở sảnh. match.c gọi mỗi khi trạng thái
 * người chơi đổi (vào trận, kết thúc trận). */
void lobby_broadcast_update(void);

/* ---------- handlers/match.c (Trâm) ---------- */
void handle_match_place_ships(client_t *c, const char *type, int req_id, cJSON *data);
void handle_game_fire(client_t *c, const char *type, int req_id, cJSON *data);
void handle_match_surrender(client_t *c, const char *type, int req_id, cJSON *data);
void handle_rematch_send(client_t *c, const char *type, int req_id, cJSON *data);
void handle_rematch_accept(client_t *c, const char *type, int req_id, cJSON *data);
void handle_rematch_decline(client_t *c, const char *type, int req_id, cJSON *data);
void handle_history_list(client_t *c, const char *type, int req_id, cJSON *data);
void handle_history_get(client_t *c, const char *type, int req_id, cJSON *data);

#endif
