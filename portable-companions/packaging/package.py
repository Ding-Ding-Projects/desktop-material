"""Build each portable executable from the exact release source."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from source import git, write_snapshot

repo = Path(__file__).resolve().parents[2]
tooling = Path(__file__).resolve().parent
runtime = tooling.parent / "runtime"
commit = git(repo, "rev-parse", "HEAD").decode().strip()
if commit != os.environ["RELEASE_TARGET_SHA"]:
    raise RuntimeError("Checkout revision differs from release revision")
release = os.environ["RELEASE_VERSION"]
output = repo / "release-payload/installers"
output.mkdir(exist_ok=True, parents=True)
electron = json.loads((repo / "package.json").read_text())["devDependencies"]["electron"]

for kind, label in [("documentation", "Documentation"), ("build", "Build")]:
    with tempfile.TemporaryDirectory() as workspace:
        root = Path(workspace)
        project = root / "app"
        shutil.copytree(runtime, project)
        (project / "release.json").write_text(json.dumps({"kind": kind, "commit": commit}))
        resources = []
        if kind == "build":
            shutil.copy2(repo / "docs/assets/site/action-sounds.js", project / "action-sounds.js")
            source = root / "source"
            write_snapshot(repo, commit, source)
            resources.extend([{"from": str(root / "source.pack"), "to": "source.pack"},
                              {"from": str(root / "source-manifest.json"), "to": "source-manifest.json"}])
        else:
            docs = repo / "_site"
            if not (docs / "docs/wiki/published/source-inventory.json").is_file():
                raise RuntimeError("Rendered documentation and wiki are required")
            resources.append({"from": str(docs), "to": "documentation"})
        name = f"Desktop-Material-{label}.exe"
        manifest = {"name": f"desktop-material-{kind}", "main": "main.cjs", "version": release,
                    "description": f"Desktop Material {label}", "author": "Desktop Material contributors"}
        (project / "package.json").write_text(json.dumps(manifest))
        config = {"appId": f"org.desktopmaterial.{kind}", "productName": f"Desktop Material {label}",
                  "electronVersion": electron, "artifactName": name, "extraResources": resources,
                  "directories": {"output": str(root / "out")}, "win": {"signAndEditExecutable": False}}
        config_path = root / "builder.json"
        config_path.write_text(json.dumps(config))
        subprocess.run(["node", str(tooling / "node_modules/electron-builder/cli.js"),
                        "--win", "portable", "--x64", "--projectDir", str(project),
                        "--config", str(config_path), "--publish", "never"], check=True)
        shutil.copy2(root / "out" / name, output / name)
