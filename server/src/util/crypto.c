/*
 * Sinh số ngẫu nhiên và băm mật khẩu bằng OpenSSL.
 */
#include "util.h"
#include <string.h>
#include <stdio.h>
#include <openssl/evp.h>
#include <openssl/rand.h>

/* Sinh n_bytes byte ngẫu nhiên, ghi ra dạng chuỗi hex (dài gấp đôi).
 * Dùng cho salt và session_id. Trả 0 nếu ổn, -1 nếu lỗi.
 * Dùng RAND_bytes vì kết quả của rand() có thể đoán được */
int crypto_random_hex(char *out, int n_bytes)
{
    unsigned char bytes[32];
    if (n_bytes < 1 || n_bytes > 32 || RAND_bytes(bytes, n_bytes) != 1) return -1;
    for (int i = 0; i < n_bytes; i++) sprintf(out + i*2, "%02x", bytes[i]);
    return 0;
}

/* Băm mật khẩu cùng với salt, kết quả là chuỗi hex 64 kí tự.
 * Từ mã băm không tính ngược lại được mật khẩu. Trả 0 nếu ổn, -1 nếu lỗi */
int crypto_hash_password(const char *password, const char *salt_hex,
                         char *out_hex, int out_size)
{
    unsigned char hash[32];
    /* Lặp SHA-256 100000 lần để việc dò thử từng mật khẩu rất chậm.
     * Salt khác nhau nên hai người cùng mật khẩu vẫn có mã băm khác nhau */
    if (out_size < 65 || PKCS5_PBKDF2_HMAC(password, -1,
        (const unsigned char *)salt_hex, (int)strlen(salt_hex),
        100000, EVP_sha256(), sizeof(hash), hash) != 1) return -1;
    for (int i = 0; i < 32; i++) sprintf(out_hex + i*2, "%02x", hash[i]);
    return 0;
}
