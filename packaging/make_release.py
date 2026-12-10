#!/usr/bin/env python3
"""Build version.json and chess-trainer-windows.zip next to the compiled binaries."""

import hashlib
import json
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
version = sys.argv[1]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    digest.update(path.read_bytes())
    return digest.hexdigest()


def bom_text(path: Path) -> bytes:
    data = path.read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
    if not data.startswith(b"\xef\xbb\xbf"):
        data = b"\xef\xbb\xbf" + data
    return data


manifest = {
    "version": version,
    "windows": {"name": "chess-trainer.exe", "sha256": sha256(root / "chess-trainer.exe")},
    "linux": {"name": "chess-trainer-linux", "sha256": sha256(root / "chess-trainer-linux")},
}
(root / "version.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

files = {
    "chess-trainer.exe": (root / "chess-trainer.exe").read_bytes(),
    "Запустить.bat": (root / "packaging" / "Запустить.bat").read_bytes().replace(b"\n", b"\r\n"),
    "start.ps1": bom_text(root / "packaging" / "start.ps1"),
    "ПРОЧИТАЙ.txt": bom_text(root / "packaging" / "ПРОЧИТАЙ.txt"),
    "config.example.json": (root / "packaging" / "config.example.json").read_bytes(),
}
archive = root / "chess-trainer-windows.zip"
if archive.exists():
    archive.unlink()
with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for name, data in files.items():
        info = zipfile.ZipInfo(name)
        info.flag_bits |= 0x800
        info.compress_type = zipfile.ZIP_DEFLATED
        zf.writestr(info, data)

print(json.dumps(manifest, ensure_ascii=False))
