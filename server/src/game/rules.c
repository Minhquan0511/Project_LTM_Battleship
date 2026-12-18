/*
 * rules.c - Luật bắn và kiểm tra kết thúc.
 *
 * Người làm: Đào Bảo Trâm (mục 9 - kiểm tra nước đi, mục 10 - xác định kết quả)
 *
 * Mỗi phát bắn đi qua 4 bước kiểm tra theo đúng thứ tự:
 *   1. toạ độ nằm trong bàn cờ?        sai -> FIRE_OUT_OF_BOARD
 *   2. ô này đã bị bắn trước đó chưa?   rồi -> FIRE_ALREADY_SHOT
 *   3. ô trống?                          -> FIRE_MISS
 *   4. ô có tàu: tăng số ô trúng của tàu
 *        đủ số ô bằng độ dài tàu -> FIRE_SUNK (đánh dấu cả tàu là chìm)
 *        chưa đủ                 -> FIRE_HIT
 * Bước 1 và 2 sai thì KHÔNG thay đổi gì trên bàn cờ.
 */
#include <stddef.h>

#include "rules.h"

/* Đánh dấu mọi ô của tàu ship_index là SHOT_SUNK */
static void mark_ship_sunk(board_t *b, int ship_index)
{
    const ship_t *s = &b->ships[ship_index];
    for (int k = 0; k < s->length; k++) {
        int r = s->row + (s->dir == DIR_VERTICAL ? k : 0);
        int c = s->col + (s->dir == DIR_HORIZONTAL ? k : 0);
        b->shots[r][c] = SHOT_SUNK;
    }
}

fire_result_t rules_fire(board_t *b, int row, int col, int *sunk_ship_index)
{
    if (sunk_ship_index != NULL) {
        *sunk_ship_index = NO_SHIP;
    }

    /* Bước 1, 2: nước đi không hợp lệ, không đổi bàn cờ */
    if (!board_in_range(row, col)) {
        return FIRE_OUT_OF_BOARD;
    }
    if (b->shots[row][col] != SHOT_NONE) {
        return FIRE_ALREADY_SHOT;
    }

    /* Bước 3: bắn vào ô trống */
    int ship_index = b->ship_at[row][col];
    if (ship_index == NO_SHIP) {
        b->shots[row][col] = SHOT_MISS;
        return FIRE_MISS;
    }

    /* Bước 4: trúng tàu */
    ship_t *s = &b->ships[ship_index];
    s->hits++;
    b->shots[row][col] = SHOT_HIT;

    if (s->hits < s->length) {
        return FIRE_HIT;
    }

    /* Tàu vừa chìm */
    mark_ship_sunk(b, ship_index);
    b->ships_left--;
    if (sunk_ship_index != NULL) {
        *sunk_ship_index = ship_index;
    }
    return FIRE_SUNK;
}

int rules_all_sunk(const board_t *b)
{
    return b->ships_left == 0;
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
