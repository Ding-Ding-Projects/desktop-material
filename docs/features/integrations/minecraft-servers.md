# Minecraft servers / Minecraft 伺服器

**Repository tools → Minecraft servers** keeps the Minecraft servers you run on
this computer in one place: the EULA step, a start and stop switch, and a live
console with a command line.

「Repository tools → Minecraft servers」將你喺呢部機開嘅 Minecraft 伺服器放埋一齊：
先處理 EULA，再有開關掣，同埋一個即時主控台連指令列。

> [!IMPORTANT]
> Nothing is downloaded for you. You bring the server folder, the server jar and
> Java. A server never starts until you have accepted the
> [Minecraft EULA](https://aka.ms/MinecraftEULA) for that folder yourself.

## What it does

| Step | Behaviour |
| --- | --- |
| Add a server | Name, server folder (full path), jar file name, Java (`java` or a full path), memory in MB (512 to 65536) and port (1024 to 65535). Every problem is listed, not only the first. |
| EULA | Shown until `eula.txt` in the folder says `eula=true`. Tick the box, then **Accept for this server** writes that file with the date. The app never ticks it for you. |
| Start | Runs `java -Xmx<memory>M -jar <jar> nogui` in the server folder, with no shell and a short allow-list of environment names, so tokens and other secrets are not handed to the server. |
| Status | Starting until the server prints its `Done (…s)!` line, then Running. A server that exits by itself is shown as stopped unexpectedly with the exit code. |
| Console | The last 2,000 complete lines, refreshed once a second. |
| Command | One line of at most 256 characters, sent to the running server. A leading `/` is removed. |
| Stop | Sends `stop` so the world is saved; the process is ended only if it has not exited after 20 seconds. |
| Settings | Ten `server.properties` values (message of the day, maximum players, difficulty, game mode, PvP, allow-list, hardcore, flight, view distance, spawn protection), each checked. Nothing else in the file can be written. |
| Backups | **Back up world** copies the world folder into `backups/<world>-<UTC time>/`. Only while the server is stopped; at most 50. **Restore** takes two presses and keeps the replaced world as a `before-restore` backup. |
| Schedules | Daily start, stop, restart, backup or one console command, in local time. They run only while the app is open; a time missed by more than five minutes is skipped. |
| New world | A name, optional seed, type and structures switch. Needs a stopped server and a name not already in the folder; the server generates it on its next start and the current world is left untouched. |
| Plugins and mods | The jar files in `plugins/` and `mods/`, read-only. |
| Remove from list | Forgets the entry. The folder and the world are never deleted. |

Servers that are still running are asked to stop when the app closes.

## Checks

- A running server cannot be changed or removed from the list.
- A missing jar is reported instead of starting Java.
- The list holds at most 50 servers and is stored in the app's own data folder.
- Every rule is enforced in the privileged process, not only in the window.

## Not built

Downloading server jars, deleting backups and installing plugins are still open. The bounded world-generation workflow below covers selected registered Java server jars.

The web panel, its free public link and the Discord webhook are described in
[Minecraft web panel, free public link and Discord webhook](web-panel-public-link.md).

## Verification

Unit tests cover the rules, the host with a stand-in Java process, and the
screen with a stand-in client. It has not been run against a real Minecraft
server jar.

## Picture

![Minecraft servers in release v4.0.141101, run under Linux with stand-in native modules](../../assets/linux-run/v4.0.141101-minecraft-servers.png)

This is not a Windows capture. See [how it was made](../../assets/linux-run/README.md).

### Generate and export a world

Open **Generate and export world** on a registered local server. Use **Read server presets** to identify the registered jar against the bundled Mojang release manifest. Seventeen official Java Edition releases from 1.19.4 through 1.21.8 have published size and SHA-1 entries. Java 1.21.4 also has a pinned SHA-256. The panel shows the Java runtime major version for the matched release and reads presets, flat-layer presets, biomes and the data-pack format from its versioned inner jar. Selecting a preset, flat starter or single biome creates a world-local data pack. Difficulty, game mode, hardcore and structure generation apply through the staged server configuration. Accept the EULA for that server first. Choose a seed, a width and depth from 1 to 100 chunks per side, and Folder or ZIP. **Browse and generate** asks for the parent directory. Generation runs in a temporary loopback server independently of any existing world. The default area covers 100 × 100 chunks around the origin. Drag the rectangle on the grid to select, move or resize the generation area. Arrow keys move it and Shift with an arrow resizes it. The selected area also sets the horizontal center of the world spawn.

The server loads batches of up to 64 chunks and reports each confirmed batch. Cancellation discards staging. After shutdown, the exporter checks the saved region indexes for each requested chunk and compares SHA-256 file manifests. ZIP verification extracts the archive with the Windows system tar executable. A fresh output name protects existing saves. This route requires sufficient free space in both the temporary directory and the selected destination. ZIP publication requires a filesystem supporting hard links.

Other server versions, custom block layers, noise and dimension editing, typed game rules, and reopening the export in a fresh server have no implementation or verification claim in this delivery.
