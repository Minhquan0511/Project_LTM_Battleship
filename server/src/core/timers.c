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
    /* TODO(Trâm): duyệt các trận đang chạy, lấy min(deadline lượt, deadline
     * chờ kết nối lại) - now, kẹp trong khoảng [0, MAX_SELECT_WAIT_MS]. */
    return MAX_SELECT_WAIT_MS;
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
    (void)now_ms;

    /* Client Electron gửi PING mỗi 5 giây. Bật bằng ping_timeout_sec > 0
     * trong server.conf (để 0 khi test bằng test_client gõ tay). */
    if (g_config.ping_timeout_sec > 0) {
        time_t now = time(NULL);
        conn_foreach(check_ping_timeout, &now);
    }

    /* TODO(Trâm - mục 19):
     *  - trận nào quá deadline lượt -> gửi TURN_TIMEOUT, chuyển lượt,
     *    tăng số lần quá giờ; vượt max_turn_timeouts -> xử thua
     *  - người DISCONNECTED_IN_GAME quá reconnect_wait_sec -> MATCH_END
     *    với reason RECONNECT_TIMEOUT */
}
