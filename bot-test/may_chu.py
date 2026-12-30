"""Chạy một bản server riêng cho việc thử: cổng, database và log riêng trong thư mục tạm."""
import os, re, socket, subprocess, tempfile, time


class Server:
    def __init__(self, src, port, **conf):
        self.src, self.port = os.path.abspath(src), port
        self.dir = tempfile.mkdtemp(prefix="bot-test-")
        text = open(f"{self.src}/server.conf", encoding="utf-8").read()
        conf = {"port": port, "db_file": f"{self.dir}/test.db", "log_file": f"{self.dir}/server.log",
                "schema_file": f"{self.src}/sql/schema.sql", **conf}
        for k, v in conf.items():
            text = re.sub(rf"(?m)^{k}\s*=.*$", f"{k} = {v}", text)
        self.conf = f"{self.dir}/server.conf"
        open(self.conf, "w", encoding="utf-8").write(text)

    def start(self):
        self.err = open(f"{self.dir}/stderr.txt", "ab")
        self.p = subprocess.Popen([f"{self.src}/bin/server", self.conf], cwd=self.src, stderr=self.err)
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", self.port), 1).close()
                return self
            except OSError:
                time.sleep(0.05)
        raise RuntimeError("server không chạy được: " + self.stderr())

    def alive(self):
        return self.p.poll() is None

    def stop(self):
        if self.alive():
            self.p.terminate()
            self.p.wait(10)

    def stderr(self):
        return open(f"{self.dir}/stderr.txt", encoding="utf-8", errors="replace").read()

    def cpu_ram(self):
        """(giây CPU đã dùng, MB RAM), đọc bằng lệnh ps nên chạy được cả macOS và Linux."""
        if os.path.exists("/proc/self/stat"):       # Linux: /proc chính xác hơn ps
            f = open(f"/proc/{self.p.pid}/stat").read().rsplit(")", 1)[1].split()
            cpu = (int(f[11]) + int(f[12])) / os.sysconf("SC_CLK_TCK")
        else:                                       # macOS: "phút:giây.phần trăm"
            t = subprocess.check_output(["ps", "-o", "time=", "-p", str(self.p.pid)], text=True).strip()
            cpu = 0
            for x in t.split(":"):
                cpu = cpu * 60 + float(x)
        ram = subprocess.check_output(["ps", "-o", "rss=", "-p", str(self.p.pid)], text=True)
        return cpu, int(ram) / 1024

    def size(self, name):
        p = f"{self.dir}/{name}"
        return os.path.getsize(p) if os.path.exists(p) else 0
