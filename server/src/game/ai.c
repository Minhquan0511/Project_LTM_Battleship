/*
 * Máy chơi Battleship.
 *
 * Mỗi ô chưa bắn được chấm điểm, rồi chọn ngẫu nhiên một ô điểm cao nhất:
 *   EASY  : mọi ô bằng điểm nhau (bắn ngẫu nhiên)
 *   MEDIUM: ưu tiên ô kề ô đã trúng của tàu chưa chìm
 *   HARD  : đếm số cách đặt tàu đi qua ô, cách nào đi qua ô đã trúng
 *           thì được cộng nhiều điểm hơn
 */
#include <stdlib.h>
#include "util.h"

/* Đặt độ khó cho máy, gọi khi tạo trận */
void ai_init(ai_state_t *ai, ai_level_t level)
{
    ai->level = level;
}

/* Chọn ô để máy bắn, kết quả ghi vào *row, *col.
 * known là những gì máy biết về bàn đối thủ: ô chưa bắn, trượt, trúng hay đã chìm.
 * Máy không biết vị trí tàu chưa bắn trúng */
void ai_choose_shot(ai_state_t *ai, const shot_state_t known[BOARD_SIZE][BOARD_SIZE],
                    int *row, int *col)
{
    /* DR, DC: bước đi tới 4 ô kề (trên, dưới, trái, phải).
     * score[r][c] là điểm của từng ô, ô điểm cao thì đáng bắn hơn */
    static const int DR[4] = { -1, 1, 0, 0 }, DC[4] = { 0, 0, -1, 1 };
    int score[BOARD_SIZE][BOARD_SIZE] = { { 0 } };

    for (int r = 0; r < BOARD_SIZE; r++)
        for (int c = 0; c < BOARD_SIZE; c++) {
            /* Mọi độ khó: ô chưa bắn được 1 điểm. EASY chỉ có điều kiện này */
            if (known[r][c] == SHOT_NONE) score[r][c] += 1;
            /* MEDIUM: ô (r, c) đã trúng mà tàu chưa chìm thì phần còn lại của tàu
             * nằm ngay bên cạnh, nên 4 ô kề chưa bắn được cộng 100 điểm */
            if (ai->level == AI_MEDIUM && known[r][c] == SHOT_HIT)
                for (int k = 0; k < 4; k++) {
                    int nr = r + DR[k], nc = c + DC[k];
                    if (board_in_range(nr, nc) && known[nr][nc] == SHOT_NONE) score[nr][nc] += 100;
                }
            /* HARD: thử đặt từng tàu bắt đầu từ ô (r, c), v = 0 là ngang, v = 1 là dọc.
             * Ô nào có nhiều cách đặt tàu đi qua thì được nhiều điểm */
            if (ai->level == AI_HARD)
                for (int i = 0; i < FLEET_SIZE; i++)
                    for (int v = 0; v < 2; v++) {
                        /* hits: số ô đã trúng mà cách đặt này đi qua, ok = 0: không thể đặt ở đây */
                        int len = FLEET_LENGTHS[i], hits = 0, ok = 1;
                        for (int j = 0; j < len && ok; j++) {
                            int rr = r + v * j, cc = c + (1 - v) * j;
                            /* Tàu không thể ra ngoài bàn, nằm trên ô trượt hoặc ô của tàu đã chìm */
                            if (!board_in_range(rr, cc) || known[rr][cc] == SHOT_MISS ||
                                known[rr][cc] == SHOT_SUNK) ok = 0;
                            else hits += known[rr][cc] == SHOT_HIT;
                        }
                        for (int j = 0; j < len && ok; j++) {
                            int rr = r + v * j, cc = c + (1 - v) * j;
                            /* Mỗi cách đặt cộng 1 điểm, đi qua mỗi ô đã trúng thì thêm 50 điểm */
                            if (known[rr][cc] == SHOT_NONE) score[rr][cc] += 1 + 50 * hits;
                        }
                    }
        }

    /* Tìm ô điểm cao nhất. n là số ô cùng điểm cao nhất đã gặp: ô thứ n được chọn
     * với xác suất 1/n, nhờ vậy các ô bằng điểm có cơ hội như nhau */
    int best = 0, n = 0;
    *row = *col = 0;
    for (int r = 0; r < BOARD_SIZE; r++)
        for (int c = 0; c < BOARD_SIZE; c++) {
            if (known[r][c] != SHOT_NONE) continue;
            if (score[r][c] > best) { best = score[r][c]; n = 0; }
            if (score[r][c] == best && rand() % ++n == 0) { *row = r; *col = c; }
        }
}

/* Xếp đội tàu ngẫu nhiên cho máy: mỗi tàu chọn đại một chỗ, đè lên tàu khác thì chọn lại */
void ai_random_fleet(ship_t ships[FLEET_SIZE])
{
    /* used[r][c] = 1 nếu ô đã có tàu */
    int used[BOARD_SIZE][BOARD_SIZE] = { { 0 } };
    for (int i = 0; i < FLEET_SIZE; i++) {
        ship_t *s = &ships[i];
        int len = FLEET_LENGTHS[i], ok = 0;
        while (!ok) {
            s->dir = rand() % 2 ? DIR_VERTICAL : DIR_HORIZONTAL;
            int v = s->dir == DIR_VERTICAL;
            /* Trừ bớt theo độ dài tàu để tàu không bao giờ thò ra ngoài bàn */
            s->row = rand() % (BOARD_SIZE - v * (len - 1));
            s->col = rand() % (BOARD_SIZE - (1 - v) * (len - 1));
            ok = 1;
            /* Chỉ cần một ô đã có tàu thì ok = 0 và phải chọn lại */
            for (int j = 0; j < len; j++) ok &= !used[s->row + v * j][s->col + (1 - v) * j];
        }
        for (int j = 0; j < len; j++)
            used[s->row + (s->dir == DIR_VERTICAL) * j][s->col + (s->dir == DIR_HORIZONTAL) * j] = 1;
        s->length = len;
        s->hits = 0;
    }
}
