# Portable Windows companions

The Windows release packaging workflow builds two standalone x64 executables.

- **Desktop-Material-Documentation.exe** opens the documentation hub, search and bundled wiki. Internal routes resolve against packaged files. Addresses outside the published documentation origin are unavailable offline.
- **Desktop-Material-Build.exe** offers Build, Build and run, and Build installer. It runs the project's root build entrypoints, displays their output, and reports their exit status. Build and run launches the executable recorded by the successful build. The normal dependency setup and Windows elevation prompts still apply.

The build companion shows its bundled revision. When launched beside an existing Desktop Material checkout it builds that checkout. Use `--repo <directory>` to select another checkout. Without a checkout it unpacks tracked source and pinned submodules into a revision-specific user data folder, verifies each file against the SHA-256 manifest, and reuses that folder on later runs. Building can require network access for development dependencies. Source extraction and the documentation reader work offline.

The normal Windows publisher and the Super Express Windows publishers include both executables in their required release asset lists. A successful packaging run and release asset readback establish availability for a particular revision.
