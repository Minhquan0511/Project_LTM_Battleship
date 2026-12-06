/*
 * test_board.c - Unit test cho game/board.c và game/rules.c.
 *
 * Chạy: make test
 * Các test này sẽ FAIL cho tới khi cài đặt xong các hàm TODO trong
 * board.c / rules.c. Mục tiêu: làm cho tất cả chuyển sang PASS.
 */
#include <stdio.h>

#include "board.h"
#include "rules.h"

static int g_total = 0;
static int g_failed = 0;

#define CHECK(cond) do {                                              \
        g_total++;                                                    \
        if (!(cond)) {                                                \
            g_failed++;                                               \
            printf("  FAIL %s:%d  %s\n", __FILE__, __LINE__, #cond);  \
        }                                                             \
    } while (0)

/* Đội hình hợp lệ: mỗi tàu nằm ngang trên một hàng chẵn */
static void make_valid_fleet(ship_t ships[FLEET_SIZE])
{
    for (int i = 0; i < FLEET_SIZE; i++) {
        ships[i].length = FLEET_LENGTHS[i];
        ships[i].row = i * 2;
        ships[i].col = 0;
        ships[i].dir = DIR_HORIZONTAL;
        ships[i].hits = 0;
    }
}

static void test_init(void)
{
    printf("test_init\n");
    board_t b;
    board_init(&b);
    CHECK(b.ship_at[0][0] == NO_SHIP);
    CHECK(b.shots[9][9] == SHOT_NONE);
    CHECK(board_in_range(0, 0));
    CHECK(!board_in_range(10, 0));
    CHECK(!board_in_range(0, -1));
}

static void test_place_valid(void)
{
    printf("test_place_valid\n");
    board_t b;
    ship_t ships[FLEET_SIZE];
    board_init(&b);
    make_valid_fleet(ships);
    CHECK(board_place_fleet(&b, ships) == PLACE_OK);
    CHECK(b.ships_left == FLEET_SIZE);
    CHECK(b.ship_at[0][4] == 0);       /* tàu 5 ô ở hàng 0 */
    CHECK(b.ship_at[0][5] == NO_SHIP);
}

static void test_place_out_of_board(void)
{
    printf("test_place_out_of_board\n");
    board_t b;
    ship_t ships[FLEET_SIZE];
    board_init(&b);
    make_valid_fleet(ships);
    ships[0].col = 6;                  /* 6 + 5 = 11 > 10 */
    CHECK(board_place_fleet(&b, ships) == PLACE_OUT_OF_BOARD);
}

static void test_place_overlap(void)
{
    printf("test_place_overlap\n");
    board_t b;
    ship_t ships[FLEET_SIZE];
    board_init(&b);
    make_valid_fleet(ships);
    ships[1].row = 0;                  /* tàu 4 ô đè lên tàu 5 ô */
    CHECK(board_place_fleet(&b, ships) == PLACE_OVERLAP);
}

static void test_place_wrong_fleet(void)
{
    printf("test_place_wrong_fleet\n");
    board_t b;
    ship_t ships[FLEET_SIZE];
    board_init(&b);
    make_valid_fleet(ships);
    ships[4].length = 5;               /* hai tàu 5 ô */
    CHECK(board_place_fleet(&b, ships) == PLACE_WRONG_FLEET);
}

static void test_fire(void)
{
    printf("test_fire\n");
    board_t b;
    ship_t ships[FLEET_SIZE];
    board_init(&b);
    make_valid_fleet(ships);
    board_place_fleet(&b, ships);

    int sunk = NO_SHIP;
    CHECK(rules_fire(&b, 1, 0, &sunk) == FIRE_MISS);
    CHECK(rules_fire(&b, 1, 0, &sunk) == FIRE_ALREADY_SHOT);
    CHECK(rules_fire(&b, 10, 0, &sunk) == FIRE_OUT_OF_BOARD);

    /* tàu 2 ô (chỉ số 4) ở hàng 8, cột 0-1 */
    CHECK(rules_fire(&b, 8, 0, &sunk) == FIRE_HIT);
    CHECK(rules_fire(&b, 8, 1, &sunk) == FIRE_SUNK);
    CHECK(sunk == 4);
    CHECK(b.ships_left == FLEET_SIZE - 1);
    CHECK(!rules_all_sunk(&b));
}

static void test_all_sunk(void)
{
    printf("test_all_sunk\n");
    board_t b;
    ship_t ships[FLEET_SIZE];
    board_init(&b);
    make_valid_fleet(ships);
    board_place_fleet(&b, ships);

    for (int i = 0; i < FLEET_SIZE; i++) {
        for (int c = 0; c < FLEET_LENGTHS[i]; c++) {
            rules_fire(&b, i * 2, c, NULL);
        }
    }
    CHECK(rules_all_sunk(&b));
}

int main(void)
{
    test_init();
    test_place_valid();
    test_place_out_of_board();
    test_place_overlap();
    test_place_wrong_fleet();
    test_fire();
    test_all_sunk();

    printf("\n%d/%d kiem tra PASS\n", g_total - g_failed, g_total);
    return g_failed == 0 ? 0 : 1;
}
