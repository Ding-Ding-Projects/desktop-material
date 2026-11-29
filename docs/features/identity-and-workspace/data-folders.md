# Choose profile and export folders

Open **Settings → Advanced** to choose where the Windows desktop application keeps its profile and where new export dialogs start.

**Save folder** takes effect immediately. Choose a writable folder outside the profile, installation and system directories. Restoring the default returns control to the system save dialog. Existing exports remain at their original paths. A workflow with an explicit destination path keeps that destination.

**Profile folder** takes effect on the next launch. Choose an empty local folder under `%LOCALAPPDATA%`. Copying the profile carries settings, account data and existing local version history. Starting fresh opens an empty profile. Before closing, you can cancel a pending change. Choose **Restart to apply**, or close normally and reopen Desktop Material later. The restart follows the normal unsaved-work and update checks. Returning to the original profile opens the copy retained there, including its original settings and history.

At startup, the application takes the original single-instance lock, checks capacity and copies regular files into the selected empty folder. It compares the source and destination SHA-256 digest for each file. Links, special filesystem entries or a copy failure stop activation. A partially copied destination is retained for inspection and the previous profile stays active. Choose a different empty folder before retrying. Startup may take time for a large profile. No network synchronization is configured by these controls.

If the active location becomes unavailable, reconnect it and restart, or use the startup recovery prompt to reopen the original profile. The application does not remove either folder. On Windows, changing a folder never changes the account owning an operating-system credential.
