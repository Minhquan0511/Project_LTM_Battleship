/*
 * elo.c - Tính điểm ELO.
 *
 * Người làm: Nguyễn Minh Quân (mục 14)
 */
#include <math.h>
#include "util.h"

void elo_update(int winner_elo, int loser_elo, int k,
                int *winner_delta, int *loser_delta)
{
    double expected_win = 1.0 / (1.0 + pow(10, (loser_elo - winner_elo) / 400.0));
    int d = (int)lround(k * (1.0 - expected_win));
    *winner_delta = d;
    *loser_delta = loser_elo < d ? -loser_elo : -d; /* không xuống dưới 0 */
}
