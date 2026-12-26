#!/usr/bin/python3 -I
"""餘燼之地 · Ember Realm — macOS 本機啟動器。"""
from errno import EADDRINUSE
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from socketserver import TCPServer
import os
import re
import stat
import subprocess
import sys

DIST = Path(__file__).resolve().parent / "dist"
ADDRESS = ("127.0.0.1", 46200)
HOST = "%s:%d" % ADDRESS
URL = f"http://{HOST}/"
TYPES = {"html": "text/html; charset=utf-8", "js": "text/javascript",
         "css": "text/css", "png": "image/png", "webp": "image/webp", "ogg": "audio/ogg"}
MEDIA = re.compile(r"(?:(?:art|detail|frames|frames-hd|illustrations|motion|reactions)/[\w-]+/[\w-]+\.png|sigils/[\w-]+\.png|detail/caves/[\w-]+/[\w-]+\.(?:webp|png)|audio/(?:(?:strikes|spells)/)?[\w-]+\.ogg)", re.ASCII)
BUNDLE = re.compile(r"assets/index-[\w-]+\.(?:js|css)", re.ASCII)


def read_file(base, name):
    """Open relative game paths without following links, even after startup."""
    directory = os.open(base, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        *parents, leaf = name.split("/")
        for part in parents:
            child = os.open(part, os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=directory)
            os.close(directory)
            directory = child
        flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
        with os.fdopen(os.open(leaf, flags, dir_fd=directory), "rb") as file:
            if not stat.S_ISREG(os.fstat(file.fileno()).st_mode):
                raise OSError(name)
            return file.read()
    finally:
        os.close(directory)


def game_files():
    index = read_file(DIST, "index.html")
    refs = set(re.findall(r'(?:src|href)="/([^"]+)"', index.decode()))
    if not any(BUNDLE.fullmatch(p) and p.endswith(".js") for p in refs):
        raise ValueError("缺少遊戲程式")
    yield "index.html", index
    for name in sorted(refs):
        if BUNDLE.fullmatch(name):
            yield name, read_file(DIST, name)
        elif not MEDIA.fullmatch(name):
            raise ValueError(name)
    for path in sorted(DIST.rglob("*")):
        name = path.relative_to(DIST).as_posix()
        if MEDIA.fullmatch(name):
            yield name, read_file(DIST, name)
            refs.discard(name)
    if any(MEDIA.fullmatch(p) for p in refs):
        raise ValueError("缺少首頁圖片")


class LocalGame(ThreadingHTTPServer):
    request_queue_size = 64
    server_bind = TCPServer.server_bind  # No reverse DNS lookup.


class GameFiles(BaseHTTPRequestHandler):
    timeout = 15
    protocol_version = "HTTP/1.1"

    def handle(self):
        try:
            super().handle()
        except (ConnectionResetError, BrokenPipeError):
            # Closing a tab can interrupt either a response or the next keep-alive read.
            self.close_connection = True

    def log_message(self, *args):
        pass

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        if (self.headers.get_all("Host") != [HOST]
                or self.headers.get("Origin", URL[:-1]) != URL[:-1]
                or self.headers.get("Sec-Fetch-Site", "none") not in ("none", "same-origin")):
            self.send_error(403)
            return
        path = self.path.partition("?")[0]
        name = "index.html" if path == "/" else path[1:]
        if not path.startswith("/") or name not in self.server.files:
            self.send_error(404)
            return
        try:
            data = read_file(DIST, name)
        except OSError:
            self.send_error(404)
            return
        if sha256(data).digest() != self.server.files[name]:
            self.send_error(404)
            return
        self.send_response(200)
        if name == "index.html":
            self.send_header("X-Ember-Build", self.server.build)
        self.send_header("Content-Type", TYPES[name.rsplit(".", 1)[1]])
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
        self.end_headers()
        if self.command == "GET":
            self.wfile.write(data)


def main():
    try:
        files = {name: sha256(data).digest() for name, data in game_files()}
        build = sha256(Path(__file__).read_bytes())
        for name, digest in files.items():
            build.update(name.encode() + b"\0" + digest)
    except (OSError, ValueError):
        sys.exit("遊戲檔案不完整。請完整解壓縮，將 dist 和「開始遊戲.command」放在一起。開發者請先執行 pnpm build。")
    try:
        server = LocalGame(ADDRESS, GameFiles)
    except OSError as error:
        if error.errno == EADDRINUSE:
            sys.exit("餘燼之地可能已啟動，或有其他程式正在使用這個連接埠。若正在遊玩，請回到原分頁。"
                     "若要重新啟動，請先關閉遊戲分頁，再到原本的終端機按 Control + C，然後重試。")
        sys.exit("無法啟動餘燼之地，請檢查本機連線設定後重試。")
    with server:
        server.files = files
        server.build = build.hexdigest()
        print(f"餘燼之地 · Ember Realm　{URL}", flush=True)
        print("存檔保存在同一瀏覽器的這個網址。從 5173 搬移進度，請先在原遊戲匯出 JSON，再到這裡匯入。")
        print("請保留此終端機視窗。結束時先關閉遊戲分頁，再回到這裡按 Control + C。", flush=True)
        if "--no-open" not in sys.argv:
            if subprocess.run(["/usr/bin/open", URL]).returncode:
                print(f"請在瀏覽器開啟 {URL}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("餘燼之地已關閉。")


if __name__ == "__main__":
    main()
