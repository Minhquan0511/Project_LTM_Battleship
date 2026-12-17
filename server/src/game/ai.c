/*
 * ai.c - Máy chơi Battleship.
 *
 * Người làm: Nguyễn Minh Quân (mục 18)
 *
 * EASY  : chọn ngẫu nhiên một ô chưa bắn
 * MEDIUM: HUNT (ngẫu nhiên) / TARGET (sau khi trúng thì thử 4 ô kề)
 * HARD  : bản đồ xác suất - đếm số cách đặt các tàu còn lại phủ lên mỗi ô
 */
#include <stdlib.h>

#include "util.h"

void ai_init(ai_state_t *ai, ai_level_t level)
{
    ai->level = level;
    /* TODO(Quân) */
}

void ai_choose_shot(ai_state_t *ai, const shot_state_t known[BOARD_SIZE][BOARD_SIZE],
                    int *row, int *col)
{
    (void)ai;
    /* TODO(Quân): tạm thời quét tuần tự ô chưa bắn đầu tiên */
    for (int r = 0; r < BOARD_SIZE; r++) {
        for (int c = 0; c < BOARD_SIZE; c++) {
            if (known[r][c] == SHOT_NONE) {
                *row = r;
                *col = c;
                return;
            }
        }
    }
    *row = 0;
    *col = 0;
}

void ai_random_fleet(ship_t ships[FLEET_SIZE])
{
    /* TODO(Quân): đặt ngẫu nhiên, thử lại tới khi board_place_fleet == PLACE_OK */
    for (int i = 0; i < FLEET_SIZE; i++) {
        ships[i].length = FLEET_LENGTHS[i];
        ships[i].row = i * 2;
        ships[i].col = 0;
        ships[i].dir = DIR_HORIZONTAL;
        ships[i].hits = 0;
    }
}
