# Makefile - server Battleship
#
#   make              build bin/server và bin/test_client
#   make run          build rồi chạy server với server.conf
#   make test         build và chạy unit test game/ (bin/test_board)
#   make clean        xoá build/ và bin/
#
# Cần: gcc, libsqlite3-dev, libssl-dev
#   sudo apt install build-essential libsqlite3-dev libssl-dev

CC      := gcc
CFLAGS  := -Wall -Wextra -std=c11 -D_DEFAULT_SOURCE -D_POSIX_C_SOURCE=200809L -g -Iinclude -Ilib
LDLIBS  := -lsqlite3 -lcrypto -lm

BUILD   := build
BIN     := bin

# Mọi file .c trong src/ (kể cả thư mục con) + thư viện cJSON
SERVER_SRC := $(shell find src -name '*.c') lib/cJSON.c
SERVER_OBJ := $(patsubst %.c,$(BUILD)/%.o,$(SERVER_SRC))

# Unit test chỉ cần phần logic game (không cần socket, không cần DB)
GAME_SRC   := src/game/board.c src/game/rules.c
GAME_OBJ   := $(patsubst %.c,$(BUILD)/%.o,$(GAME_SRC))

.PHONY: all run test clean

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

# Quy tắc chung: build/xxx/yyy.o từ xxx/yyy.c
# cJSON là thư viện ngoài nên tắt bớt cảnh báo
$(BUILD)/lib/%.o: lib/%.c
	@mkdir -p $(dir $@)
	$(CC) $(CFLAGS) -w -c -o $@ $<

$(BUILD)/%.o: %.c
	@mkdir -p $(dir $@)
	$(CC) $(CFLAGS) -MMD -MP -c -o $@ $<

run: $(BIN)/server
	./$(BIN)/server server.conf

test: $(BIN)/test_board
	./$(BIN)/test_board

clean:
	rm -rf $(BUILD) $(BIN)

# Tự build lại khi sửa file .h
-include $(shell find $(BUILD) -name '*.d' 2>/dev/null)
