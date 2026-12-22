/*
 * Tính ELO, băm mật khẩu, sinh số ngẫu nhiên và máy chơi (AI).
 */
#ifndef UTIL_H
#define UTIL_H

#include "board.h"

/* Tính điểm ELO được cộng / trừ sau một trận.
 * Kì vọng thắng: E_a = 1 / (1 + 10^((R_b - R_a) / 400))
 * ELO mới       : R_a' = R_a + K * (S_a - E_a),  S_a = 1 thắng, 0 thua
 * Điểm không được nhỏ hơn 0. */
void elo_update(int winner_elo, int loser_elo, int k,
                int *winner_delta, int *loser_delta);

/* Sinh chuỗi hex ngẫu nhiên (salt, session_id) và băm mật khẩu bằng PBKDF2 */
int crypto_random_hex(char *out, int n_bytes);            /* out cần 2*n_bytes+1 */
int crypto_hash_password(const char *password, const char *salt_hex,
                         char *out_hex, int out_size);

/* Độ khó của máy */
typedef enum { AI_EASY = 0, AI_MEDIUM, AI_HARD } ai_level_t;

typedef struct {
    ai_level_t level;
    /* Không cần nhớ gì thêm: máy chọn ô dựa vào bàn "known" */
} ai_state_t;

void ai_init(ai_state_t *ai, ai_level_t level);
/* Chọn ô để bắn dựa trên những gì AI đã biết về bàn đối thủ */
void ai_choose_shot(ai_state_t *ai, const shot_state_t known[BOARD_SIZE][BOARD_SIZE],
                    int *row, int *col);
/* Xếp một đội tàu ngẫu nhiên hợp lệ cho máy */
void ai_random_fleet(ship_t ships[FLEET_SIZE]);

#endif
