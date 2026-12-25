from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile


class Package(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name) / "餘燼之地"
        self.output = Path(tmp.name) / "game.zip"
        self.root.mkdir()
        source = Path(__file__).resolve().parents[1]
        (self.root / "tools").mkdir()
        for name in ["開始遊戲.command", "tools/package_game.py"]:
            shutil.copy(source / name, self.root / name)
        self.put("docs/開始遊戲.txt", b"manual")
        self.put("dist/index.html", b'<script src="/assets/index-12345678.js"></script>')
        self.put("dist/assets/index-12345678.js", b"game()")
        for folder in ("public", "dist"):
            self.put(folder + "/sigils/combo.png", b"\x89PNG\r\n\x1a\nimage")
            self.put(folder + "/detail/caves/foundry/-4_4.webp", b"RIFFcave")
            self.put(folder + "/audio/title.ogg", b"OggSmusic")
            self.put(folder + "/audio/spells/cast-fire.ogg", b"OggSfire")

    def put(self, name, data):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def package(self):
        return subprocess.run([sys.executable, "-I", "tools/package_game.py", self.output],
                              cwd=self.root, capture_output=True, text=True, timeout=5)

    def test_launcher_serves_every_shipped_media_file(self):
        root = Path(__file__).resolve().parents[1]
        media = runpy.run_path(str(root / "開始遊戲.command"))["MEDIA"]
        names = [path.relative_to(root / "public").as_posix() for path in (root / "public").rglob("*")
                 if path.is_file() and path.name != ".DS_Store"]
        self.assertTrue(names)
        self.assertEqual([name for name in names if not media.fullmatch(name)], [])

    def test_reproducible_offline_bundle(self):
        for name in [".DS_Store", ".env", "save.json", "assets/token.js", "assets/index-old.js", "test.ts"]:
            self.put("dist/" + name, b"private")
        result = self.package()
        self.assertEqual(result.returncode, 0, result.stderr)
        with zipfile.ZipFile(self.output) as game:
            self.assertCountEqual(game.namelist(), [
                "開始遊戲.command", "開始遊戲.txt", "dist/index.html",
                "dist/assets/index-12345678.js", "dist/sigils/combo.png", "dist/audio/title.ogg",
                "dist/audio/spells/cast-fire.ogg", "dist/detail/caves/foundry/-4_4.webp"])
            self.assertEqual(game.getinfo("開始遊戲.command").external_attr >> 16, 0o100755)
            self.assertEqual(game.read("開始遊戲.txt"), b"manual")
        first = self.output.read_bytes()
        self.output.unlink()
        self.assertEqual(self.package().returncode, 0)
        self.assertEqual(first, self.output.read_bytes())

    def test_refuses_stale_media_and_development_hooks_without_partial_output(self):
        for name, data in [("dist/assets/index-12345678.js", b"window.__ember = {}"),
                           ("dist/audio/title.ogg", b"OggSstale"),
                           ("dist/audio/spells/cast-fire.ogg", None),
                           ("dist/sigils/combo.png", None)]:
            with self.subTest(name=name):
                path = self.root / name
                old = path.read_bytes()
                if data is None:
                    path.unlink()
                else:
                    self.put(name, data)
                self.assertNotEqual(self.package().returncode, 0)
                self.assertFalse(self.output.exists())
                self.put(name, old)

    def test_refuses_linked_input(self):
        path = self.root / "dist/audio/title.ogg"
        path.unlink()
        path.symlink_to(self.root / "public/audio/title.ogg")
        self.assertNotEqual(self.package().returncode, 0)
        self.assertFalse(self.output.exists())

    def test_does_not_overwrite_existing_output(self):
        self.output.write_bytes(b"first")
        self.assertNotEqual(self.package().returncode, 0)
        self.assertEqual(self.output.read_bytes(), b"first")
