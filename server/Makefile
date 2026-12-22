# Build và kiểm thử server Battleship
#
#   make              build bin/server và bin/test_client
#   make run          build rồi chạy server với server.conf
#   make test         test bàn cờ và luật bắn (bin/test_board)
#   make test_match   test trận đấu (bin/test_match)
#   make test-auth    test tài khoản, phiên, xếp hạng, ELO, AI (bin/test_auth)
#   make clean        xoá build/ và bin/
#
# Cần: gcc, libsqlite3-dev, libssl-dev
#   sudo apt install build-essential libsqlite3-dev libssl-dev

CC      := gcc
CFLAGS  := -Wall -Wextra -std=c11 -D_DEFAULT_SOURCE -D_POSIX_C_SOURCE=200809L -g -Iinclude -Ilib -Itests
LDLIBS  := -lsqlite3 -lcrypto -lm

BUILD   := build
BIN     := bin

# Mọi file .c trong src/ (kể cả thư mục con) + thư viện cJSON
SERVER_SRC := $(shell find src -name '*.c') lib/cJSON.c
SERVER_OBJ := $(patsubst %.c,$(BUILD)/%.o,$(SERVER_SRC))

# test_board chỉ cần logic game, không cần socket hay database
GAME_SRC   := src/game/board.c src/game/rules.c
GAME_OBJ   := $(patsubst %.c,$(BUILD)/%.o,$(GAME_SRC))

# test_match dùng tests/fakes.c thay cho session, reply, log, elo để không cần mạng,
# nên không link các file thật đó
MATCH_TEST_SRC := tests/test_match.c tests/fakes.c \
                  src/handlers/match.c src/handlers/auth.c src/handlers/lobby.c \
                  src/game/board.c src/game/rules.c src/game/ai.c \
                  src/db/db.c src/db/match_repo.c src/db/user_repo.c src/core/timers.c \
                  src/net/conn.c src/util/config.c src/util/crypto.c lib/cJSON.c
MATCH_TEST_OBJ := $(patsubst %.c,$(BUILD)/%.o,$(MATCH_TEST_SRC))

.PHONY: all run test test_match test-auth clean

all: $(BIN)/server $(BIN)/test_client

$(BIN)/server: $(SERVER_OBJ)
	@mkdir -p $(BIN)
	$(CC) $(CFLAGS) -o $@ $^ $(LDLIBS)

$(BIN)/test_client: $(BUILD)/tests/test_client.o
	@mkdir -p $(BIN)
	$(CC) $(CFLAGS) -o $@ $^

$(BIN)/test_board: $(BUILD)/tests/test_board.o $(GAME_OBJ)
	@mkdir -p $(BIN)
	$(CC) $(CFLAGS) -o $@ $^

# test_auth dùng mọi file server trừ main.c
AUTH_OBJ   := $(patsubst %.c,$(BUILD)/%.o,$(filter-out src/main.c,$(SERVER_SRC)) tests/test_auth.c)
$(BIN)/test_auth: $(AUTH_OBJ)
	@mkdir -p $(BIN)
	$(CC) $(CFLAGS) -o $@ $^ $(LDLIBS)

# Build file .c thành .o; cJSON là thư viện ngoài nên tắt cảnh báo
$(BUILD)/lib/%.o: lib/%.c
	@mkdir -p $(dir $@)
	$(CC) $(CFLAGS) -w -c -o $@ $<

$(BUILD)/%.o: %.c
	@mkdir -p $(dir $@)
	$(CC) $(CFLAGS) -MMD -MP -c -o $@ $<

$(BIN)/test_match: $(MATCH_TEST_OBJ)
	@mkdir -p $(BIN)
	$(CC) $(CFLAGS) -o $@ $^ -lsqlite3 -lcrypto -lm

run: $(BIN)/server
	./$(BIN)/server server.conf

test: $(BIN)/test_board
	./$(BIN)/test_board

test_match: $(BIN)/test_match
	./$(BIN)/test_match
test-auth: $(BIN)/test_auth
	./$(BIN)/test_auth

clean:
	rm -rf $(BUILD) $(BIN)

# Tự build lại khi sửa file .h
-include $(shell find $(BUILD) -name '*.d' 2>/dev/null)
