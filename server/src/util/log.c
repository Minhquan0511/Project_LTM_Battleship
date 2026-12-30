/*
 * Ghi log ra file (log_file trong server.conf), không in ra terminal.
 * Ngoài ra ghi nguyên JSON từng gói tin ra file riêng (packet_log_file).
 */
#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>
#include <string.h>
#include <time.h>

#include "log.h"

/* File log đang mở, NULL thì ghi ra stderr */
static FILE *g_log_file = NULL;

/* File ghi nguyên JSON các gói tin, NULL thì không ghi */
static FILE *g_packet_file = NULL;

/* Tên mức log để in ra */
static const char *level_name(log_level_t level)
{
    switch (level) {
    case LOG_INFO:    return "INFO";
    case LOG_WARNING: return "WARNING";
    case LOG_ERROR:   return "ERROR";
    }
    return "?";
}

/* Mở file log để ghi nối tiếp, gọi một lần khi server khởi động */
void log_init(const char *path)
{
    g_log_file = fopen(path, "a");
    if (g_log_file == NULL)
        fprintf(stderr, "Khong mo duoc file log %s, log se in ra man hinh\n", path);
    else
        fprintf(stderr, "Log ghi vao file %s\n", path);
}

/* Mở file ghi gói tin JSON, gọi sau log_init. path rỗng thì tắt chức năng này */
void log_packet_init(const char *path)
{
    if (path[0] == '\0') return;
    g_packet_file = fopen(path, "a");
    if (g_packet_file == NULL)
        fprintf(stderr, "Khong mo duoc file ghi goi tin %s\n", path);
    else
        fprintf(stderr, "Goi tin JSON ghi vao file %s\n", path);
}

/* Đóng các file log khi tắt server */
void log_close(void)
{
    if (g_log_file != NULL) {
        fclose(g_log_file);
        g_log_file = NULL;
    }
    if (g_packet_file != NULL) {
        fclose(g_packet_file);
        g_packet_file = NULL;
    }
}

/* In giờ hiện tại, có cả mili giây, vào đầu dòng log */
static void print_time(FILE *out)
{
    char time_str[32];
    struct timespec now;
    clock_gettime(CLOCK_REALTIME, &now);
    strftime(time_str, sizeof(time_str), "%Y-%m-%d %H:%M:%S", localtime(&now.tv_sec));
    fprintf(out, "%s.%03ld", time_str, now.tv_nsec / 1000000);
}

/* Nối thêm vào buf, đầy thì bỏ phần thừa */
static void append(char *buf, size_t size, const char *fmt, ...)
{
    size_t len = strlen(buf);
    va_list args;
    va_start(args, fmt);
    vsnprintf(buf + len, size - len, fmt, args);
    va_end(args);
}

/* 1 nếu là trường không được ghi ra log: mật khẩu và session_id */
static int is_secret(const char *key)
{
    return strstr(key, "password") != NULL || strcmp(key, "session_id") == 0;
}

/* Ghi các trường của obj dạng "tên=giá trị", trường bí mật thì ghi ***.
 * Mảng chỉ ghi số phần tử, object con thì gọi lại chính hàm này */
static void append_fields(const cJSON *obj, char *buf, size_t size)
{
    const cJSON *v;
    cJSON_ArrayForEach(v, obj) {
        append(buf, size, "%s%s=", v == obj->child ? "" : " ", v->string);
        if (is_secret(v->string)) append(buf, size, "***");
        else if (cJSON_IsString(v)) append(buf, size, "%s", v->valuestring);
        else if (cJSON_IsNumber(v)) append(buf, size, "%.0f", v->valuedouble);
        else if (cJSON_IsBool(v)) append(buf, size, "%s", cJSON_IsTrue(v) ? "true" : "false");
        else if (cJSON_IsArray(v)) append(buf, size, "[%d muc]", cJSON_GetArraySize(v));
        else if (cJSON_IsObject(v)) {
            append(buf, size, "{");
            append_fields(v, buf, size);
            append(buf, size, "}");
        } else append(buf, size, "null");
    }
}

/* Tóm tắt phần data của bản tin vào buf để ghi log, trả về chuỗi để in */
const char *log_json(const cJSON *data, char *buf, size_t size)
{
    buf[0] = '\0';
    if (cJSON_IsObject(data)) append_fields(data, buf, size);
    return buf[0] != '\0' ? buf : "(khong co du lieu)";
}

/* Đổi mật khẩu và session_id trong obj thành ***, kể cả ở object con */
static void hide_secrets(cJSON *obj)
{
    cJSON *v;
    cJSON_ArrayForEach(v, obj) {
        if (v->string != NULL && is_secret(v->string) && cJSON_IsString(v))
            cJSON_SetValuestring(v, "***");
        hide_secrets(v);
    }
}

/* Ghi một gói tin ra file riêng: thời gian | chiều | kết nối | user | số byte | JSON.
 * Làm trên bản sao vì msg gốc còn được dùng tiếp */
void log_packet(const char *direction, int conn_id, int user_id, const cJSON *msg, size_t len)
{
    if (g_packet_file == NULL) return;
    cJSON *copy = cJSON_Duplicate(msg, 1);
    hide_secrets(copy);
    char *text = cJSON_PrintUnformatted(copy);
    cJSON_Delete(copy);
    if (text == NULL) return;

    print_time(g_packet_file);
    fprintf(g_packet_file, " | %-4s | conn=%d | user=", direction, conn_id);
    if (user_id >= 0) fprintf(g_packet_file, "%d", user_id); else fputc('-', g_packet_file);
    fprintf(g_packet_file, " | %zuB | %s\n", len, text);
    fflush(g_packet_file);
    free(text);
}

/* Ghi một dòng log: thời gian | mức | kết nối | user | loại bản tin | nội dung.
 * conn_id, user_id < 0 thì in "-". Các tham số sau dùng giống printf */
void log_write(log_level_t level, int conn_id, int user_id,
               const char *msg_type, const char *fmt, ...)
{
    FILE *out = g_log_file != NULL ? g_log_file : stderr;
    print_time(out);
    fprintf(out, " | %-7s | conn=", level_name(level));
    if (conn_id >= 0) fprintf(out, "%d", conn_id); else fputc('-', out);
    fputs(" | user=", out);
    if (user_id >= 0) fprintf(out, "%d", user_id); else fputc('-', out);

    /* Ghép type và nội dung vào text, dài quá thì bị cắt bớt */
    char text[640];
    snprintf(text, sizeof(text), " | type=%.40s | ", msg_type != NULL ? msg_type : "-");
    size_t len = strlen(text);
    va_list args;
    va_start(args, fmt);
    vsnprintf(text + len, sizeof(text) - len, fmt, args);
    va_end(args);

    /* Client có thể gửi kí tự xuống dòng: đổi thành dấu cách để không tạo dòng log giả */
    for (char *p = text; *p != '\0'; p++) {
        if ((unsigned char)*p < ' ' || *p == 127) *p = ' ';
    }
    fprintf(out, "%s\n", text);
    /* Ghi xuống file ngay để xem được log khi server đang chạy */
    fflush(out);
}
