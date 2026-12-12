/*
 * ai.c - Máy chơi Battleship.
 *
 * Người làm: Nguyễn Minh Quân (mục 18)
 *
 * EASY  : chọn ngẫu nhiên một ô chưa bắn
 * MEDIUM: HUNT (ngẫu nhiên) / TARGET (sau khi trúng thì thử 4 ô kề)
 * HARD  : bản đồ xác suất - đếm số cách đặt các tàu còn lại phủ lên mỗi ô
 */
#include "util.h"

void ai_init(ai_state_t *ai, ai_level_t level)
{
    ai->level = level; /* TODO(Quân) */
}

void ai_choose_shot(ai_state_t *ai, const shot_state_t known[BOARD_SIZE][BOARD_SIZE], int *row, int *col)
{
    (void)ai;
    (void)known;
    /* TODO(Quân) */
    *row = 0;
    *col = 0;
}

void ai_random_fleet(ship_t ships[FLEET_SIZE])
{
    (void)ships;
    /* TODO(Quân): đặt ngẫu nhiên, thử lại tới khi board_place_fleet == PLACE_OK */
}
