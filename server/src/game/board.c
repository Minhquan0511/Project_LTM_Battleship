/*
 * board.c - Bàn cờ và kiểm tra bố trí tàu.
 *
 * Người làm: Đào Bảo Trâm (mục 9)
 */
#include <string.h>

#include "board.h"

const int FLEET_LENGTHS[FLEET_SIZE] = { 5, 4, 3, 3, 2 };

void board_init(board_t *b)
{
    memset(b, 0, sizeof(*b));
    for (int r = 0; r < BOARD_SIZE; r++) {
        for (int c = 0; c < BOARD_SIZE; c++) {
            b->ship_at[r][c] = NO_SHIP;
            b->shots[r][c] = SHOT_NONE;
        }
    }
    b->ships_left = 0;
}

int board_in_range(int row, int col)
{
    return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

place_result_t board_place_fleet(board_t *b, const ship_t ships[FLEET_SIZE])
{
    (void)b;
    (void)ships;
    /* TODO(Trâm):
     *  1. Kiểm tra đội hình: sắp xếp độ dài các tàu rồi so với FLEET_LENGTHS
     *     (không phụ thuộc thứ tự client gửi) -> PLACE_WRONG_FLEET
     *  2. Với mỗi tàu: mọi ô phải board_in_range -> PLACE_OUT_OF_BOARD
     *  3. Đặt thử lên một bàn tạm; ô đã có tàu -> PLACE_OVERLAP
     *  4. Hợp lệ hết mới chép bàn tạm vào b, đặt hits = 0, ships_left = FLEET_SIZE
     */
    return PLACE_WRONG_FLEET;
}

const char *board_place_result_code(place_result_t r)
{
    switch (r) {
    case PLACE_OK:           return "OK";
    case PLACE_OUT_OF_BOARD: return "SHIP_OUT_OF_BOARD";
    case PLACE_OVERLAP:      return "SHIP_OVERLAP";
    case PLACE_WRONG_FLEET:  return "WRONG_FLEET";
    }
    return "UNKNOWN";
}
