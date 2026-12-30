"""Một người chơi ảo: nói chuyện với server qua TCP đúng như docs/protocol.md.

Bot tự nhớ trạng thái trận và so với những gì server gửi về. Server gửi sai
(sai lượt, sai kết quả bắn, sai số thứ tự nước đi...) thì ghi vào self.bugs.
"""
import asyncio, json, random, struct, time

FLEET = [5, 4, 3, 3, 2]


def random_fleet():
    """Xếp ngẫu nhiên 5 tàu không chồng nhau."""
    used, ships = set(), []
    for n in FLEET:
        while True:
            d = random.choice("HV")
            r = random.randrange(10 - (n - 1) * (d == "V"))
            c = random.randrange(10 - (n - 1) * (d == "H"))
            cells = ship_cells({"length": n, "row": r, "col": c, "dir": d})
            if not used & set(cells):
                break
        used |= set(cells)
        ships.append({"length": n, "row": r, "col": c, "dir": d})
    return ships


def ship_cells(s):
    return [(s["row"] + k * (s["dir"] == "V"), s["col"] + k * (s["dir"] == "H")) for k in range(s["length"])]


def frame(obj):
    """Đóng gói: 4 byte độ dài + JSON."""
    body = json.dumps(obj).encode()
    return struct.pack(">I", len(body)) + body


class Match:
    """Trận nhìn từ phía bot."""
    def __init__(self, d):
        self.id, self.opp, self.is_ai = d["match_id"], d["opponent"], d["is_ai"]
        self.ships, self.begun, self.turn, self.paused = None, False, None, False
        self.move_no, self.moves = 0, []
        self.shots, self.hits, self.end = {}, {}, None  # shots: ô mình đã bắn, hits: ô mình bị bắn


class Bot:
    def __init__(self, name, port, host="127.0.0.1", ping=True):
        self.name, self.host, self.port, self.ping = name, host, port, ping
        self.uid = self.session = None
        self.pending, self.events, self.lobby, self.offers = {}, [], [], []
        self.match = self.last = self.rematch = None
        self.req, self.rx_bytes, self.rx_msgs = 0, 0, 0
        self.lat, self.bugs = [], []      # lat: (loại, số giây chờ, lúc nào)
        self.closed = True
        self.tick = asyncio.Event()
        self.tasks = []

    # ---- kết nối ----
    async def connect(self):
        self.r, self.w = await asyncio.open_connection(self.host, self.port)
        self.closed = False
        self.tasks = [asyncio.create_task(self._read(self.r))]
        if self.ping:
            self.tasks.append(asyncio.create_task(self._ping()))
        return self

    async def _ping(self):
        while not self.closed:
            await asyncio.sleep(5)
            try:
                await self.ask("PING")
            except (ConnectionError, asyncio.TimeoutError):
                pass

    async def _read(self, r):
        try:
            while True:
                n = struct.unpack(">I", await r.readexactly(4))[0]
                raw = await r.readexactly(n)
                self.rx_bytes += n + 4
                self.rx_msgs += 1
                self._on(json.loads(raw))
        except (asyncio.IncompleteReadError, ConnectionError, OSError):
            pass
        if r is self.r:
            self.closed = True
            for f in self.pending.values():
                if not f.done():
                    f.set_exception(ConnectionResetError("server đóng kết nối"))
            self.pending.clear()
            self._wake()

    def drop(self):
        """Rút dây mạng: đóng ngay, không chào."""
        self.closed = True
        for t in self.tasks:
            t.cancel()
        self.w.transport.abort()

    # ---- gửi / nhận ----
    async def ask(self, type_, timeout=30, **data):
        """Gửi yêu cầu và chờ phản hồi cùng req_id."""
        if self.closed:
            raise ConnectionResetError("chưa kết nối")
        self.req += 1
        f = self.pending[self.req] = asyncio.get_running_loop().create_future()
        t = time.perf_counter()
        self.w.write(frame({"type": type_, "req_id": self.req, "data": data}))
        m = await asyncio.wait_for(f, timeout)
        self.lat.append((type_, time.perf_counter() - t, time.time()))
        want = "PONG" if type_ == "PING" else type_
        if m["type"] != want:
            self.bug(f"hỏi {type_} mà nhận {m['type']}")
        return m

    async def code(self, type_, **data):
        """Như ask() nhưng chỉ trả "OK" hoặc mã lỗi."""
        m = await self.ask(type_, **data)
        return "OK" if m["ok"] else m["error"]["code"]

    def bug(self, text):
        self.bugs.append(f"{self.name}: {text}")

    def _wake(self):
        self.tick.set()

    async def until(self, cond, timeout):
        """Chờ tới khi cond() đúng, hết giờ trả False."""
        end = time.monotonic() + timeout
        while not cond():
            left = end - time.monotonic()
            if left <= 0:
                return False
            self.tick.clear()
            try:
                await asyncio.wait_for(self.tick.wait(), left)
            except asyncio.TimeoutError:
                pass
        return True

    def _on(self, m):
        if "req_id" in m:
            f = self.pending.pop(m["req_id"], None)
            if f and not f.done():
                f.set_result(m)
        elif "ok" in m:
            self.events.append({"type": "ERROR", "data": m.get("error")})
        elif m["type"] == "LOBBY_UPDATE":
            self.lobby = m["data"]["players"]
            self.events = [e for e in self.events if e["type"] != "LOBBY_UPDATE"] + [m]
        else:
            self.events.append(m)
            del self.events[:-300]
            self._model(m["type"], m["data"])
        self._wake()

    # ---- kiểm tra server có nói đúng không ----
    def _model(self, t, d):
        m = self.match
        if t == "MATCH_START":
            if m:
                self.bug(f"nhận MATCH_START {d['match_id']} khi còn ở trận {m.id}")
            self.match, self.offers, self.rematch = Match(d), [], None
            return
        if t == "CHALLENGE_RECEIVED":
            self.offers.append(d)
        elif t == "CHALLENGE_CANCELLED":
            self.offers = [o for o in self.offers if o["challenge_id"] != d["challenge_id"]]
        elif t == "REMATCH_RECEIVED":
            self.rematch = d["match_id"]
        elif t == "REMATCH_CANCELLED":
            self.rematch = None
        if "match_id" not in d or t.startswith("REMATCH"):
            return
        if not m or m.id != d["match_id"]:
            if t != "MATCH_SYNC":
                self.bug(f"nhận {t} của trận {d['match_id']} không phải trận của mình")
            return
        if t == "MATCH_BEGIN":
            m.begun, m.turn = True, d["first_turn_user_id"]
        elif t == "TURN_TIMEOUT":
            if d["timed_out_user_id"] != m.turn:
                self.bug("TURN_TIMEOUT cho người không có lượt")
            m.turn = d["next_turn_user_id"]
        elif t == "OPPONENT_DISCONNECTED":
            m.paused = True
        elif t == "OPPONENT_RECONNECTED":
            m.paused = False
        elif t == "FIRE_RESULT":
            self._fire(m, d)
        elif t == "MATCH_SYNC":
            self._sync(m, d)
        elif t == "MATCH_END":
            m.end = d
            chg = d["elo_change"].get(str(self.uid))
            if m.is_ai and chg:
                self.bug("đấu với máy mà đổi ELO")
            if not d["saved"]:
                self.bug("trận không lưu được (saved=false)")
            self.last, self.match = m, None

    def _fire(self, m, d):
        cell, who = (d["row"], d["col"]), d["shooter_id"]
        if d["move_no"] != m.move_no + 1:
            self.bug(f"move_no nhảy từ {m.move_no} sang {d['move_no']}")
        if who != m.turn:
            self.bug(f"người {who} bắn trong lượt của {m.turn}")
        m.move_no, m.turn = d["move_no"], d["next_turn_user_id"]
        m.moves.append((d["move_no"], who, *cell, d["result"]))
        board = m.shots if who == self.uid else m.hits
        if cell in board:
            self.bug(f"ô {cell} bị bắn hai lần")
        board[cell] = d["result"]
        if who != self.uid and m.ships:       # mình bị bắn: tự tính kết quả đúng
            ship = next((s for s in m.ships if cell in ship_cells(s)), None)
            want = "MISS" if not ship else "SUNK" if all(c in m.hits for c in ship_cells(ship)) else "HIT"
            if want != d["result"]:
                self.bug(f"bắn {cell} phải là {want}, server báo {d['result']}")
        if d["result"] == "SUNK":
            for c in ship_cells(d["sunk_ship"]):
                if c not in board:
                    self.bug("tàu báo chìm nhưng còn ô chưa bị bắn")
                board[c] = "SUNK"

    def _sync(self, m, d):
        if d["move_no"] < m.move_no:
            self.bug("MATCH_SYNC mất nước đi")
        cells = lambda k: {(s["row"], s["col"]): s["result"] for s in d[k]}
        m.shots, m.hits, m.move_no = cells("shots_on_enemy"), cells("shots_on_me"), d["move_no"]
        m.turn, m.begun, m.paused = d["next_turn_user_id"], d["phase"] == "PLAYING", not d["opponent_online"]
        if len(m.shots) + len(m.hits) != m.move_no:
            self.bug("MATCH_SYNC: số ô đã bắn khác move_no")
        if m.ships and d["placed"] and d["my_ships"] != m.ships:
            self.bug("MATCH_SYNC: tàu của mình bị đổi")
        for s in d["enemy_sunk_ships"]:
            if any(m.shots.get(c) != "SUNK" for c in ship_cells(s)):
                self.bug("MATCH_SYNC lộ tàu đối thủ chưa chìm")

    # ---- thao tác thường dùng ----
    async def register(self):
        return await self.code("AUTH_REGISTER", username=self.name, password="matkhau1", confirm_password="matkhau1")

    async def login(self):
        m = await self.ask("AUTH_LOGIN", username=self.name, password="matkhau1")
        if not m["ok"]:
            return m["error"]["code"]
        self.uid, self.session = m["data"]["user_id"], m["data"]["session_id"]
        return "OK"

    async def enter(self):
        """Kết nối + đăng ký (nếu cần) + đăng nhập."""
        await self.connect()
        r = await self.register()
        assert r in ("OK", "USERNAME_EXISTS"), r
        r = await self.login()
        assert r == "OK", r
        return self

    async def resume(self):
        await self.connect()
        return await self.code("AUTH_RESUME", session_id=self.session)

    async def place(self):
        self.match.ships = random_fleet()
        return await self.code("MATCH_PLACE_SHIPS", match_id=self.match.id, ships=self.match.ships)

    def aim(self):
        """Chọn ô bắn: kề ô đã trúng nếu có, không thì ngẫu nhiên."""
        s = self.match.shots
        near = [(r + a, c + b) for (r, c), v in s.items() if v == "HIT" for a, b in ((0, 1), (1, 0), (0, -1), (-1, 0))]
        near = [p for p in near if p not in s and 0 <= p[0] < 10 and 0 <= p[1] < 10]
        free = [(r, c) for r in range(10) for c in range(10) if (r, c) not in s]
        return random.choice(near or [p for p in free if sum(p) % 2 == 0] or free)

    def my_turn(self):
        m = self.match
        return bool(m and m.begun and not m.paused and m.turn == self.uid)
