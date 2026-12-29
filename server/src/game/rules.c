/*
 * Luật bắn và kiểm tra kết thúc trận.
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

/* Bắn vào ô (row, col) của bàn b và cập nhật bàn cờ. Trả về trượt, trúng, chìm
 * hoặc lỗi. Nếu có tàu chìm thì *sunk_ship_index là chỉ số của tàu đó */
fire_result_t rules_fire(board_t *b, int row, int col, int *sunk_ship_index)
{
    if (sunk_ship_index != NULL) {
        *sunk_ship_index = NO_SHIP;
    }

    /* Nước đi không hợp lệ: không đổi bàn cờ */
    if (!board_in_range(row, col)) {
        return FIRE_OUT_OF_BOARD;
    }
    if (b->shots[row][col] != SHOT_NONE) {
        return FIRE_ALREADY_SHOT;
    }

    /* Bắn vào ô trống */
    int ship_index = b->ship_at[row][col];
    if (ship_index == NO_SHIP) {
        b->shots[row][col] = SHOT_MISS;
        return FIRE_MISS;
    }

    /* Trúng tàu */
    ship_t *s = &b->ships[ship_index];
    s->hits++;
    b->shots[row][col] = SHOT_HIT;

    /* Còn ô chưa trúng thì tàu chưa chìm */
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

/* 1 nếu mọi tàu trên bàn đã chìm, tức là chủ bàn này thua */
int rules_all_sunk(const board_t *b)
{
    return b->ships_left == 0;
}

/* Đổi kết quả bắn thành chuỗi để gửi cho client và lưu database */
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
