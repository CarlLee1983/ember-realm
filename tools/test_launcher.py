"""Exercise the shipped executable on a fixture-only loopback port."""
from http.client import HTTPConnection
from pathlib import Path
import select
import socket
import struct
import subprocess
import tempfile
import unittest


class Launcher(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="餘燼之地 ")
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.dist = self.root / "dist"
        (self.dist / "assets").mkdir(parents=True)
        self.index = b'<script src="/assets/index-12345678.js"></script>'
        (self.dist / "index.html").write_bytes(self.index)
        (self.dist / "assets/index-12345678.js").write_bytes(b"game()")
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            self.address = probe.getsockname()
        self.url = "http://%s:%d/" % self.address
        source = Path(__file__).resolve().parents[1] / "開始遊戲.command"
        self.command = self.root / source.name
        script = source.read_text()
        self.assertIn("46200", script)
        self.command.write_text(script.replace("46200", str(self.address[1])))
        self.command.chmod(0o755)
        self.args = [str(self.command), "--no-open"]

    def start(self, stderr=None):
        server = subprocess.Popen(self.args, stdout=subprocess.PIPE, stderr=stderr, text=True)
        if server.stderr is not None:
            self.addCleanup(server.stderr.close)
        self.addCleanup(server.stdout.close)
        self.addCleanup(server.wait, 3)
        self.addCleanup(server.terminate)
        self.assertTrue(select.select([server.stdout], [], [], 5)[0])
        self.assertIn(self.url, server.stdout.readline())
        return server

    def request(self, path, **headers):
        client = HTTPConnection(*self.address, timeout=2)
        try:
            client.request("GET", path, headers=headers)
            with client.getresponse() as response:
                return response.status, response.read(), response.headers
        finally:
            client.close()

    def test_browser_disconnect_is_quiet_and_server_keeps_running(self):
        server = self.start(stderr=subprocess.PIPE)
        # Abort an idle keep-alive connection like a browser closing a tab.
        client = HTTPConnection(*self.address, timeout=2)
        try:
            client.request("GET", "/")
            with client.getresponse() as response:
                self.assertEqual(response.read(), self.index)
            client.sock.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
        finally:
            client.close()
        self.assertEqual(self.request("/")[:2], (200, self.index))
        self.assertFalse(select.select([server.stderr], [], [], 0.25)[0])

    def test_game_at_fixed_origin(self):
        self.start()
        self.assertEqual(self.request("/")[:2], (200, self.index))
        self.assertEqual(self.request("/assets/index-12345678.js")[:2], (200, b"game()"))

    def test_spell_sounds_use_only_the_named_audio_directory(self):
        for folder in ("spells", "strikes", "other", "spells/other"):
            path = self.dist / "audio" / folder
            path.mkdir(parents=True)
            (path / "cast-fire.ogg").write_bytes(b"OggSfire")
        self.start()
        for folder in ("spells", "strikes"):
            status, data, headers = self.request(f"/audio/{folder}/cast-fire.ogg")
            self.assertEqual((status, data, headers.get_content_type()), (200, b"OggSfire", "audio/ogg"))
        for folder in ("other", "spells/other"):
            self.assertEqual(self.request(f"/audio/{folder}/cast-fire.ogg")[0], 404)

    def test_cave_images_use_only_the_named_cave_directory(self):
        for folder in ("detail/caves/foundry", "detail/other/foundry", "detail/caves/foundry/other", "detail/caves"):
            path = self.dist / folder
            path.mkdir(parents=True, exist_ok=True)
            (path / "-4_4.webp").write_bytes(b"RIFFcave")
        self.start()
        status, data, headers = self.request("/detail/caves/foundry/-4_4.webp")
        self.assertEqual((status, data, headers.get_content_type()), (200, b"RIFFcave", "image/webp"))
        for folder in ("detail/other/foundry", "detail/caves/foundry/other", "detail/caves"):
            self.assertEqual(self.request(f"/{folder}/-4_4.webp")[0], 404)

    def test_local_only_and_no_filesystem_fallback(self):
        (self.dist / ".env").write_text("secret")
        self.start()
        for path in ["/.env", "/assets/", "/../secret", "/%2e%2e/secret", "/index.html/"]:
            with self.subTest(path=path):
                self.assertEqual(self.request(path)[0], 404)
        for headers in [{"Host": "example.org"}, {"Sec-Fetch-Site": "cross-site"},
                        {"Origin": "https://example.org"}]:
            self.assertEqual(self.request("/", **headers)[0], 403)
        headers = self.request("/")[2]
        self.assertEqual(headers["X-Frame-Options"], "DENY")
        self.assertEqual(headers["Cross-Origin-Resource-Policy"], "same-origin")
        self.assertEqual(self.request("/assets/index-12345678.js")[2].get_content_type(), "text/javascript")
        (self.dist / "assets").rename(self.root / "outside")
        (self.dist / "assets").symlink_to(self.root / "outside")
        self.assertEqual(self.request("/assets/index-12345678.js")[0], 404)

    def again(self):
        return subprocess.run(self.args, capture_output=True, text=True, timeout=5)

    def test_missing_build(self):
        (self.dist / "assets/index-12345678.js").unlink()
        result = self.again()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("pnpm build", result.stderr)

    def assert_busy(self):
        result = self.again()
        self.assertNotEqual(result.returncode, 0)
        self.assertNotIn(self.url, result.stdout + result.stderr)
        self.assertIn("原分頁", result.stderr)
        self.assertIn("Control + C", result.stderr)

    def test_busy_same_build_and_update_are_both_refused(self):
        self.start()
        self.assertRegex(self.request("/")[2]["X-Ember-Build"], r"^[0-9a-f]{64}$")
        self.assert_busy()
        (self.dist / "assets/index-12345678.js").write_bytes(b"updated()")
        self.assert_busy()
        self.assertEqual(self.request("/assets/index-12345678.js")[0], 404)

    def test_busy_lookalike_never_gets_a_connection(self):
        with socket.socket() as foreign:
            foreign.bind(self.address)
            foreign.listen()
            result = self.again()
            self.assertFalse(select.select([foreign], [], [], 0)[0])
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn(self.url, result.stdout + result.stderr)

    def test_refuses_media_replaced_with_pipe(self):
        import os
        path = self.dist / "assets/index-12345678.js"
        path.unlink()
        os.mkfifo(path)
        self.assertNotEqual(self.again().returncode, 0)
