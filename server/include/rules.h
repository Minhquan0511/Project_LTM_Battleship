/*
 * rules.h - Luật bắn và xác định kết thúc trận (LOGIC THUẦN).
 *
 * Người làm: Đào Bảo Trâm (mục 9, 10)
 */
#ifndef RULES_H
#define RULES_H

#include "board.h"

typedef enum {
    FIRE_MISS = 0,
    FIRE_HIT,
    FIRE_SUNK,
    FIRE_OUT_OF_BOARD,   /* toạ độ ngoài bàn cờ    */
    FIRE_ALREADY_SHOT    /* ô này đã bị bắn trước đó */
} fire_result_t;

/* Bắn vào ô (row, col) trên bàn cờ b của đối thủ.
 * Nếu kết quả là FIRE_SUNK thì *sunk_ship_index = chỉ số tàu vừa chìm,
 * ngược lại *sunk_ship_index = NO_SHIP. Có thể truyền NULL.
 * Nước đi không hợp lệ KHÔNG làm thay đổi bàn cờ. */
fire_result_t rules_fire(board_t *b, int row, int col, int *sunk_ship_index);

/* 1 nếu toàn bộ tàu trên bàn đã chìm */
int rules_all_sunk(const board_t *b);

/* "MISS", "HIT", "SUNK", "OUT_OF_BOARD", "CELL_ALREADY_SHOT" */
const char *rules_fire_result_code(fire_result_t r);

#endif
