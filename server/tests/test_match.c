/*
 * Test trận đấu, lưu trận, lịch sử, đầu hàng, tái đấu, mất kết nối,
 * đồng hồ lượt và đấu với máy.
 *
 * Chạy: make test_match
 *
 * Không cần mạng: gọi thẳng các handler với client giả (tests/fakes.c) rồi đọc
 * hộp thư xem server đã gửi gì. Database nằm trong bộ nhớ, chạy xong là mất.
 */
#include <stdio.h>
#include <string.h>

#include "fakes.h"
#include "handlers.h"
#include "match.h"
#include "config.h"
#include "timers.h"
#include "db.h"

static int g_total = 0;
static int g_failed = 0;

#define CHECK(cond) do {                                              \
        g_total++;                                                    \
        if (!(cond)) {                                                \
            g_failed++;                                               \
            printf("  FAIL %s:%d  %s\n", __FILE__, __LINE__, #cond);  \
        }                                                             \
    } while (0)

static const cJSON *get(const cJSON *obj, const char *key)
{
    return cJSON_GetObjectItemCaseSensitive(obj, key);
}

static int data_int(const cJSON *msg, const char *key)
{
    const cJSON *v = get(get(msg, "data"), key);
    return cJSON_IsNumber(v) ? v->valueint : -999;
}

static const char *data_str(const cJSON *msg, const char *key)
{
    const cJSON *v = get(get(msg, "data"), key);
    return cJSON_IsString(v) ? v->valuestring : "";
}

/* Mã lỗi của phản hồi gần nhất có type này ("" nếu thành công) */
static const char *error_code(fake_client_t *fc, const char *type)
{
    const cJSON *msg = fake_last(fc, type);
    const cJSON *code = get(get(msg, "error"), "code");
    return cJSON_IsString(code) ? code->valuestring : "";
}

static int is_ok(fake_client_t *fc, const char *type)
{
    return cJSON_IsTrue(get(fake_last(fc, type), "ok"));
}

static int g_req_id = 1;

/* Gọi handler với data là chuỗi JSON (giống client gửi lên) */
static void send_req(fake_client_t *fc, handler_fn fn, const char *type, const char *json)
{
    cJSON *data = cJSON_Parse(json);
    fn(&fc->client, type, g_req_id++, data);
    cJSON_Delete(data);
}

/* Đội tàu hợp lệ: mỗi tàu nằm ngang ở hàng chẵn 0, 2, 4, 6, 8 */
static const char *FLEET_JSON =
    "{\"match_id\":%d,\"ships\":["
    "{\"length\":5,\"row\":0,\"col\":0,\"dir\":\"H\"},"
    "{\"length\":4,\"row\":2,\"col\":0,\"dir\":\"H\"},"
    "{\"length\":3,\"row\":4,\"col\":0,\"dir\":\"H\"},"
    "{\"length\":3,\"row\":6,\"col\":0,\"dir\":\"H\"},"
    "{\"length\":2,\"row\":8,\"col\":0,\"dir\":\"H\"}]}";

/* Các ô có tàu theo FLEET_JSON (17 ô) */
static const int SHIP_CELLS[17][2] = {
    {0, 0}, {0, 1}, {0, 2}, {0, 3}, {0, 4}, {2, 0}, {2, 1}, {2, 2}, {2, 3},
    {4, 0}, {4, 1}, {4, 2}, {6, 0}, {6, 1}, {6, 2}, {8, 0}, {8, 1},
};

static void place_valid(fake_client_t *fc, int match_id)
{
    char buf[512];
    snprintf(buf, sizeof(buf), FLEET_JSON, match_id);
    send_req(fc, handle_match_place_ships, "MATCH_PLACE_SHIPS", buf);
}

static void fire(fake_client_t *fc, int match_id, int move_no, int row, int col)
{
    char buf[128];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d,\"move_no\":%d,\"row\":%d,\"col\":%d}", match_id, move_no, row, col);
    send_req(fc, handle_game_fire, "GAME_FIRE", buf);
}

/* Cấu hình, database trong bộ nhớ và 3 người chơi giả */

static fake_client_t *A;
static fake_client_t *B;
static fake_client_t *C; /* người ngoài, không thuộc trận */
static session_t *sa;
static session_t *sb;

static void setup(void)
{
    config_load("khong_co_file.conf", &g_config); /* dùng giá trị mặc định */
    g_config.reconnect_wait_sec = 60;
    g_config.turn_time_sec = 30;
    g_config.max_turn_timeouts = 3;
    db_init(":memory:", "sql/schema.sql");

    sqlite3_exec(db_get(),
                 "INSERT INTO Users(user_id, username, password_hash, salt, elo) VALUES"
                 " (1,'tram','x','x',1000), (2,'quan','x','x',1000), (3,'nguoingoai','x','x',1000);",
                 NULL, NULL, NULL);

    A = fake_client_new();
    B = fake_client_new();
    C = fake_client_new();
    sa = session_create(1, "tram", 1000, &A->client);
    sb = session_create(2, "quan", 1000, &B->client);
    session_create(3, "nguoingoai", 1000, &C->client);
}

/* Trả về match_id của trận vừa chơi xong */
static int test_full_match(void)
{
    printf("Tao tran va bo tri tau (muc 9)\n");
    match_t *m = match_create(1, 2, 0, AI_MEDIUM);
    CHECK(m != NULL);
    int mid = m->match_id;
    CHECK(fake_count(A, "MATCH_START") == 1 && fake_count(B, "MATCH_START") == 1);
    CHECK(data_int(fake_last(A, "MATCH_START"), "match_id") == mid);
    CHECK(sa->state == PLAYER_PLACING_SHIPS && sb->state == PLAYER_PLACING_SHIPS);

    char buf[512];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d,\"ships\":[{\"length\":5,\"row\":0,\"col\":0,\"dir\":\"H\"}]}", mid);
    send_req(A, handle_match_place_ships, "MATCH_PLACE_SHIPS", buf);
    CHECK(strcmp(error_code(A, "MATCH_PLACE_SHIPS"), "WRONG_FLEET") == 0);

    snprintf(buf, sizeof(buf), FLEET_JSON, mid);
    char overlap[512];
    snprintf(overlap, sizeof(overlap), "%s", buf);
    char *p = strstr(overlap, "\"row\":2");
    p[6] = '0'; /* tàu 4 ô chuyển lên hàng 0, đè tàu 5 ô */
    send_req(A, handle_match_place_ships, "MATCH_PLACE_SHIPS", overlap);
    CHECK(strcmp(error_code(A, "MATCH_PLACE_SHIPS"), "SHIP_OVERLAP") == 0);

    snprintf(buf, sizeof(buf), "{\"match_id\":%d,\"ships\":["
             "{\"length\":5,\"row\":0,\"col\":7,\"dir\":\"H\"},{\"length\":4,\"row\":2,\"col\":0,\"dir\":\"H\"},"
             "{\"length\":3,\"row\":4,\"col\":0,\"dir\":\"H\"},{\"length\":3,\"row\":6,\"col\":0,\"dir\":\"H\"},"
             "{\"length\":2,\"row\":8,\"col\":0,\"dir\":\"H\"}]}", mid);
    send_req(A, handle_match_place_ships, "MATCH_PLACE_SHIPS", buf);
    CHECK(strcmp(error_code(A, "MATCH_PLACE_SHIPS"), "SHIP_OUT_OF_BOARD") == 0);

    place_valid(C, mid);
    CHECK(strcmp(error_code(C, "MATCH_PLACE_SHIPS"), "NOT_IN_MATCH") == 0);

    place_valid(A, mid);
    CHECK(is_ok(A, "MATCH_PLACE_SHIPS"));
    CHECK(fake_count(A, "MATCH_BEGIN") == 0); /* B chưa xếp xong */
    place_valid(A, mid);
    CHECK(strcmp(error_code(A, "MATCH_PLACE_SHIPS"), "INVALID_STATE") == 0);

    place_valid(B, mid);
    CHECK(fake_count(A, "MATCH_BEGIN") == 1 && fake_count(B, "MATCH_BEGIN") == 1);
    CHECK(sa->state == PLAYER_IN_GAME && sb->state == PLAYER_IN_GAME);
    int first = data_int(fake_last(A, "MATCH_BEGIN"), "first_turn_user_id");
    CHECK(first == 1 || first == 2);

    printf("Ban (muc 8, 9)\n");
    fake_client_t *win = (first == 1) ? A : B;
    fake_client_t *lose = (first == 1) ? B : A;
    int win_id = first;

    fire(lose, mid, 1, 9, 9);
    CHECK(strcmp(error_code(lose, "GAME_FIRE"), "NOT_YOUR_TURN") == 0);
    fire(win, mid, 5, 0, 0);
    CHECK(strcmp(error_code(win, "GAME_FIRE"), "WRONG_MOVE_NO") == 0);
    fire(win, mid, 1, 10, 0);
    CHECK(strcmp(error_code(win, "GAME_FIRE"), "OUT_OF_BOARD") == 0);

    /* Người đi trước bắn trúng hết, người kia luôn bắn trượt ở hàng lẻ */
    int move = 1;
    int wi = 0;
    int li = 0;
    int saw_sunk = 0;
    int saw_repeat_error = 0;
    while (match_find(mid) != NULL) {
        int win_turn = (m->user_ids[m->turn] == win_id);
        if (win_turn) {
            fire(win, mid, move, SHIP_CELLS[wi][0], SHIP_CELLS[wi][1]);
            wi++;
        } else {
            if (!saw_repeat_error && li == 1) {
                /* thử bắn lại ô vừa bắn: phải bị từ chối và không mất lượt */
                fire(lose, mid, move, 1, 0);
                saw_repeat_error = strcmp(error_code(lose, "GAME_FIRE"), "CELL_ALREADY_SHOT") == 0;
            }
            fire(lose, mid, move, 1 + 2 * (li / 10), li % 10);
            li++;
        }
        cJSON *fr = fake_last(A, "FIRE_RESULT");
        CHECK(fr != NULL && data_int(fr, "move_no") == move);
        if (strcmp(data_str(fr, "result"), "SUNK") == 0 && get(get(fr, "data"), "sunk_ship") != NULL) saw_sunk = 1;
        move++;
        if (move > 60) break;
    }
    CHECK(saw_repeat_error);
    CHECK(saw_sunk);
    CHECK(fake_count(A, "FIRE_RESULT") == move - 1 && fake_count(B, "FIRE_RESULT") == move - 1);

    printf("Ket thuc tran va luu (muc 10, 12)\n");
    cJSON *end = fake_last(A, "MATCH_END");
    CHECK(end != NULL && data_int(end, "winner_id") == win_id);
    CHECK(strcmp(data_str(end, "reason"), "ALL_SHIPS_SUNK") == 0);
    const cJSON *changes = get(get(end, "data"), "elo_change");
    CHECK(get(changes, win_id == 1 ? "1" : "2")->valueint == 16);
    CHECK(get(changes, win_id == 1 ? "2" : "1")->valueint == -16);
    CHECK(sa->state == PLAYER_ONLINE && sb->state == PLAYER_ONLINE && sa->match_id == -1);
    CHECK(match_find(mid) == NULL);
    CHECK(match_repo_user_elo(win_id) == 1016 && match_repo_user_elo(3 - win_id) == 984);

    return mid;
}

static void test_history(int mid)
{
    printf("Lich su va xem lai (muc 13)\n");
    send_req(A, handle_history_list, "HISTORY_LIST", "{}");
    const cJSON *list = get(get(fake_last(A, "HISTORY_LIST"), "data"), "matches");
    CHECK(cJSON_GetArraySize(list) == 1);
    const cJSON *row = cJSON_GetArrayItem(list, 0);
    CHECK(get(row, "match_id")->valueint == mid);
    CHECK(strcmp(get(row, "opponent_name")->valuestring, "quan") == 0);

    char buf[64];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d}", mid);
    send_req(A, handle_history_get, "HISTORY_GET", buf);
    const cJSON *rep = get(fake_last(A, "HISTORY_GET"), "data");
    CHECK(cJSON_GetArraySize(get(rep, "ships_a")) == 5 && cJSON_GetArraySize(get(rep, "ships_b")) == 5);
    CHECK(cJSON_GetArraySize(get(rep, "moves")) == fake_count(A, "FIRE_RESULT"));

    send_req(C, handle_history_get, "HISTORY_GET", buf);
    CHECK(strcmp(error_code(C, "HISTORY_GET"), "MATCH_NOT_FOUND") == 0);
}

static match_t *test_rematch(int mid)
{
    printf("Xin dau lai (muc 16)\n");
    char buf[64];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d}", mid);
    send_req(C, handle_rematch_send, "REMATCH_SEND", buf);
    CHECK(strcmp(error_code(C, "REMATCH_SEND"), "MATCH_NOT_FOUND") == 0);

    /* A từ chối -> B được báo, không phải ngồi chờ */
    send_req(B, handle_rematch_send, "REMATCH_SEND", buf);
    CHECK(is_ok(B, "REMATCH_SEND"));
    send_req(A, handle_rematch_decline, "REMATCH_DECLINE", buf);
    CHECK(is_ok(A, "REMATCH_DECLINE"));
    CHECK(fake_last(B, "REMATCH_CANCELLED") != NULL && strcmp(data_str(fake_last(B, "REMATCH_CANCELLED"), "reason"), "DECLINED") == 0);

    /* B tự huỷ -> lời xin bị xoá thật trên server, A được báo */
    send_req(B, handle_rematch_send, "REMATCH_SEND", buf);
    send_req(B, handle_rematch_cancel, "REMATCH_CANCEL", buf);
    CHECK(is_ok(B, "REMATCH_CANCEL"));
    CHECK(fake_last(A, "REMATCH_CANCELLED") != NULL && strcmp(data_str(fake_last(A, "REMATCH_CANCELLED"), "reason"), "CANCELLED") == 0);
    send_req(A, handle_rematch_accept, "REMATCH_ACCEPT", buf);
    CHECK(strcmp(error_code(A, "REMATCH_ACCEPT"), "MATCH_NOT_FOUND") == 0); /* không còn lời xin */

    send_req(B, handle_rematch_send, "REMATCH_SEND", buf);
    CHECK(is_ok(B, "REMATCH_SEND"));
    CHECK(fake_last(A, "REMATCH_RECEIVED") != NULL && data_int(fake_last(A, "REMATCH_RECEIVED"), "from_user_id") == 2);

    send_req(A, handle_rematch_accept, "REMATCH_ACCEPT", buf);
    CHECK(is_ok(A, "REMATCH_ACCEPT"));
    int new_id = data_int(fake_last(B, "MATCH_START"), "match_id");
    CHECK(new_id != mid && fake_count(B, "MATCH_START") == 2);
    return match_find(new_id);
}

static void test_reconnect(match_t *m)
{
    printf("Mat ket noi va ket noi lai (muc 19)\n");
    int mid = m->match_id;
    place_valid(A, mid);
    place_valid(B, mid);
    CHECK(m->phase == MATCH_PLAYING);

    long long now = timers_now_ms();
    match_on_disconnect(m, 1, now);
    CHECK(sa->state == PLAYER_DISCONNECTED_IN_GAME && m->paused);
    CHECK(fake_last(B, "OPPONENT_DISCONNECTED") != NULL);
    CHECK(data_int(fake_last(B, "OPPONENT_DISCONNECTED"), "reconnect_wait_sec") == 60);

    fire(B, mid, 1, 9, 9);
    CHECK(strcmp(error_code(B, "GAME_FIRE"), "INVALID_STATE") == 0); /* trận đang tạm dừng */

    /* Bên đang chờ hết giờ lượt cũng không bị tính khi trận tạm dừng */
    match_tick(now + 45000);
    CHECK(fake_count(B, "TURN_TIMEOUT") == 0);

    fake_client_t *A2 = fake_client_new();
    send_req(A2, handle_auth_resume, "AUTH_RESUME", "{\"session_id\":\"khong-ton-tai\"}");
    CHECK(strcmp(error_code(A2, "AUTH_RESUME"), "INVALID_SESSION") == 0);

    sa->client = &A->client; /* giả sử socket cũ vẫn còn treo */
    send_req(A2, handle_auth_resume, "AUTH_RESUME", "{\"session_id\":\"sid-1\"}");
    CHECK(is_ok(A2, "AUTH_RESUME") && strcmp(data_str(fake_last(A2, "AUTH_RESUME"), "state"), "IN_GAME") == 0);
    CHECK(A->client.should_close == 1 && sa->client == &A2->client && A2->client.user_id == 1);
    CHECK(sa->state == PLAYER_IN_GAME && !m->paused);
    CHECK(fake_last(B, "OPPONENT_RECONNECTED") != NULL);

    cJSON *sync = fake_last(A2, "MATCH_SYNC");
    CHECK(sync != NULL);
    CHECK(cJSON_GetArraySize(get(get(sync, "data"), "my_ships")) == 5);
    CHECK(cJSON_GetArraySize(get(get(sync, "data"), "enemy_sunk_ships")) == 0); /* không lộ tàu đối thủ */
    CHECK(strcmp(data_str(sync, "phase"), "PLAYING") == 0);

    A = A2; /* từ giờ người chơi 1 dùng socket mới */
}

/* Hai người phải thấy cùng thời gian lượt và thời gian trận sau khi có người rớt mạng */
static void test_clock_sync(void)
{
    printf("Dong ho hai may khop nhau khi rot mang va vao lai\n");
    match_t *m = match_create(1, 2, 0, AI_MEDIUM);
    place_valid(A, m->match_id);
    place_valid(B, m->match_id);
    long long t0 = m->begin_ms;

    /* A rớt sau 10 giây: hai đồng hồ dừng ở 20 giây lượt và 10 giây trận */
    match_on_disconnect(m, 1, t0 + 10000);
    cJSON *ev = fake_last(B, "OPPONENT_DISCONNECTED");
    CHECK(data_int(ev, "turn_remaining_ms") == 20000 && data_int(ev, "elapsed_ms") == 10000);

    /* A vào lại sau 40 giây: hai người nhận cùng số, không tính 40 giây đã dừng */
    match_on_resume(m, 1, t0 + 50000);
    cJSON *sync = fake_last(A, "MATCH_SYNC");
    ev = fake_last(B, "OPPONENT_RECONNECTED");
    CHECK(data_int(sync, "turn_remaining_ms") == 20000 && data_int(ev, "turn_remaining_ms") == 20000);
    CHECK(data_int(sync, "elapsed_ms") == 10000 && data_int(ev, "elapsed_ms") == 10000);
    CHECK(data_int(sync, "opponent_wait_ms") == 0);

    /* Cả hai cùng rớt, A vào trước: đồng hồ vẫn dừng, A biết còn chờ B bao lâu */
    match_on_disconnect(m, 1, t0 + 55000);
    match_on_disconnect(m, 2, t0 + 60000);
    match_on_resume(m, 1, t0 + 70000);
    sync = fake_last(A, "MATCH_SYNC");
    CHECK(m->paused && data_int(sync, "opponent_wait_ms") == 50000);
    CHECK(data_int(sync, "turn_remaining_ms") == 15000 && data_int(sync, "elapsed_ms") == 15000);
    match_on_resume(m, 2, t0 + 80000);
    CHECK(!m->paused && data_int(fake_last(A, "OPPONENT_RECONNECTED"), "elapsed_ms") == 15000);

    char buf[64];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d}", m->match_id);
    send_req(A, handle_match_surrender, "MATCH_SURRENDER", buf);

    /* A rớt lúc xếp tàu, B xếp xong sau: trận bắt đầu nhưng đồng hồ chưa chạy */
    m = match_create(1, 2, 0, AI_MEDIUM);
    place_valid(A, m->match_id);
    match_on_disconnect(m, 1, timers_now_ms());
    place_valid(B, m->match_id);
    CHECK(m->phase == MATCH_PLAYING && m->paused && sa->state == PLAYER_DISCONNECTED_IN_GAME);
    match_on_resume(m, 1, m->begin_ms + 20000);
    CHECK(data_int(fake_last(A, "MATCH_SYNC"), "elapsed_ms") == 0);
    CHECK(data_int(fake_last(A, "MATCH_SYNC"), "turn_remaining_ms") == 30000);
    snprintf(buf, sizeof(buf), "{\"match_id\":%d}", m->match_id);
    send_req(A, handle_match_surrender, "MATCH_SURRENDER", buf);
}

static void test_turn_timeout(match_t *m)
{
    printf("Gioi han thoi gian luot (muc 19)\n");
    int mid = m->match_id;
    int first = m->user_ids[m->turn];
    long long t = timers_now_ms();
    fake_clear(A);
    fake_clear(B);

    /* Không ai bắn: hết giờ lần lượt X, Y, X, Y, X -> X quá giờ 3 lần thì thua */
    for (int i = 1; i <= 5; i++) {
        t += 31000;
        match_tick(t);
    }
    CHECK(fake_count(A, "TURN_TIMEOUT") == 4);
    cJSON *end = fake_last(A, "MATCH_END");
    CHECK(end != NULL && strcmp(data_str(end, "reason"), "TURN_TIMEOUT_LIMIT") == 0);
    CHECK(data_int(end, "loser_id") == first);
    CHECK(match_find(mid) == NULL);

    long long next = timers_next_timeout_ms();
    CHECK(next >= 0 && next <= 1000);
}

static void test_reconnect_timeout_and_surrender(void)
{
    printf("Het thoi gian cho ket noi lai, dau hang (muc 15, 19)\n");
    match_t *m = match_create(1, 2, 0, AI_MEDIUM);
    int mid = m->match_id;
    place_valid(A, mid);
    place_valid(B, mid);

    long long now = timers_now_ms();
    match_on_disconnect(m, 2, now);
    sb->client = NULL;
    match_tick(now + 59000);
    CHECK(match_find(mid) != NULL); /* chưa hết 60 giây */
    match_tick(now + 61000);
    CHECK(match_find(mid) == NULL);
    CHECK(strcmp(data_str(fake_last(A, "MATCH_END"), "reason"), "RECONNECT_TIMEOUT") == 0);
    CHECK(data_int(fake_last(A, "MATCH_END"), "winner_id") == 1);
    CHECK(g_fake_destroyed_user == 2);

    /* Đầu hàng ngay lúc đang xếp tàu: người 3 làm đối thủ */
    match_t *m2 = match_create(1, 3, 0, AI_MEDIUM);
    char buf[64];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d}", m2->match_id);
    send_req(A, handle_match_surrender, "MATCH_SURRENDER", buf);
    CHECK(is_ok(A, "MATCH_SURRENDER"));
    cJSON *end = fake_last(C, "MATCH_END");
    CHECK(end != NULL && data_int(end, "winner_id") == 3 && strcmp(data_str(end, "reason"), "SURRENDER") == 0);
    send_req(A, handle_match_surrender, "MATCH_SURRENDER", buf);
    CHECK(strcmp(error_code(A, "MATCH_SURRENDER"), "NOT_IN_MATCH") == 0); /* không kết thúc 2 lần */
}

static void test_ai_match(void)
{
    printf("Dau voi may (phan tran dau cua muc 18)\n");
    int elo_before = match_repo_user_elo(1);
    match_t *m = match_create(1, AI_USER_ID, 1, AI_EASY);
    int mid = m->match_id;
    cJSON *start = fake_last(A, "MATCH_START");
    CHECK(cJSON_IsTrue(get(get(start, "data"), "is_ai")));
    CHECK(strcmp(get(get(get(start, "data"), "opponent"), "username")->valuestring, "Tân binh · AI") == 0);

    place_valid(A, mid);
    CHECK(m->phase == MATCH_PLAYING);

    /* Người bắn lần lượt từng ô; tới lượt máy thì cho thời gian trôi qua */
    long long t = timers_now_ms();
    int next_cell = 0;
    for (int guard = 0; guard < 400 && match_find(mid) != NULL; guard++) {
        if (m->turn == 0) {
            fire(A, mid, m->move_count + 1, next_cell / 10, next_cell % 10);
            next_cell++;
        } else {
            t += AI_THINK_MS + 1;
            match_tick(t);
        }
    }
    cJSON *end = fake_last(A, "MATCH_END");
    CHECK(end != NULL && data_int(end, "match_id") == mid);
    CHECK(match_repo_user_elo(1) == elo_before); /* trận AI không đổi ELO */

    char buf[64];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d}", mid);
    send_req(A, handle_history_get, "HISTORY_GET", buf);
    const cJSON *rep = get(fake_last(A, "HISTORY_GET"), "data");
    CHECK(cJSON_IsTrue(get(rep, "is_ai")) && cJSON_IsNull(get(rep, "player_b_id")));
    CHECK(strcmp(get(rep, "player_b_name")->valuestring, "Tân binh · AI") == 0);
    /* nước đi của máy có shooter_id = null */
    const cJSON *moves = get(rep, "moves");
    int has_ai_move = 0;
    for (int i = 0; i < cJSON_GetArraySize(moves); i++) {
        if (cJSON_IsNull(get(cJSON_GetArrayItem(moves, i), "shooter_id"))) has_ai_move = 1;
    }
    CHECK(has_ai_move);
}

/* Các test trước có thể đã xoá phiên hoặc gỡ socket: tạo lại hai phiên sạch */
static void fresh_sessions(void)
{
    session_t *s1 = session_find_by_user(1);
    session_t *s2 = session_find_by_user(2);
    if (s1 != NULL) session_destroy(s1);
    if (s2 != NULL) session_destroy(s2);
    sa = session_create(1, "tram", match_repo_user_elo(1), &A->client);
    sb = session_create(2, "quan", match_repo_user_elo(2), &B->client);
}

/* Lưu database lỗi: không ai được cộng/trừ ELO, MATCH_END báo saved = false */
static void test_save_failure(void)
{
    printf("Luu database loi thi khong cong ELO\n");
    fresh_sessions();
    match_t *m = match_create(1, 2, 0, AI_MEDIUM);
    char buf[64];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d}", m->match_id);
    place_valid(A, m->match_id);
    place_valid(B, m->match_id);
    int elo_a = sa->elo, elo_b = sb->elo;
    int db_a = match_repo_user_elo(1);

    sqlite3_exec(db_get(), "DROP TABLE Moves;", NULL, NULL, NULL); /* làm match_repo_save lỗi */
    fake_clear(A);
    send_req(B, handle_match_surrender, "MATCH_SURRENDER", buf);
    const cJSON *end = fake_last(A, "MATCH_END");
    CHECK(end != NULL && cJSON_IsFalse(get(get(end, "data"), "saved")));
    const cJSON *changes = get(get(end, "data"), "elo_change");
    CHECK(get(changes, "1")->valueint == 0 && get(changes, "2")->valueint == 0);
    CHECK(sa->elo == elo_a && sb->elo == elo_b);
    CHECK(match_repo_user_elo(1) == db_a); /* transaction đã rollback */
}

/* Trận kết thúc khi một người đang mất kết nối: xoá phiên của họ, không kẹt ở sảnh */
static void test_end_while_disconnected(void)
{
    printf("Tran ket thuc khi doi thu dang mat ket noi\n");
    fresh_sessions();
    match_t *m = match_create(1, 2, 0, AI_MEDIUM);
    char buf[64];
    snprintf(buf, sizeof(buf), "{\"match_id\":%d}", m->match_id);
    place_valid(A, m->match_id);
    place_valid(B, m->match_id);

    sa->client = NULL; /* socket của A đã đóng */
    match_on_disconnect(m, 1, timers_now_ms());
    send_req(B, handle_match_surrender, "MATCH_SURRENDER", buf);
    CHECK(fake_last(B, "MATCH_END") != NULL);
    CHECK(session_find_by_user(1) == NULL);           /* A không còn trong danh sách */
    CHECK(session_find_by_user(2) == sb && sb->state == PLAYER_ONLINE);
}

int main(void)
{
    setup();
    int mid = test_full_match();
    test_history(mid);
    match_t *m = test_rematch(mid);
    if (m != NULL) {
        test_reconnect(m);
        test_turn_timeout(m);
    }
    test_clock_sync();
    test_reconnect_timeout_and_surrender();
    test_ai_match();
    test_save_failure();
    test_end_while_disconnected(); /* xoá phiên của A nên phải chạy cuối */

    printf("\n%d/%d kiem tra PASS\n", g_total - g_failed, g_total);
    db_close();
    return g_failed == 0 ? 0 : 1;
}
