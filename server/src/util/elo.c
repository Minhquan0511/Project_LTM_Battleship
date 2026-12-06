/*
 * elo.c - Tính điểm ELO.
 *
 * Người làm: Nguyễn Minh Quân (mục 14)
 */
#include "util.h"

void elo_update(int winner_elo, int loser_elo, int k,
                int *winner_delta, int *loser_delta)
{
    (void)winner_elo; (void)loser_elo; (void)k;
    /* TODO(Quân):
     *   double expected_win = 1.0 / (1.0 + pow(10, (loser_elo - winner_elo) / 400.0));
     *   *winner_delta = (int)lround(k * (1.0 - expected_win));
     *   *loser_delta  = -(*winner_delta), nhưng không để loser_elo + delta < 0
     *   (nhớ thêm -lm vào Makefile nếu dùng pow) */
    *winner_delta = 0;
    *loser_delta = 0;
}
