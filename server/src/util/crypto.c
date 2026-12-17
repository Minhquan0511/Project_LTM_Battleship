/*
 * crypto.c - Sinh số ngẫu nhiên và băm mật khẩu.
 *
 * Người làm: Nguyễn Minh Quân (mục 3, 4)
 *
 * Gợi ý:
 *   - Ngẫu nhiên an toàn: getrandom(buf, n, 0)  (#include <sys/random.h>)
 *     KHÔNG dùng rand() cho salt hay session_id.
 *   - Băm mật khẩu: PKCS5_PBKDF2_HMAC(password, -1, salt, salt_len,
 *                    100000, EVP_sha256(), 32, out)  (#include <openssl/evp.h>)
 */
#include "util.h"
#include <string.h>
#include <stdio.h>
#include <openssl/evp.h>
#include <openssl/rand.h>

int crypto_random_hex(char *out, int n_bytes)
{
    unsigned char bytes[32];
    if (n_bytes < 1 || n_bytes > 32 || RAND_bytes(bytes, n_bytes) != 1) return -1;
    for (int i = 0; i < n_bytes; i++) sprintf(out + i*2, "%02x", bytes[i]);
    return 0;
}

int crypto_hash_password(const char *password, const char *salt_hex,
                         char *out_hex, int out_size)
{
    unsigned char hash[32];
    if (out_size < 65 || PKCS5_PBKDF2_HMAC(password, -1,
        (const unsigned char *)salt_hex, (int)strlen(salt_hex),
        100000, EVP_sha256(), sizeof(hash), hash) != 1) return -1;
    for (int i = 0; i < 32; i++) sprintf(out_hex + i*2, "%02x", hash[i]);
    return 0;
}
