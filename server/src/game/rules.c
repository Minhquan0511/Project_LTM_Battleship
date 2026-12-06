/*
 * rules.c - Luật bắn và kiểm tra kết thúc.
 *
 * Người làm: Đào Bảo Trâm (mục 9, 10)
 */
#include <stddef.h>

#include "rules.h"

fire_result_t rules_fire(board_t *b, int row, int col, int *sunk_ship_index)
{
    (void)b;
    if (sunk_ship_index != NULL) {
        *sunk_ship_index = NO_SHIP;
    }
    /* TODO(Trâm):
     *  1. !board_in_range(row, col)           -> FIRE_OUT_OF_BOARD
     *  2. b->shots[row][col] != SHOT_NONE     -> FIRE_ALREADY_SHOT
     *  3. b->ship_at[row][col] == NO_SHIP     -> shots = SHOT_MISS, FIRE_MISS
     *  4. trúng: tăng ships[i].hits, shots = SHOT_HIT
     *     nếu hits == length: đánh dấu mọi ô của tàu là SHOT_SUNK,
     *     ships_left--, *sunk_ship_index = i, trả FIRE_SUNK
     *     ngược lại trả FIRE_HIT */
    if (!board_in_range(row, col)) {
        return FIRE_OUT_OF_BOARD;
    }
    return FIRE_MISS;
}

int rules_all_sunk(const board_t *b)
{
    (void)b;
    return 0; /* TODO(Trâm): return b->ships_left == 0; */
}

const char *rules_fire_result_code(fire_result_t r)
{
    switch (r) {
    case FIRE_MISS:         return "MISS";
    case FIRE_HIT:          return "HIT";
    case FIRE_SUNK:         return "SUNK";
    case FIRE_OUT_OF_BOARD: return "OUT_OF_BOARD";
    case FIRE_ALREADY_SHOT: return "CELL_ALREADY_SHOT";
    }
    return "UNKNOWN";
}
