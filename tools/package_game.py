"""Package an existing production build. Run python3 tools/package_game.py /path/game.zip."""
from pathlib import Path
import re
import runpy
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
LAUNCHER = "開始遊戲.command"
MANUAL = "開始遊戲.txt"


def write(archive, name, data):
    if name.endswith((".html", ".js", ".css", ".txt")) and re.search(
        rb"__ember|forceRandom|dev-scenarios|@vite/client|/src/main\.ts|/Users/|/var/folders/|"
        rb"BEGIN (?:RSA |EC )?PRIVATE KEY|sk-[A-Za-z0-9_-]{30,}|OPENAI_API_KEY", data
    ):
        raise ValueError(f"{name} 含有開發或私人資料")
    info = zipfile.ZipInfo(name)  # Fixed ZIP epoch, independent of source file mtimes.
    info.create_system = 3
    info.external_attr = (0o100755 if name == LAUNCHER else 0o100644) << 16
    archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)


def package(output):
    # Keep a single file allowlist in the standalone launcher.
    launcher = ROOT / LAUNCHER
    if launcher.is_symlink() or not launcher.is_file():
        raise ValueError(LAUNCHER)
    game = runpy.run_path(str(launcher))
    read = game["read_file"]
    public = ROOT / "public"
    media = set()
    for path in public.rglob("*"):
        if path.is_symlink():
            raise ValueError(path)
        if path.is_file() and path.name != ".DS_Store":
            name = path.relative_to(public).as_posix()
            if not game["MEDIA"].fullmatch(name):
                raise ValueError(name)
            media.add(name)

    with zipfile.ZipFile(output, "w") as archive:
        write(archive, LAUNCHER, read(ROOT, LAUNCHER))
        write(archive, MANUAL, read(ROOT, "docs/" + MANUAL))
        for name, data in game["game_files"]():
            if game["MEDIA"].fullmatch(name):
                if name not in media or read(public, name) != data:
                    raise ValueError(name)
                media.remove(name)
            write(archive, "dist/" + name, data)
        if media:
            raise ValueError(f"dist 缺少 {min(media)} 等 {len(media)} 個素材")


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    target = Path(sys.argv[1])
    if target.suffix != ".zip" or target.resolve().is_relative_to(ROOT):
        sys.exit("請指定專案外的 .zip 檔案。")
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("xb") as output:
        try:
            package(output)
        except BaseException:
            target.unlink()
            raise
    print(target.absolute())


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        sys.exit(f"無法打包餘燼之地，請檢查檔案及建置結果。{error}")
