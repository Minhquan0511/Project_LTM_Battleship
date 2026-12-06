/*
 * board.h - Bàn cờ 10x10 và đội tàu (LOGIC THUẦN, không dính tới socket).
 *
 * Người làm: Đào Bảo Trâm (mục 9 - kiểm tra bố trí tàu)
 *
 * Toạ độ: row (hàng) và col (cột) đều từ 0 đến BOARD_SIZE - 1.
 * Một board_t là bàn cờ CỦA MỘT người chơi: chứa tàu của họ và
 * các phát bắn mà đối thủ đã bắn vào.
 */
#ifndef BOARD_H
#define BOARD_H

#define BOARD_SIZE 10
#define FLEET_SIZE 5
#define NO_SHIP (-1)

/* Độ dài các tàu trong đội hình chuẩn: 5, 4, 3, 3, 2 (định nghĩa trong board.c) */
extern const int FLEET_LENGTHS[FLEET_SIZE];

/* Trạng thái một ô trên bàn cờ, nhìn từ phía người bắn */
typedef enum {
    SHOT_NONE = 0,  /* chưa bắn            */
    SHOT_MISS,      /* bắn trượt           */
    SHOT_HIT,       /* trúng, tàu chưa chìm */
    SHOT_SUNK       /* ô thuộc tàu đã chìm */
} shot_state_t;

typedef enum {
    DIR_HORIZONTAL = 0, /* tàu nằm ngang: các ô (row, col..col+len-1) */
    DIR_VERTICAL = 1    /* tàu nằm dọc : các ô (row..row+len-1, col)  */
} ship_dir_t;

typedef struct {
    int length;     /* độ dài tàu                    */
    int row, col;   /* ô đầu tiên (trên cùng / trái) */
    ship_dir_t dir; /* hướng đặt                     */
    int hits;       /* số ô đã bị bắn trúng          */
} ship_t;

typedef struct {
    ship_t ships[FLEET_SIZE];
    int ship_at[BOARD_SIZE][BOARD_SIZE];        /* chỉ số tàu ở ô đó, NO_SHIP nếu trống */
    shot_state_t shots[BOARD_SIZE][BOARD_SIZE]; /* các phát bắn đối thủ đã bắn vào     */
    int ships_left;                             /* số tàu chưa chìm                    */
} board_t;

typedef enum {
    PLACE_OK = 0,
    PLACE_OUT_OF_BOARD,  /* tàu vượt ra ngoài bàn cờ                 */
    PLACE_OVERLAP,       /* hai tàu chồng lên nhau                   */
    PLACE_WRONG_FLEET    /* sai số lượng / độ dài tàu so với đội hình */
} place_result_t;

/* Đặt bàn cờ về trạng thái trống (không tàu, không phát bắn) */
void board_init(board_t *b);

/* Kiểm tra và đặt cả đội tàu lên bàn.
 * ships: mảng FLEET_SIZE tàu client gửi lên (chỉ cần length,row,col,dir).
 * Nếu không hợp lệ thì bàn cờ giữ nguyên trạng thái trống. */
place_result_t board_place_fleet(board_t *b, const ship_t ships[FLEET_SIZE]);

/* Trả về 1 nếu (row, col) nằm trong bàn cờ */
int board_in_range(int row, int col);

/* Chuỗi mô tả lỗi để gửi về client, ví dụ "SHIP_OUT_OF_BOARD" */
const char *board_place_result_code(place_result_t r);

#endif
