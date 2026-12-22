/*
 * Ghi log ra file (log_file trong server.conf), không in ra terminal.
 */
#include <stdio.h>
#include <stdarg.h>
#include <time.h>

#include "log.h"

static FILE *g_log_file = NULL;

static const char *level_name(log_level_t level)
{
    switch (level) {
    case LOG_INFO:    return "INFO";
    case LOG_WARNING: return "WARNING";
    case LOG_ERROR:   return "ERROR";
    }
    return "?";
}

void log_init(const char *path)
{
    g_log_file = fopen(path, "a");
    if (g_log_file == NULL)
        fprintf(stderr, "Khong mo duoc file log %s, log se in ra man hinh\n", path);
    else
        fprintf(stderr, "Log ghi vao file %s\n", path);
}

void log_close(void)
{
    if (g_log_file != NULL) {
        fclose(g_log_file);
        g_log_file = NULL;
    }
}

void log_write(log_level_t level, int conn_id, int user_id,
               const char *msg_type, const char *fmt, ...)
{
    FILE *out = g_log_file != NULL ? g_log_file : stderr;
    char time_str[32];
    time_t now = time(NULL);
    strftime(time_str, sizeof(time_str), "%Y-%m-%d %H:%M:%S", localtime(&now));

    fprintf(out, "%s | %-7s | conn=", time_str, level_name(level));
    if (conn_id >= 0) fprintf(out, "%d", conn_id); else fputc('-', out);
    fputs(" | user=", out);
    if (user_id >= 0) fprintf(out, "%d", user_id); else fputc('-', out);
    fprintf(out, " | type=%s | ", msg_type != NULL ? msg_type : "-");

    va_list args;
    va_start(args, fmt);
    vfprintf(out, fmt, args);
    va_end(args);
    fputc('\n', out);
    fflush(out);
}
