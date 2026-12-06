/*
 * timers.h - Các bộ hẹn giờ chạy trong vòng select() (không dùng thread).
 *
 * Mỗi vòng lặp:
 *   1. timeout của select() = thời gian tới hạn gần nhất (timers_next_timeout_ms)
 *   2. sau select() gọi timers_tick() để xử lí các hạn đã tới
 *
 * Các hạn cần quản lí:
 *   - PING timeout: client im lặng quá ping_timeout_sec -> coi như mất kết nối
 *   - hết giờ lượt: TURN_TIMEOUT, chuyển lượt (mục 19)
 *   - chờ kết nối lại: quá reconnect_wait_sec -> xử thua RECONNECT_TIMEOUT
 */
#ifndef TIMERS_H
#define TIMERS_H

/* Số mili giây tối đa select() được phép chờ */
int timers_next_timeout_ms(void);

/* Xử lí các hạn đã tới. now_ms = thời gian hiện tại tính bằng mili giây */
void timers_tick(long long now_ms);

/* Thời gian hiện tại (mili giây, đồng hồ đơn điệu) */
long long timers_now_ms(void);

#endif
