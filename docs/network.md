# Phan mang cua Quan

Pham vi: TCP socket va xu ly truyen dong. Khong bao gom tai khoan,
session, lobby, AI, luat game hay khoi phuc tran cua Tram.

Server dung mot luong va select(). Moi client co buffer nhan va buffer gui.
Socket non-blocking nen mot client cham khong lam recv/send dung ca server.
Chi theo doi kha nang ghi khi con du lieu cho gui.

Moi ban tin la 4 byte do dai big-endian, sau do la JSON (toi da 65536 byte).
Nhan thieu thi giu lai buffer; nhan du thi tach ban tin; nhieu ban tin thi
xu ly lan luot. JSON phai la object va khong duoc co du lieu thua phia sau.
send() gui thieu thi giu phan con lai de gui tiep. Buffer gui vuot 1 MB
thi ngat client. Client gui FIN van duoc nhan cac phan hoi dang cho.

Moi vong nhan toi da 100 ket noi moi de tranh chi mai accept(). Backlog 128
la hang doi ket noi cho accept, khong phai gioi han so nguoi online.
select() yeu cau moi socket fd nho hon FD_SETSIZE.

## Kiem thu tren Linux/WSL

Can GCC, make, libsqlite3-dev, libssl-dev va Node.js.

Terminal 1, tu thu muc battleship/server:

```sh
make
make run
```

Terminal 2, tu thu muc battleship/client:

```sh
node scripts/net-smoke-test.cjs
```

Test dung TCP that, khong can npm install hay mock server. Gom 16 kiem tra:
PING/ECHO, Unicode, chia tung byte, dinh ban tin, JSON loi, type la,
chua dang nhap, JSON du rac/NUL/array, payload 60 KB, header rong/qua lon,
FIN va 100 client dong thoi. Day la smoke test, khong phai do tai keo dai.

Kiem tra cu phap Node da dat. Chua bien dich/chay test server C trong
moi truong Windows hien tai vi chua co toolchain Linux san sang.
