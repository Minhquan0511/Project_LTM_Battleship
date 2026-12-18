/*
 * board.c - Bàn cờ và kiểm tra bố trí tàu.
 *
 * Người làm: Đào Bảo Trâm (mục 9 - kiểm tra tính hợp lệ khi bố trí)
 *
 * Ý tưởng chính:
 *   - ship_at[r][c] cho biết ô (r, c) thuộc tàu nào (chỉ số 0..4) hoặc NO_SHIP.
 *     Nhờ mảng này, khi bắn chỉ cần tra một ô là biết trúng tàu nào, không phải
 *     duyệt lại cả đội tàu.
 *   - Kiểm tra bố trí trên một BÀN TẠM. Chỉ khi mọi tàu đều hợp lệ mới chép bàn
 *     tạm vào bàn thật, nên bố trí sai thì bàn thật không bị thay đổi.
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

/*
 * Kiểm tra đội hình có đúng 5, 4, 3, 3, 2 không, KHÔNG phụ thuộc thứ tự
 * client gửi lên (client có thể gửi 2, 3, 5, 4, 3 vẫn hợp lệ).
 *
 * Cách làm: đếm số tàu theo từng độ dài rồi so với đội hình chuẩn.
 *   count_need[len] = số tàu dài len cần có
 *   count_got[len]  = số tàu dài len client gửi
 */
static int is_valid_fleet_lengths(const ship_t ships[FLEET_SIZE])
{
    int count_need[BOARD_SIZE + 1] = { 0 };
    int count_got[BOARD_SIZE + 1] = { 0 };

    for (int i = 0; i < FLEET_SIZE; i++) {
        count_need[FLEET_LENGTHS[i]]++;

        int len = ships[i].length;
        if (len < 1 || len > BOARD_SIZE) {
            return 0; /* độ dài vô lí, chắc chắn sai */
        }
        count_got[len]++;
    }

    for (int len = 1; len <= BOARD_SIZE; len++) {
        if (count_need[len] != count_got[len]) {
            return 0;
        }
    }
    return 1;
}

place_result_t board_place_fleet(board_t *b, const ship_t ships[FLEET_SIZE])
{
    /* Bước 1: đúng số lượng và độ dài các tàu */
    if (!is_valid_fleet_lengths(ships)) {
        return PLACE_WRONG_FLEET;
    }

    /* Bước 2 + 3: đặt thử từng tàu lên bàn tạm */
    board_t temp;
    board_init(&temp);

    for (int i = 0; i < FLEET_SIZE; i++) {
        const ship_t *s = &ships[i];

        if (s->dir != DIR_HORIZONTAL && s->dir != DIR_VERTICAL) {
            return PLACE_WRONG_FLEET;
        }

        /* Duyệt từng ô của tàu: ngang thì cột tăng dần, dọc thì hàng tăng dần */
        for (int k = 0; k < s->length; k++) {
            int r = s->row + (s->dir == DIR_VERTICAL ? k : 0);
            int c = s->col + (s->dir == DIR_HORIZONTAL ? k : 0);

            if (!board_in_range(r, c)) {
                return PLACE_OUT_OF_BOARD;
            }
            if (temp.ship_at[r][c] != NO_SHIP) {
                return PLACE_OVERLAP; /* ô này đã có tàu khác */
            }
            temp.ship_at[r][c] = i;
        }

        temp.ships[i] = *s;
        temp.ships[i].hits = 0;
    }

    /* Bước 4: mọi tàu hợp lệ -> chép bàn tạm vào bàn thật */
    temp.ships_left = FLEET_SIZE;
    *b = temp;
    return PLACE_OK;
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
