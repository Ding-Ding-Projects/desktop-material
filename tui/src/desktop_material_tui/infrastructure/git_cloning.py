"""Git operations for opening an existing clone and preparing new submodules."""

from __future__ import annotations

import os
import shutil
import subprocess
from functools import partial
from pathlib import Path

from ..application.path_input import inspect_clone_destination

_INSPECTION_TIMEOUT = 5
_SUBMODULE_TIMEOUT = 120


def _checkout_identity(destination: Path) -> tuple[int, ...] | None:
    inspected, problem = inspect_clone_destination(destination, allow_reuse=True)
    metadata = destination / ".git"
    if inspected != destination or problem != "occupied":
        return None
    config = metadata / "config"
    common_dir = metadata / "commondir"
    if config.is_symlink() or not config.is_file() or common_dir.is_symlink() or common_dir.exists():
        return None
    checkout_stat = destination.stat(follow_symlinks=False)
    metadata_stat = metadata.stat(follow_symlinks=False)
    config_stat = config.stat(follow_symlinks=False)
    return (
        checkout_stat.st_dev,
        checkout_stat.st_ino,
        metadata_stat.st_dev,
        metadata_stat.st_ino,
        config_stat.st_dev,
        config_stat.st_ino,
        config_stat.st_mtime_ns,
    )


def _inspection_environment() -> dict[str, str]:
    return {
        name: value
        for name, value in os.environ.items()
        if not name.startswith("GIT_")
    }


def _expected_origin_urls(source_url: str) -> tuple[bytes, ...]:
    original = os.fsencode(source_url) + b"\0"
    local = Path(source_url)
    if local.is_absolute() or (":" in source_url and not source_url.startswith(("./", "../"))):
        return (original,)

    # Git anchors relative local sources to its starting directory and keeps
    # the exact path spelling, including any explicit dot segments.
    absolute = f"{Path.cwd().as_posix().rstrip('/')}/{source_url}"
    return original, os.fsencode(absolute) + b"\0"


def checkout_matches_origin(git: str, destination: Path, expected_url: str) -> bool:
    """Check the exact stored origin of a real, non-linked working checkout."""

    try:
        identity = _checkout_identity(destination)
        if identity is None:
            return False
        prefix = [git, "-C", str(destination)]
        run = partial(
            subprocess.run,
            env=_inspection_environment(),
            capture_output=True,
            timeout=_INSPECTION_TIMEOUT,
            check=True,
        )
        top = run([*prefix, "rev-parse", "--show-toplevel"]).stdout.rstrip(b"\r\n")
        if Path(os.fsdecode(top)).resolve() != destination:
            return False
        origin = run(
            [*prefix, "config", "--local", "--no-includes", "--null", "--get-all", "remote.origin.url"]
        ).stdout
        if origin not in _expected_origin_urls(expected_url):
            return False
        run([*prefix, "rev-parse", "--verify", "HEAD^{commit}"])
        return _checkout_identity(destination) == identity
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
        return False


def update_clone_submodules(destination: Path, source_url: str) -> None:
    """Attempt optional submodule setup separately from cloning and registration."""

    git = shutil.which("git")
    if git is None or not checkout_matches_origin(git, destination, source_url):
        raise OSError("The checkout could not be verified before submodule setup.")
    result = subprocess.run(  # noqa: S603 - resolved executable and fixed argv
        [git, "-C", str(destination), "submodule", "update", "--init", "--recursive", "--checkout"],
        env={**_inspection_environment(), "GIT_TERMINAL_PROMPT": "0"},
        stdin=subprocess.DEVNULL,
        capture_output=True,
        timeout=_SUBMODULE_TIMEOUT,
        check=False,
    )
    if result.returncode:
        raise OSError("Git could not initialize the submodules.")
