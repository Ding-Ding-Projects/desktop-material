"""Export immutable tracked bytes, including each pinned submodule."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args])


def export(repo, commit, target):
    with tempfile.TemporaryDirectory() as temp:
        archive = Path(temp) / "tracked.zip"
        git(repo, "archive", "--format=zip", f"--output={archive}", commit)
        with zipfile.ZipFile(archive) as entries:
            for entry in entries.infolist():
                parts = Path(entry.filename).parts
                if entry.is_dir() or entry.filename.upper() == "BUILDER.MD":
                    continue
                if any(p in {".", "..", ".git", ".agent"} or ":" in p for p in parts):
                    raise ValueError(f"Unexpected source path {entry.filename}")
                destination = target.joinpath(*parts)
                if not destination.resolve().is_relative_to(target.resolve()):
                    raise ValueError("Archive path escaped source directory")
                destination.parent.mkdir(parents=True, exist_ok=True)
                with entries.open(entry) as src, destination.open("xb") as out:
                    shutil.copyfileobj(src, out)
    for record in git(repo, "ls-tree", "-rz", commit).split(b"\0"):
        if record.startswith(b"160000 commit "):
            meta, name = record.split(b"\t", 1)
            child = Path(name.decode())
            export(repo / child, meta.split()[-1].decode(), target / child)


def write_snapshot(repo, commit, target):
    export(repo, commit, target)
    files = {}
    with (target.parent / "source.pack").open("xb") as archive:
        for path in sorted(target.rglob("*")):
            if path.is_file():
                digest = hashlib.sha256()
                start = archive.tell()
                with path.open("rb") as stream:
                    while chunk := stream.read(1024 * 1024):
                        digest.update(chunk)
                        archive.write(chunk)
                files[path.relative_to(target).as_posix()] = {
                    "start": start, "size": archive.tell() - start, "sha256": digest.hexdigest()
                }
    (target.parent / "source-manifest.json").write_text(json.dumps({"commit": commit, "files": files}), encoding="utf-8")
