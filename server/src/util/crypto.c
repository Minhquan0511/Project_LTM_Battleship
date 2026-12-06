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

int crypto_random_hex(char *out, int n_bytes)
{
    (void)n_bytes;
    out[0] = '\0';
    return -1; /* TODO(Quân) */
}

int crypto_hash_password(const char *password, const char *salt_hex,
                         char *out_hex, int out_size)
{
    (void)password; (void)salt_hex; (void)out_size;
    out_hex[0] = '\0';
    return -1; /* TODO(Quân) */
}
