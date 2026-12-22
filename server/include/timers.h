/*
 * Hẹn giờ trong vòng select(), không dùng thread.
 *
 * select() chỉ chờ tới hạn gần nhất (timers_next_timeout_ms), sau đó
 * timers_tick() xử lí các hạn đã tới: client im lặng quá lâu, hết giờ lượt,
 * tới giờ máy bắn, hết thời gian chờ kết nối lại.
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
