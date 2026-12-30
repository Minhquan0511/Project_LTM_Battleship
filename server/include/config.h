/*
 * Đọc file cấu hình server.conf (dạng key = value).
 */
#ifndef CONFIG_H
#define CONFIG_H

#define CONFIG_PATH_LEN 256

typedef struct {
    int port;                          /* cổng TCP server lắng nghe            */
    int backlog;                       /* hàng đợi listen()                    */
    char db_file[CONFIG_PATH_LEN];     /* đường dẫn file SQLite                */
    char schema_file[CONFIG_PATH_LEN]; /* file SQL tạo bảng                    */
    char log_file[CONFIG_PATH_LEN];    /* file log                             */
    char packet_log_file[CONFIG_PATH_LEN]; /* file ghi gói tin JSON, rỗng = tắt */
    int elo_initial;                   /* ELO khởi tạo cho tài khoản mới       */
    int elo_k;                         /* hệ số K trong công thức ELO          */
    int turn_time_sec;                 /* thời gian tối đa mỗi lượt            */
    int max_turn_timeouts;             /* số lần quá giờ tối đa trước khi thua */
    int reconnect_wait_sec;            /* thời gian chờ kết nối lại            */
    int ping_timeout_sec;              /* không nhận gì quá lâu => mất kết nối */
} server_config_t;

/* Cấu hình dùng chung cho toàn server (định nghĩa trong config.c) */
extern server_config_t g_config;

/* Gán giá trị mặc định rồi đọc đè từ file. Trả về 0 nếu đọc được file,
 * -1 nếu không mở được file (khi đó vẫn dùng giá trị mặc định). */
int config_load(const char *path, server_config_t *cfg);

#endif
