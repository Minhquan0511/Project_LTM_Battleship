#include <assert.h>
#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include "db.h"
#include "util.h"
#include "session.h"
#include "cJSON.h"

int main(void)
{
    assert(db_init(":memory:", "sql/schema.sql") == 0);
    char salt[33], salt2[33], hash[65], check[65];
    assert(crypto_random_hex(salt, 16) == 0);
    assert(crypto_random_hex(salt2, 16) == 0);
    assert(strcmp(salt, salt2) != 0);
    assert(crypto_hash_password("123456", salt, hash, sizeof(hash)) == 0);
    int id = user_repo_create("quan_test", hash, salt, 1000);
    assert(id > 0);
    assert(user_repo_create("quan_test", hash, salt, 1000) == -1);
    user_record_t user;
    assert(user_repo_find_by_username("missing", &user) == 1);
    assert(user_repo_find_by_username("quan_test", &user) == 0);
    assert(strcmp(user.password_hash, "123456") != 0);
    assert(crypto_hash_password("123456", user.salt, check, sizeof(check)) == 0);
    assert(strcmp(check, user.password_hash) == 0);
    assert(crypto_hash_password("wrong", user.salt, check, sizeof(check)) == 0);
    assert(strcmp(check, user.password_hash) != 0);
    client_t a = { .user_id = NO_USER }, b = { .user_id = NO_USER };
    session_t *s = session_create(id, user.username, user.elo, &a);
    assert(s && a.user_id == id);
    assert(session_find_by_id(s->session_id) == s);
    assert(session_create(id, user.username, user.elo, &b) == NULL);
    session_destroy(s);
    assert(a.user_id == NO_USER && session_find_by_user(id) == NULL);
    assert(session_create(id, user.username, user.elo, &b));
    session_on_disconnect(&b);
    assert(session_find_by_user(id) == NULL);

    /* Xếp hạng: chỉ có một người nên đứng hạng 1 */
    cJSON *arr = cJSON_CreateArray();
    assert(user_repo_ranked(id, 1, arr) == 0 && cJSON_GetArraySize(arr) == 1);
    assert(cJSON_GetObjectItem(cJSON_GetArrayItem(arr, 0), "rank")->valueint == 1);
    cJSON_Delete(arr);

    /* ELO: K = 32, ngang điểm -> +16/-16, không xuống dưới 0 */
    int dw, dl;
    elo_update(1000, 1000, 32, &dw, &dl);
    assert(dw == 16 && dl == -16);
    elo_update(10, 10, 32, &dw, &dl);
    assert(dw == 16 && dl == -10);

    /* AI: đội tàu ngẫu nhiên đúng luật, chỉ bắn ô chưa bắn, MEDIUM/HARD bám ô trúng */
    for (int t = 0; t < 200; t++) {
        ship_t ships[FLEET_SIZE];
        int cells[BOARD_SIZE][BOARD_SIZE] = { { 0 } }, total = 0;
        ai_random_fleet(ships);
        for (int i = 0; i < FLEET_SIZE; i++)
            for (int j = 0; j < ships[i].length; j++) {
                int r = ships[i].row + (ships[i].dir == DIR_VERTICAL) * j;
                int c = ships[i].col + (ships[i].dir == DIR_HORIZONTAL) * j;
                assert(board_in_range(r, c) && !cells[r][c]);
                cells[r][c] = 1; total++;
            }
        assert(total == 17);
    }
    for (int lv = AI_EASY; lv <= AI_HARD; lv++) {
        ai_state_t ai;
        shot_state_t known[BOARD_SIZE][BOARD_SIZE] = { { 0 } };
        ai_init(&ai, (ai_level_t)lv);
        known[5][5] = SHOT_HIT;
        int r, c;
        ai_choose_shot(&ai, known, &r, &c);
        assert(known[r][c] == SHOT_NONE);
        if (lv != AI_EASY) assert(abs(r - 5) + abs(c - 5) == 1);
        for (int n = 1; n < 100; n++) { ai_choose_shot(&ai, known, &r, &c); known[r][c] = SHOT_MISS; }
        known[r][c] = SHOT_NONE;
        ai_choose_shot(&ai, known, &r, &c);
        assert(known[r][c] == SHOT_NONE);
    }
    db_close();
    puts("PASS: password, SQLite, duplicate account, session, logout, disconnect, rank, ELO, AI");
    return 0;
}
