#include <assert.h>
#include <string.h>
#include <stdio.h>
#include "db.h"
#include "util.h"
#include "session.h"

int main(void)
{
    assert(db_init(":memory:", "sql/schema.sql") == 0);
    char salt[33], salt2[33], hash[65], check[65];
    assert(crypto_random_hex(salt, 16) == 0);
    assert(crypto_random_hex(salt2, 16) == 0);
    assert(strcmp(salt, salt2) != 0);
    assert(crypto_hash_password("123456", salt, hash, sizeof(hash)) == 0);
    int id = user_repo_create("quan_test", hash, salt, 1000);
    assert(id > 0);
    assert(user_repo_create("quan_test", hash, salt, 1000) == -1);
    user_record_t user;
    assert(user_repo_find_by_username("missing", &user) == 1);
    assert(user_repo_find_by_username("quan_test", &user) == 0);
    assert(strcmp(user.password_hash, "123456") != 0);
    assert(crypto_hash_password("123456", user.salt, check, sizeof(check)) == 0);
    assert(strcmp(check, user.password_hash) == 0);
    assert(crypto_hash_password("wrong", user.salt, check, sizeof(check)) == 0);
    assert(strcmp(check, user.password_hash) != 0);
    client_t a = { .user_id = NO_USER }, b = { .user_id = NO_USER };
    session_t *s = session_create(id, user.username, user.elo, &a);
    assert(s && a.user_id == id);
    assert(session_find_by_id(s->session_id) == s);
    assert(session_create(id, user.username, user.elo, &b) == NULL);
    session_destroy(s);
    assert(a.user_id == NO_USER && session_find_by_user(id) == NULL);
    assert(session_create(id, user.username, user.elo, &b));
    session_on_disconnect(&b);
    assert(session_find_by_user(id) == NULL);
    db_close();
    puts("PASS: password, SQLite, duplicate account, session, logout, disconnect");
    return 0;
}
