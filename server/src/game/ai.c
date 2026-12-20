/*
 * ai.c - Máy chơi Battleship.
 *
 * Người làm: Nguyễn Minh Quân (mục 18)
 *
 * Mỗi ô chưa bắn được chấm điểm, rồi chọn ngẫu nhiên một ô điểm cao nhất:
 * EASY  : mọi ô như nhau (bắn ngẫu nhiên)
 * MEDIUM: ô kề một ô đã trúng (tàu chưa chìm) được ưu tiên (HUNT/TARGET)
 * HARD  : bản đồ xác suất - đếm số cách đặt tàu phủ lên ô, cách đặt đi qua
 *         ô đã trúng được cộng rất nhiều điểm
 * AI không cần nhớ gì: mọi thứ suy ra từ bàn "known".
 */
#include <stdlib.h>
#include "util.h"

void ai_init(ai_state_t *ai, ai_level_t level)
{
    ai->level = level;
}

void ai_choose_shot(ai_state_t *ai, const shot_state_t known[BOARD_SIZE][BOARD_SIZE],
                    int *row, int *col)
{
    static const int DR[4] = { -1, 1, 0, 0 }, DC[4] = { 0, 0, -1, 1 };
    int score[BOARD_SIZE][BOARD_SIZE] = { { 0 } };

    for (int r = 0; r < BOARD_SIZE; r++)
        for (int c = 0; c < BOARD_SIZE; c++) {
            if (known[r][c] == SHOT_NONE) score[r][c] += 1;
            if (ai->level == AI_MEDIUM && known[r][c] == SHOT_HIT)
                for (int k = 0; k < 4; k++) {
                    int nr = r + DR[k], nc = c + DC[k];
                    if (board_in_range(nr, nc) && known[nr][nc] == SHOT_NONE) score[nr][nc] += 100;
                }
            if (ai->level == AI_HARD)
                for (int i = 0; i < FLEET_SIZE; i++)
                    for (int v = 0; v < 2; v++) {
                        int len = FLEET_LENGTHS[i], hits = 0, ok = 1;
                        for (int j = 0; j < len && ok; j++) {
                            int rr = r + v * j, cc = c + (1 - v) * j;
                            if (!board_in_range(rr, cc) || known[rr][cc] == SHOT_MISS ||
                                known[rr][cc] == SHOT_SUNK) ok = 0;
                            else hits += known[rr][cc] == SHOT_HIT;
                        }
                        for (int j = 0; j < len && ok; j++) {
                            int rr = r + v * j, cc = c + (1 - v) * j;
                            if (known[rr][cc] == SHOT_NONE) score[rr][cc] += 1 + 50 * hits;
                        }
                    }
        }

    int best = 0, n = 0;
    *row = *col = 0;
    for (int r = 0; r < BOARD_SIZE; r++)
        for (int c = 0; c < BOARD_SIZE; c++) {
            if (known[r][c] != SHOT_NONE) continue;
            if (score[r][c] > best) { best = score[r][c]; n = 0; }
            if (score[r][c] == best && rand() % ++n == 0) { *row = r; *col = c; }
        }
}

void ai_random_fleet(ship_t ships[FLEET_SIZE])
{
    int used[BOARD_SIZE][BOARD_SIZE] = { { 0 } };
    for (int i = 0; i < FLEET_SIZE; i++) {
        ship_t *s = &ships[i];
        int len = FLEET_LENGTHS[i], ok = 0;
        while (!ok) {
            s->dir = rand() % 2 ? DIR_VERTICAL : DIR_HORIZONTAL;
            int v = s->dir == DIR_VERTICAL;
            s->row = rand() % (BOARD_SIZE - v * (len - 1));
            s->col = rand() % (BOARD_SIZE - (1 - v) * (len - 1));
            ok = 1;
            for (int j = 0; j < len; j++) ok &= !used[s->row + v * j][s->col + (1 - v) * j];
        }
        for (int j = 0; j < len; j++)
            used[s->row + (s->dir == DIR_VERTICAL) * j][s->col + (s->dir == DIR_HORIZONTAL) * j] = 1;
        s->length = len;
        s->hits = 0;
    }
}
