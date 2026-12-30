"""Thử chịu tải: nhiều bot chơi như người thật cùng lúc, đo độ trễ, CPU, RAM.

Chạy:  python3 chiu_tai.py <thư mục server> <số bot> <giây> <nghi_min> <nghi_max> [cổng]
Ví dụ: python3 chiu_tai.py ../server 100 60 0.5 1.5
Bot chia ra 3 tiến trình; một tiến trình riêng chỉ đo PING để số đo không bị bot làm chậm.
"""
import asyncio, json, multiprocessing as mp, random, sqlite3, sys, time
from collections import Counter
from bot import Bot
from may_chu import Server

# Lỗi có thể gặp do hai người bấm cùng lúc, không phải lỗi server
RACE = {"CHALLENGE_SEND": {"PLAYER_NOT_AVAILABLE", "INVALID_STATE", "DUPLICATE_CHALLENGE"},
        "CHALLENGE_ACCEPT": {"CHALLENGE_NOT_FOUND", "PLAYER_NOT_AVAILABLE"}, "CHALLENGE_DECLINE": {"CHALLENGE_NOT_FOUND"},
        "CHALLENGE_CANCEL": {"CHALLENGE_NOT_FOUND"}, "MATCH_FIND": {"INVALID_STATE"}, "AI_MATCH_CREATE": {"INVALID_STATE"},
        "GAME_FIRE": {"NOT_YOUR_TURN", "NOT_IN_MATCH", "INVALID_STATE", "WRONG_MOVE_NO"},
        "MATCH_PLACE_SHIPS": {"NOT_IN_MATCH"}, "MATCH_SURRENDER": {"NOT_IN_MATCH"},
        "REMATCH_SEND": {"OPPONENT_LEFT", "MATCH_NOT_FOUND"}, "REMATCH_ACCEPT": {"OPPONENT_LEFT", "MATCH_NOT_FOUND"}}


class Player(Bot):
    """Bot sống trong sảnh: tự chọn việc để làm cho tới hết giờ."""
    def __init__(self, name, port, think, seed):
        super().__init__(name, port)
        self.think, self.rnd, self.did = think, random.Random(seed), Counter()

    async def do(self, type_, **data):
        c = await self.code(type_, **data)
        self.did[type_] += 1
        if c != "OK" and c not in RACE.get(type_, ()):
            self.bug(f"{type_} trả lỗi {c}")
        return c

    async def rest(self):
        await asyncio.sleep(self.rnd.uniform(*self.think))

    async def live(self, end):
        while time.time() < end:
            try:
                await self.step(end)
            except (ConnectionError, OSError):
                self.bug("bị server ngắt kết nối")
                self.match = None
                if await self.resume() != "OK":
                    await self.login()
            except asyncio.TimeoutError:
                self.bug("chờ phản hồi quá 30 giây")
        if self.match and not self.closed:
            await self.code("MATCH_SURRENDER", match_id=self.match.id)
        await asyncio.sleep(1)

    async def step(self, end):
        if self.match:
            return await self.play(end)
        if self.rematch:
            await self.do(self.rnd.choice(["REMATCH_ACCEPT", "REMATCH_DECLINE"]), match_id=self.rematch)
            self.rematch = None
            return await self.until(lambda: self.match, 0.5)
        if self.offers:
            o = self.offers.pop(0)
            await self.do("CHALLENGE_ACCEPT" if self.rnd.random() < 0.7 else "CHALLENGE_DECLINE", challenge_id=o["challenge_id"])
            return await self.until(lambda: self.match, 0.5)
        x = self.rnd.random()
        if x < 0.35:
            await self.do("MATCH_FIND")
            if not await self.until(lambda: self.match, 5):
                await self.do("MATCH_FIND_CANCEL")
        elif x < 0.6:
            free = [p["user_id"] for p in self.lobby if p["state"] == "ONLINE" and p["user_id"] != self.uid]
            if free:
                m = await self.ask("CHALLENGE_SEND", to_user_id=self.rnd.choice(free))
                self.did["CHALLENGE_SEND"] += 1
                if m["ok"] and not await self.until(lambda: self.match or self.offers, 4):
                    await self.do("CHALLENGE_CANCEL", challenge_id=m["data"]["challenge_id"])
        elif x < 0.8:
            if await self.do("AI_MATCH_CREATE", difficulty=self.rnd.choice(["EASY", "MEDIUM", "HARD"])) == "OK":
                if not await self.until(lambda: self.match, 5):
                    self.bug("AI_MATCH_CREATE trả OK nhưng không có MATCH_START")
        else:
            await self.do("LEADERBOARD_GET", limit=50)
            await self.do("ACCOUNT_GET_PROFILE")
            await self.do("HISTORY_LIST")
        await self.rest()

    async def play(self, end):
        """Đánh một trận; đôi khi rớt mạng, bỏ lượt hoặc đầu hàng như người thật."""
        m, r = self.match, self.rnd
        await self.rest()
        if self.match is not m or await self.place() != "OK":
            return
        fate = r.choice(["binh thuong"] * 6 + ["rot mang", "dau hang"])
        at = r.randint(5, 40)
        while self.match is m and time.time() < end:
            if not await self.until(lambda: self.match is not m or self.my_turn(), 2):
                continue
            if self.match is not m:
                break
            await self.rest()
            if fate != "binh thuong" and m.move_no >= at:
                if fate == "dau hang":
                    await self.do("MATCH_SURRENDER", match_id=m.id)
                    break
                fate = "binh thuong"
                self.drop()
                await asyncio.sleep(r.uniform(0.5, 4))
                if await self.resume() != "OK":     # đối thủ đầu hàng trong lúc mình rớt mạng
                    self.match = None
                    await self.login()
                self.did["rớt mạng rồi vào lại"] += 1
                await self.until(lambda: self.events and self.match is not m or m.begun, 2)
                continue
            if self.my_turn():
                await self.do("GAME_FIRE", **dict(zip(("row", "col"), self.aim())), match_id=m.id, move_no=m.move_no + 1)
        if self.last is m and self.match is None:
            self.did["trận xong"] += 1
            g = (await self.ask("HISTORY_GET", match_id=m.id))["data"]
            self.did["HISTORY_GET"] += 1
            got = [(x["move_no"], x["shooter_id"], x["row"], x["col"], x["result"]) for x in g["moves"]]
            if len(got) == len(m.moves) and got != m.moves:
                self.bug(f"xem lại trận {m.id} khác nước đi thật")
            if not m.is_ai and r.random() < 0.3:
                await self.do("REMATCH_SEND", match_id=m.id)
                await self.until(lambda: self.match, 3)


def worker(idx, port, think, start, end, q):
    async def run():
        ps = [Player(f"bot_{i:03}", port, think, i) for i in idx]
        login = []
        async def go(p):
            await asyncio.sleep(max(0, start - time.time()))
            t = time.perf_counter()
            await p.enter()
            login.append(time.perf_counter() - t)
            await p.live(end)
        r = await asyncio.gather(*(go(p) for p in ps), return_exceptions=True)
        did = sum((p.did for p in ps), Counter())
        bugs = [b for p in ps for b in p.bugs] + [f"{p.name}: {type(e).__name__} {e}" for p, e in zip(ps, r) if e]
        q.put({"lat": [x for p in ps for x in p.lat], "did": dict(did), "bugs": bugs, "login": login,
               "rx": sum(p.rx_bytes for p in ps), "msgs": sum(p.rx_msgs for p in ps)})
    asyncio.run(run())


def probe(port, end, q):
    """Chỉ PING mỗi 50 ms để đo server có bị đứng không."""
    async def run():
        b, out = await Bot("probe", port, ping=False).connect(), []
        while time.time() < end:
            t = time.time()
            await b.ask("PING", timeout=60)
            out.append((t, time.time() - t))
            await asyncio.sleep(0.05)
        q.put(out)
    asyncio.run(run())


def pct(v, p):
    v = sorted(v)
    return round(v[min(len(v) - 1, int(len(v) * p / 100))] * 1000, 1) if v else None


def check_db(path):
    """Đối chiếu database sau khi chạy: ELO, thắng/thua, nước đi."""
    db, bad = sqlite3.connect(path), []
    one = lambda sql: db.execute(sql).fetchone()[0]
    if one("PRAGMA integrity_check") != "ok": bad.append("file database hỏng")
    if one("""SELECT COUNT(*) FROM Users u WHERE elo != 1000 + IFNULL((SELECT SUM(CASE WHEN player_a_id=u.user_id
              THEN elo_change_a ELSE elo_change_b END) FROM Matches WHERE u.user_id IN (player_a_id, player_b_id)),0)"""):
        bad.append("ELO không khớp tổng các trận")
    if one("""SELECT COUNT(*) FROM Users u WHERE wins != (SELECT COUNT(*) FROM Matches WHERE is_ai=0 AND winner_id=u.user_id)
              OR wins+losses != (SELECT COUNT(*) FROM Matches WHERE is_ai=0 AND u.user_id IN (player_a_id, player_b_id))"""):
        bad.append("số trận thắng/thua sai")
    if one("SELECT COUNT(*) FROM (SELECT 1 FROM Moves GROUP BY match_id HAVING MAX(move_no) != COUNT(*))"):
        bad.append("thiếu nước đi")
    return {"tran": one("SELECT COUNT(*) FROM Matches"), "nuoc_di": one("SELECT COUNT(*) FROM Moves"), "loi": bad}


def main():
    src, n, sec, lo, hi = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
    s = Server(src, port=int(sys.argv[6]) if len(sys.argv) > 6 else 5700, ping_timeout_sec=15).start()
    q, qp = mp.Queue(), mp.Queue()
    start = time.time() + 1
    end = start + sec
    ps = [mp.Process(target=worker, args=(range(k, n, 3), s.port, (lo, hi), start, end, q)) for k in range(3)]
    ps.append(mp.Process(target=probe, args=(s.port, end, qp)))
    for p in ps: p.start()
    time.sleep(max(0, start - time.time()))
    samples, (c0, _) = [], s.cpu_ram()
    while time.time() < end and s.alive():
        t = time.time()
        time.sleep(0.5)
        if not s.alive(): break
        c1, ram = s.cpu_ram()
        samples.append((round(t - start, 1), round((c1 - c0) / (time.time() - t) * 100, 1), round(ram, 1)))
        c0 = c1
    ok = s.alive()
    res = [q.get(timeout=60) for _ in range(3)]
    pings = qp.get(timeout=60)
    for p in ps: p.join(20)
    log = s.size("server.log")
    s.stop()
    lat, did = {}, sum((Counter(r["did"]) for r in res), Counter())
    login = [x for r in res for x in r["login"]]
    warm = max(login) + 1                 # bỏ đoạn mọi người cùng đăng nhập ra khỏi số đo lúc chơi
    for r in res:
        for t, v, at in r["lat"]:
            if at - start > warm or t.startswith("AUTH_"): lat.setdefault(t, []).append(v)
    calm = [d for t, d in pings if t - start > warm]
    cpu = [c for t, c, _ in samples if t > warm]
    out = {"so_bot": n, "giay": sec, "nghi": [lo, hi], "server_con_song": ok,
           "dang_nhap_giay": {"giua": pct(login, 50) / 1000, "cham_nhat": pct(login, 100) / 1000},
           "ping_luc_dang_nhap_max_ms": pct([d for t, d in pings if t - start <= warm], 100),
           "ping_ms": {"p50": pct(calm, 50), "p95": pct(calm, 95), "p99": pct(calm, 99), "max": pct(calm, 100)},
           "cpu_tb": round(sum(cpu) / max(1, len(cpu)), 1), "cpu_max": max(cpu, default=0), "ram_max_mb": max(x[2] for x in samples),
           "gui_MB_moi_giay": round(sum(r["rx"] for r in res) / sec / 1e6, 2), "tin_moi_giay": round(sum(r["msgs"] for r in res) / sec),
           "log_MB_moi_phut": round(log / 1e6 / sec * 60, 1), "database": check_db(f"{s.dir}/test.db"),
           "do_tre_ms": {t: [len(v), pct(v, 50), pct(v, 99), pct(v, 100)] for t, v in sorted(lat.items())},
           "thao_tac": dict(did), "loi": dict(Counter(b.split(": ", 1)[1] for r in res for b in r["bugs"]).most_common(20)),
           "mau": samples}
    print(json.dumps({k: v for k, v in out.items() if k != "mau"}, ensure_ascii=False, indent=1))
    json.dump(out, open(f"tai_{n}_{lo}.json", "w"), ensure_ascii=False)


if __name__ == "__main__":
    main()
