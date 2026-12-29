/*
 * Hẹn giờ trong vòng select().
 *
 * Mỗi trận lưu thời điểm hết hạn (mili giây). timers_next_timeout_ms() tìm
 * hạn gần nhất để select() không ngủ quá lâu, timers_tick() xử lí các hạn đã qua.
 */
#include <time.h>

#include "timers.h"
#include "config.h"
#include "conn.h"
#include "log.h"
#include "match.h"

/* select() thức dậy ít nhất mỗi giây một lần */
#define MAX_SELECT_WAIT_MS 1000

/* Thời gian hiện tại (mili giây). CLOCK_MONOTONIC chỉ đi tới, không bị
 * ảnh hưởng khi chỉnh giờ máy, nên dùng để tính các hạn chót */
long long timers_now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (long long)ts.tv_sec * 1000 + ts.tv_nsec / 1000000;
}

/* select() được ngủ tối đa bao lâu (mili giây). main.c gọi trước mỗi lần select() */
int timers_next_timeout_ms(void)
{
    /* Hạn gần nhất của mọi trận: hết lượt, máy bắn, hết thời gian chờ kết nối lại */
    long long next = match_next_deadline_ms();
    if (next < 0) {
        return MAX_SELECT_WAIT_MS; /* không có hạn nào: ngủ tối đa 1 giây */
    }

    long long wait = next - timers_now_ms();
    if (wait < 0) wait = 0;                            /* đã quá hạn: xử lí ngay */
    /* Hạn còn xa thì vẫn thức dậy mỗi giây để kiểm tra client im lặng */
    if (wait > MAX_SELECT_WAIT_MS) wait = MAX_SELECT_WAIT_MS;
    return (int)wait;
}

/* Đánh dấu đóng các client im lặng quá ping_timeout_sec */
static void check_ping_timeout(client_t *c, void *arg)
{
    time_t now = *(time_t *)arg;
    if (!c->should_close && now - c->last_recv_time > g_config.ping_timeout_sec) {
        log_write(LOG_WARNING, c->conn_id, c->user_id, NULL, "im lang %ld giay (gioi han %d), dong ket noi",
                  (long)(now - c->last_recv_time), g_config.ping_timeout_sec);
        c->should_close = 1;
        c->close_reason = "client im lang qua lau";
    }
}

/* Xử lí mọi hạn đã tới. main.c gọi sau mỗi lần select() thức dậy */
void timers_tick(long long now_ms)
{
    /* Client im lặng quá lâu thì coi như mất kết nối (ping_timeout_sec = 0 là tắt) */
    if (g_config.ping_timeout_sec > 0) {
        time_t now = time(NULL);
        conn_foreach(check_ping_timeout, &now);
    }

    /* Các hạn của trận đấu: hết giờ lượt, máy bắn, hết thời gian chờ kết nối lại */
    match_tick(now_ms);
}
