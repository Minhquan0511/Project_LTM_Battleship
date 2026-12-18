/*
 * timers.c - Hẹn giờ trong vòng select().
 *
 * Người làm: Đào Bảo Trâm (mục 19)
 *
 * Ý tưởng: không dùng thread hay alarm(). Mỗi trận / phiên lưu "thời điểm
 * hết hạn" (deadline, mili giây). timers_next_timeout_ms() tìm deadline
 * gần nhất để select() không ngủ quá lâu; timers_tick() xử lí các deadline
 * đã qua.
 */
#include <time.h>

#include "timers.h"
#include "config.h"
#include "conn.h"
#include "log.h"
#include "match.h"

/* select() thức dậy ít nhất mỗi giây một lần */
#define MAX_SELECT_WAIT_MS 1000

long long timers_now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (long long)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

int timers_next_timeout_ms(void)
{
    /* Hạn gần nhất của mọi trận: hết lượt, máy bắn, hết thời gian chờ kết nối lại */
    long long next = match_next_deadline_ms();
    if (next < 0) {
        return MAX_SELECT_WAIT_MS; /* không có hạn nào: ngủ tối đa 1 giây */
    }

    long long wait = next - timers_now_ms();
    if (wait < 0) wait = 0;                            /* đã quá hạn: xử lí ngay */
    if (wait > MAX_SELECT_WAIT_MS) wait = MAX_SELECT_WAIT_MS;
    return (int)wait;
}

/* Đánh dấu đóng các client im lặng quá ping_timeout_sec */
static void check_ping_timeout(client_t *c, void *arg)
{
    time_t now = *(time_t *)arg;
    if (!c->should_close && now - c->last_recv_time > g_config.ping_timeout_sec) {
        log_write(LOG_WARNING, c->conn_id, c->user_id, NULL, "qua thoi gian PING, dong ket noi");
        c->should_close = 1;
    }
}

void timers_tick(long long now_ms)
{
    /* 1. Client im lặng quá lâu -> coi như mất kết nối.
     *    App Electron gửi PING mỗi 5 giây. Bật bằng ping_timeout_sec > 0
     *    trong server.conf (để 0 khi test bằng test_client gõ tay). */
    if (g_config.ping_timeout_sec > 0) {
        time_t now = time(NULL);
        conn_foreach(check_ping_timeout, &now);
    }

    /* 2. Các hạn của trận đấu: hết giờ lượt, máy bắn, hết thời gian chờ kết nối lại */
    match_tick(now_ms);
}
