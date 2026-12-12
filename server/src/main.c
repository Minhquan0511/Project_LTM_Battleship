/*
 * main.c - Điểm khởi động server Battleship.
 *
 * Người làm: Nguyễn Minh Quân (mục 1 - truyền dòng, mục 2 - vào/ra socket)
 *
 * Mô hình: một luồng duy nhất, I/O multiplexing bằng select().
 *
 *   while (đang chạy) {
 *       đưa listen_fd + mọi client vào readfds
 *       đưa client còn dữ liệu chờ gửi vào writefds
 *       select(..., timeout = timers_next_timeout_ms())
 *       - listen_fd đọc được  -> conn_accept() client mới
 *       - client đọc được     -> conn_read() -> framing_extract() -> dispatcher_handle()
 *       - client ghi được     -> conn_flush()
 *       - client đóng / lỗi   -> session_on_disconnect() rồi conn_close()
 *       timers_tick(timers_now_ms())   (mục 19 - Trâm)
 *   }
 *
 * Cách chạy:  ./bin/server [đường dẫn server.conf]
 */
#include "config.h"
#include "log.h"
#include "conn.h"
#include "framing.h"
#include "dispatcher.h"
#include "session.h"
#include "timers.h"
#include "db.h"

int main(int argc, char **argv)
{
    (void)argc;
    (void)argv;

    /* TODO(Quân):
     *  1. config_load(argv[1] hoặc "server.conf", &g_config)
     *  2. signal(SIGPIPE, SIG_IGN); bắt SIGINT/SIGTERM để dừng vòng lặp
     *  3. log_init(g_config.log_file)
     *  4. db_init(g_config.db_file, g_config.schema_file)
     *  5. tạo socket lắng nghe (SO_REUSEADDR, bind, listen, O_NONBLOCK)
     *  6. conn_table_init()
     *  7. vòng select() như mô tả ở đầu file
     *  8. dọn dẹp: conn_close_all(), close(listen_fd), db_close(), log_close()
     */
    return 0;
}
