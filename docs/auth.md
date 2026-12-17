# Dang ky, dang nhap va phien don gian

- Username: 3–31 ky tu ASCII (chu, so, dau gach duoi); phan biet hoa/thuong.
- Password: 6–128 byte; confirm_password phai trung khop.
- Dang ky sinh salt ngau nhien va bam PBKDF2-HMAC-SHA256 (100000 vong).
  SQLite luu hash va salt, khong luu password goc. SQL dung tham so bind.
- Dang nhap bam lai password voi salt da luu, so sanh hash, tao session_id.
- Toi da 128 phien RAM, moi tai khoan/socket mot phien. AUTH_LOGOUT huy phien.
- Ngat ket noi o sanh huy phien; nguoi choi dang nhap lai. Restart server
  xoa phien RAM nhung giu tai khoan SQLite.
- AUTH_RESUME/khoi phuc tran, lobby va profile van chua trien khai.
  Client hien co goi lobby sau login nen co the hien NOT_IMPLEMENTED cho lobby.
- Hash chay dong bo trong event loop cho ban don gian; chua do tai dang nhap.

Kiem thu tren Linux/WSL co GCC, make, SQLite/OpenSSL dev:

```sh
cd server
make
make test-auth
```

Test dung database trong RAM, khong thay doi tai khoan that.
Chua chay duoc trong moi truong Windows hien tai do thieu toolchain Linux.
