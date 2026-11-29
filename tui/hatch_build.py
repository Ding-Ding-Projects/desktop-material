"""Check the optional dictionary lock and record build provenance."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from hatchling.builders.hooks.plugin.interface import BuildHookInterface


class CustomBuildHook(BuildHookInterface):
    def initialize(self, version, build_data):
        root = Path(self.root)
        dictionary_checker = root / "check-vocabulary.mjs"
        if not dictionary_checker.is_file():
            dictionary_checker = root.parent / "script" / "check-vocabulary.mjs"
        if "DESKTOP_MATERIAL_VOCABULARY_SOURCE" in os.environ:
            node = shutil.which("node")
            if node is None or not dictionary_checker.is_file():
                raise RuntimeError("Vocabulary lock requires Node.js and the build checker.")
            if subprocess.run([node, str(dictionary_checker)], check=False).returncode:
                raise RuntimeError("Vocabulary lock failed.")
        else:
            print("Vocabulary lock skipped: no private dictionary source was configured.")
        if self.target_name == "sdist" and dictionary_checker.is_file():
            build_data["force_include"][str(dictionary_checker)] = "check-vocabulary.mjs"

        name = "source-updated.txt"
        package = Path("src/desktop_material_tui")
        stamp = root / package / name
        if stamp.is_file() or not (root.parent / ".git").exists():
            return
        try:
            stamp_time = subprocess.check_output(
                ["git", "-C", str(root.parent), "log", "-1", "--format=%cI", "HEAD"],
                text=True, timeout=5, stderr=subprocess.DEVNULL,
            ).strip()
        except (OSError, subprocess.SubprocessError):
            return
        if stamp_time:
            self._stamp_dir = tempfile.TemporaryDirectory()
            stamp = Path(self._stamp_dir.name) / name
            stamp.write_text(stamp_time + "\n", encoding="utf-8")
            destination = package if self.target_name == "sdist" else Path("desktop_material_tui")
            build_data["force_include"][str(stamp)] = (destination / name).as_posix()
