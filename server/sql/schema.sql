-- schema.sql - Tạo bảng cho Battleship. Chạy mỗi lần server khởi động,
-- nên dùng "IF NOT EXISTS" để không xoá dữ liệu cũ.

CREATE TABLE IF NOT EXISTS Users (
    user_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE,
    display_name  TEXT,
    password_hash TEXT    NOT NULL,
    salt          TEXT    NOT NULL,
    elo           INTEGER NOT NULL DEFAULT 1000,
    wins          INTEGER NOT NULL DEFAULT 0,
    losses        INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL DEFAULT (strftime('%s', 'now'))
);

-- player_b_id = NULL khi đấu với máy (is_ai = 1)
CREATE TABLE IF NOT EXISTS Matches (
    match_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    player_a_id    INTEGER NOT NULL REFERENCES Users(user_id),
    player_b_id    INTEGER REFERENCES Users(user_id),
    is_ai          INTEGER NOT NULL DEFAULT 0,
    ai_level       TEXT,
    winner_id      INTEGER REFERENCES Users(user_id),
    end_reason     TEXT    NOT NULL,          -- ALL_SHIPS_SUNK, SURRENDER, ...
    ships_a        TEXT    NOT NULL,          -- JSON vị trí tàu người A (cho replay)
    ships_b        TEXT    NOT NULL,          -- JSON vị trí tàu người B / máy
    elo_change_a   INTEGER NOT NULL DEFAULT 0,
    elo_change_b   INTEGER NOT NULL DEFAULT 0,
    started_at     INTEGER NOT NULL,
    ended_at       INTEGER NOT NULL
);

-- shooter_id = NULL nghĩa là máy bắn
CREATE TABLE IF NOT EXISTS Moves (
    match_id   INTEGER NOT NULL REFERENCES Matches(match_id) ON DELETE CASCADE,
    move_no    INTEGER NOT NULL,
    shooter_id INTEGER REFERENCES Users(user_id),
    row        INTEGER NOT NULL,
    col        INTEGER NOT NULL,
    result     TEXT    NOT NULL,              -- MISS, HIT, SUNK
    PRIMARY KEY (match_id, move_no)
);

CREATE INDEX IF NOT EXISTS idx_matches_player_a ON Matches(player_a_id);
CREATE INDEX IF NOT EXISTS idx_matches_player_b ON Matches(player_b_id);
CREATE INDEX IF NOT EXISTS idx_users_elo ON Users(elo DESC);
