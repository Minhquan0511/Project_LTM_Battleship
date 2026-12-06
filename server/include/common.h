/*
 * common.h - Các hằng số dùng chung cho toàn bộ server.
 *
 * Mọi giới hạn kích thước đặt ở đây để client (electron/net/framing.cjs)
 * và server dùng cùng một con số. Nếu sửa ở đây thì nhớ sửa cả phía client.
 */
#ifndef COMMON_H
#define COMMON_H

/* Mỗi bản tin = 4 byte độ dài (network byte order) + nội dung JSON */
#define FRAME_HEADER_SIZE 4

/* Kích thước tối đa của phần JSON trong một bản tin (64 KB) */
#define MAX_PAYLOAD_SIZE (64 * 1024)

/* Bộ đệm đọc của mỗi client: đủ chứa trọn một bản tin lớn nhất */
#define IN_BUF_SIZE (FRAME_HEADER_SIZE + MAX_PAYLOAD_SIZE)

/* Bộ đệm ghi của mỗi client không được vượt quá 1 MB.
 * Nếu client không đọc dữ liệu (treo, mạng chậm) thì server ngắt kết nối
 * thay vì để bộ nhớ tăng mãi. */
#define OUT_BUF_LIMIT (1024 * 1024)

/* Giá trị user_id khi socket chưa đăng nhập */
#define NO_USER (-1)

/* Giá trị req_id khi bản tin không có req_id (sự kiện server tự đẩy) */
#define NO_REQ_ID (-1)

#endif
