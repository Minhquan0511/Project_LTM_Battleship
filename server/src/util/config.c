/*
 * Đọc server.conf.
 * Mỗi dòng có dạng "key = value", dòng bắt đầu bằng '#' là chú thích.
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#include "config.h"

server_config_t g_config;

/* Xoá khoảng trắng hai đầu chuỗi (sửa trực tiếp trên chuỗi) */
static char *trim(char *s)
{
    while (isspace((unsigned char)*s)) {
        s++;
    }
    char *end = s + strlen(s);
    while (end > s && isspace((unsigned char)end[-1])) {
        end--;
    }
    *end = '\0';
    return s;
}

static void set_defaults(server_config_t *cfg)
{
    cfg->port = 5500;
    cfg->backlog = 32;
    snprintf(cfg->db_file, sizeof(cfg->db_file), "battleship.db");
    snprintf(cfg->schema_file, sizeof(cfg->schema_file), "sql/schema.sql");
    snprintf(cfg->log_file, sizeof(cfg->log_file), "server.log");
    cfg->packet_log_file[0] = '\0'; /* rỗng = không ghi gói tin */
    cfg->elo_initial = 1000;
    cfg->elo_k = 32;
    cfg->turn_time_sec = 30;
    cfg->max_turn_timeouts = 3;
    cfg->reconnect_wait_sec = 60;
    cfg->ping_timeout_sec = 0; /* 0 = tắt kiểm tra */
}

/* Gán một cặp key/value vào cấu hình. Key lạ thì bỏ qua và cảnh báo. */
static void apply_entry(server_config_t *cfg, const char *key, const char *value)
{
    if (strcmp(key, "port") == 0) cfg->port = atoi(value);
    else if (strcmp(key, "backlog") == 0) cfg->backlog = atoi(value);
    else if (strcmp(key, "db_file") == 0) snprintf(cfg->db_file, sizeof(cfg->db_file), "%s", value);
    else if (strcmp(key, "schema_file") == 0) snprintf(cfg->schema_file, sizeof(cfg->schema_file), "%s", value);
    else if (strcmp(key, "log_file") == 0) snprintf(cfg->log_file, sizeof(cfg->log_file), "%s", value);
    else if (strcmp(key, "packet_log_file") == 0) snprintf(cfg->packet_log_file, sizeof(cfg->packet_log_file), "%s", value);
    else if (strcmp(key, "elo_initial") == 0) cfg->elo_initial = atoi(value);
    else if (strcmp(key, "elo_k") == 0) cfg->elo_k = atoi(value);
    else if (strcmp(key, "turn_time_sec") == 0) cfg->turn_time_sec = atoi(value);
    else if (strcmp(key, "max_turn_timeouts") == 0) cfg->max_turn_timeouts = atoi(value);
    else if (strcmp(key, "reconnect_wait_sec") == 0) cfg->reconnect_wait_sec = atoi(value);
    else if (strcmp(key, "ping_timeout_sec") == 0) cfg->ping_timeout_sec = atoi(value);
    else fprintf(stderr, "config: bo qua khoa khong biet '%s'\n", key);
}

int config_load(const char *path, server_config_t *cfg)
{
    set_defaults(cfg);

    FILE *f = fopen(path, "r");
    if (f == NULL) {
        return -1;
    }

    char line[512];
    while (fgets(line, sizeof(line), f) != NULL) {
        char *s = trim(line);
        if (*s == '\0' || *s == '#') {
            continue;
        }
        char *eq = strchr(s, '=');
        if (eq == NULL) {
            continue;
        }
        *eq = '\0';
        apply_entry(cfg, trim(s), trim(eq + 1));
    }
    fclose(f);
    return 0;
}
