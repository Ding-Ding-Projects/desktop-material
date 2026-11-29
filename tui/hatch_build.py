"""Record the source commit time in both the sdist and the wheel."""

from pathlib import Path
import subprocess
import tempfile

from hatchling.builders.hooks.plugin.interface import BuildHookInterface


class CustomBuildHook(BuildHookInterface):
    def initialize(self, version, build_data):
        root = Path(self.root)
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
