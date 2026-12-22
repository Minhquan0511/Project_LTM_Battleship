# Makefile - bsnet: phần mạng của client, viết bằng C
#
#   make          build bin/bsnet
#   make clean    xoá build/ và bin/
#
# Dùng chung thư viện cJSON với server (server/lib/cJSON.c)

CC      := gcc
CJSON   := ../../server/lib
CFLAGS  := -std=c11 -D_POSIX_C_SOURCE=200809L -Wall -Wextra -O2 -g -Iinclude -I$(CJSON)

SRC     := src/main.c src/conn.c $(CJSON)/cJSON.c
OBJ     := $(patsubst %.c,build/%.o,$(notdir $(SRC)))

.PHONY: all clean

all: bin/bsnet

bin/bsnet: $(OBJ)
	@mkdir -p bin
	$(CC) $(CFLAGS) -o $@ $^

build/%.o: src/%.c include/conn.h
	@mkdir -p build
	$(CC) $(CFLAGS) -c -o $@ $<

build/cJSON.o: $(CJSON)/cJSON.c
	@mkdir -p build
	$(CC) $(CFLAGS) -c -o $@ $<

clean:
	rm -rf build bin
