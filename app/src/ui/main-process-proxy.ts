import * as Path from 'path'
import { saveFolderKey } from '../lib/save-folder'
import { ExecutableMenuItem } from '../models/app-menu'
import { RequestResponseChannels, RequestChannels } from '../lib/ipc-shared'
import * as ipcRenderer from '../lib/ipc-renderer'
import { IBuildRunLogEvent, IBuildRunStateEvent } from '../lib/build-run/types'
import {
  IActionsLocalRunLogEvent,
  IActionsLocalRunStateEvent,
} from '../lib/actions-local-run/types'
import { IOpencodeLogEvent } from '../lib/build-run/opencode'
import { ICodexLogEvent } from '../lib/build-run/codex'
import {
  ICLICommandOutputEvent,
  ICLICommandStateEvent,
} from '../lib/cli-workbench'
import { stat } from 'fs/promises'
import { isApplicationBundle } from '../lib/is-application-bundle'
import { pathExists } from '../lib/path-exists'
import { IBrowserExtensionDownloadProgress } from '../lib/browser-extension-download'

/**
 * Creates a strongly typed proxy method for sending a duplex IPC message to the
 * main process. The parameter types and return type are infered from the
 * RequestResponseChannels type which defines the valid duplex channel names.
 *
 * @param numArgs The number of arguments that the channel expects. We specify
 *                this so that we don't accidentally send more things over the
 *                IPC boundary than we intended to which can lead to runtime
 *                errors.
 *
 *                This is necessary because TypeScript allows passing more
 *                arguments than defined to functions which in turn means that
 *                functions without arguments are type compatible with all
 *                functions that share the same return type.
 */
export function invokeProxy<T extends keyof RequestResponseChannels>(
  channel: T,
  numArgs: ParameterCount<RequestResponseChannels[T]>
) {
  return (...args: Parameters<RequestResponseChannels[T]>) => {
    // This as any cast here may seem unsafe but it isn't since we're guaranteed
    // that numArgs will match the parameter count of the IPC declaration.
    args = args.length !== numArgs ? (args.slice(0, numArgs) as any) : args
    return ipcRenderer.invoke(channel, ...args)
  }
}

/**
 * Creates a strongly typed proxy method for sending a simplex IPC message to
 * the main process. The parameter types are infered from the
 * RequestResponseChannels type which defines the valid duplex channel names.
 *
 * @param numArgs The number of arguments that the channel expects. We specify
 *                this so that we don't accidentally send more things over the
 *                IPC boundary than we intended to which can lead to runtime
 *                errors.
 *
 *                This is necessary because TypeScript allows passing more
 *                arguments than defined to functions which in turn means that
 *                functions without arguments are type compatible with all
 *                functions that share the same return type.
 */
export function sendProxy<T extends keyof RequestChannels>(
  channel: T,
  numArgs: ParameterCount<RequestChannels[T]>
) {
  return (...args: Parameters<RequestChannels[T]>) => {
    // This as any cast here may seem unsafe but it isn't since we're guaranteed
    // that numArgs will match the parameter count of the IPC declaration.
    args = args.length !== numArgs ? (args.slice(0, numArgs) as any) : args
    ipcRenderer.send(channel, ...args)
  }
}

/**
 * Tell the main process to select all of the current web contents
 */
export const selectAllWindowContents = sendProxy(
  'select-all-window-contents',
  0
)

export const confirmBrowserExtensionDownload = invokeProxy(
  'browser-extension-download-confirm',
  1
)
export const pauseBrowserExtensionDownload = invokeProxy(
  'browser-extension-download-pause',
  1
)
export const resumeBrowserExtensionDownload = invokeProxy(
  'browser-extension-download-resume',
  1
)
export const cancelBrowserExtensionDownload = invokeProxy(
  'browser-extension-download-cancel',
  1
)

export function onBrowserExtensionDownloadProgress(
  handler: (
    event: Electron.IpcRendererEvent,
    progress: IBrowserExtensionDownloadProgress
  ) => void
): () => void {
  ipcRenderer.on('browser-extension-download-progress', handler)
  return () =>
    ipcRenderer.removeListener('browser-extension-download-progress', handler)
}

/** Start the main-process-owned wait record for one credential lock. */
export const startUnlockLadder = invokeProxy('unlock-ladder-start', 1)

/** Ask the main process for the current server-owned ladder challenge. */
export const issueUnlockLadderChallenge = invokeProxy('unlock-ladder-issue', 1)

/** Record a mole at main-process receipt time before final grading. */
export const recordUnlockLadderMoleHit = invokeProxy(
  'unlock-ladder-record-mole-hit',
  1
)

/** Submit one single-use nonce; a correct result only clears WAITING. */
export const submitUnlockLadder = invokeProxy('unlock-ladder-submit', 1)

/** Set the menu item's enabledness. */
export const updateMenuState = sendProxy('update-menu-state', 1)

/** Tell the main process that the renderer is ready. */
export const sendReady = sendProxy('renderer-ready', 1)

/** Tell the main process whether verbose (debug) file logging is enabled. */
export const sendVerboseLoggingEnabled = sendProxy('set-verbose-logging', 1)

/** Tell the main process to execute (i.e. simulate a click of) the menu item. */
export const executeMenuItem = (item: ExecutableMenuItem) =>
  executeMenuItemById(item.id)

/** Tell the main process to execute (i.e. simulate a click of) the menu item. */
export const executeMenuItemById = sendProxy('execute-menu-item-by-id', 1)

/**
 * Tell the main process to obtain whether the window is focused.
 */
export const isWindowFocused = invokeProxy('is-window-focused', 0)

/** Tell the main process to focus on the main window. */
export const focusWindow = sendProxy('focus-window', 0)

/**
 * Run a downloaded release asset's installer unattended in the main process.
 *
 * The renderer only awaits the result, so an installer that runs for minutes
 * never blocks the interface. The main process re-verifies the exact file
 * before launching it and never elevates.
 */
export const silentInstallReleaseAsset = invokeProxy(
  'silent-install-release-asset',
  1
)

const _showItemInFolder = invokeProxy('show-item-in-folder', 1)

export const showItemInFolder = (path: string) =>
  pathExists(path)
    .then(() => _showItemInFolder(path))
    .catch(err => log.error(`Unable show item in folder '${path}'`, err))

const UNSAFE_openDirectory = sendProxy('unsafe-open-directory', 1)

export async function showFolderContents(path: string) {
  const stats = await stat(path).catch(err => {
    log.error(`Unable to retrieve file information for ${path}`, err)
    return null
  })

  if (!stats) {
    return
  }

  if (!stats.isDirectory()) {
    log.error(`Trying to get the folder contents of a non-folder at '${path}'`)
    await _showItemInFolder(path)
    return
  }

  // On Windows and Linux we can count on a directory being just a
  // directory.
  if (!__DARWIN__) {
    UNSAFE_openDirectory(path)
    return
  }

  // On macOS a directory might also be an app bundle and if it is
  // and we attempt to open it we're gonna execute that app which
  // it far from ideal so we'll look up the metadata for the path
  // and attempt to determine whether it's an app bundle or not.
  //
  // If we fail loading the metadata we'll assume it's an app bundle
  // out of an abundance of caution.
  const isBundle = await isApplicationBundle(path).catch(err => {
    log.error(`Failed to load metadata for path '${path}'`, err)
    return true
  })

  if (isBundle) {
    log.info(
      `Preventing direct open of path '${path}' as it appears to be an application bundle`
    )

    await _showItemInFolder(path)
  } else {
    UNSAFE_openDirectory(path)
  }
}

export const openExternal = invokeProxy('open-external', 2)
export const setBrowserOpenMode = sendProxy('set-browser-open-mode', 1)
export const moveItemToTrash = invokeProxy('move-to-trash', 1)

/**
 * Permanently, recursively delete a directory in the main process. Used as the
 * last-resort fallback when moving a repository to the Recycle Bin/Trash fails.
 * The main-process handler validates and contains the path before deleting.
 */
export const forceDeleteDirectory = invokeProxy('force-delete-directory', 1)

/** Tell the main process to obtain the current window state */
export const getCurrentWindowState = invokeProxy('get-current-window-state', 0)

/** Tell the main process to obtain the current window's zoom factor */
export const getCurrentWindowZoomFactor = invokeProxy(
  'get-current-window-zoom-factor',
  0
)

/** Tell the main process that a modal dialog has opened */
export const sendDialogDidOpen = sendProxy('dialog-did-open', 0)

/** Tell the main process to set the current window's zoom factor */
export const setWindowZoomFactor = sendProxy('set-window-zoom-factor', 1)

/** Tell the main process to check for app updates */
export const checkForUpdates = invokeProxy('check-for-updates', 1)

/** Tell the main process to quit the app and install updates */
export const quitAndInstallUpdate = sendProxy('quit-and-install-updates', 0)

/** Tell the main process to quit the app */
export const restartForProfile = sendProxy('restart-for-profile', 0)
export const quitApp = sendProxy('quit-app', 1)

export const openQuicktypeStudio = sendProxy('open-quicktype-studio', 0)

/** Open a repository in a separate Desktop Material window. */
export const openRepositoryInNewWindow = sendProxy(
  'open-repository-in-new-window',
  1
)

/** Update the native title for this renderer's BrowserWindow. */
export const setWindowTitle = sendProxy('set-window-title', 1)

/** Report selected and tabbed repositories for tab-aware external routing. */
export const setWindowRepositoryState = sendProxy(
  'set-window-repository-state',
  2
)

/** Subscribes to auto updater error events originating from the main process */
export function onAutoUpdaterError(
  errorHandler: (evt: Electron.IpcRendererEvent, error: Error) => void
) {
  ipcRenderer.on('auto-updater-error', errorHandler)
}

/** Subscribes to auto updater checking for update events originating from the
 * main process */
export function onAutoUpdaterCheckingForUpdate(eventHandler: () => void) {
  ipcRenderer.on('auto-updater-checking-for-update', eventHandler)
}

/** Subscribes to auto updater update available events originating from the
 * main process */
export function onAutoUpdaterUpdateAvailable(eventHandler: () => void) {
  ipcRenderer.on('auto-updater-update-available', eventHandler)
}

/** Subscribes to auto updater update not available events originating from the
 * main process */
export function onAutoUpdaterUpdateNotAvailable(eventHandler: () => void) {
  ipcRenderer.on('auto-updater-update-not-available', eventHandler)
}

/** Subscribes to auto updater update downloaded events originating from the
 * main process */
export function onAutoUpdaterUpdateDownloaded(eventHandler: () => void) {
  ipcRenderer.on('auto-updater-update-downloaded', eventHandler)
}

/** Subscribes to the native theme updated event originating from the main process */
export function onNativeThemeUpdated(eventHandler: () => void) {
  ipcRenderer.on('native-theme-updated', eventHandler)
}

/** Subscribes to the "show installing update dialog" event originating from the
 * main process */
export function onShowInstallingUpdate(eventHandler: () => void) {
  ipcRenderer.on('show-installing-update', eventHandler)
}

/** Tell the main process to set the native theme source */
export const setNativeThemeSource = sendProxy('set-native-theme-source', 1)

/** Tell the main process to obtain wether the native theme uses dark colors */
export const shouldUseDarkColors = invokeProxy('should-use-dark-colors', 0)

/** Tell the main process to minimize the window */
export const minimizeWindow = sendProxy('minimize-window', 0)

/** Tell the main process to maximize the window */
export const maximizeWindow = sendProxy('maximize-window', 0)

/** Tell the main process to unmaximize the window */
export const restoreWindow = sendProxy('unmaximize-window', 0)

/** Tell the main process to close the window */
export const closeWindow = sendProxy('close-window', 0)

/** Tell the main process to get whether the window is maximized */
export const isWindowMaximized = invokeProxy('is-window-maximized', 0)

/** Tell the main process to get the users system preference for app action on
 * double click */
export const getAppleActionOnDoubleClick = invokeProxy(
  'get-apple-action-on-double-click',
  0
)

/**
 * Show the OS-provided certificate trust dialog for the certificate, using the
 * given message.
 */
export const showCertificateTrustDialog = sendProxy(
  'show-certificate-trust-dialog',
  2
)

/**
 * Tell the main process to obtain the applications path for given path type
 */
export const getProfileLocation = invokeProxy('get-profile-location', 0)
export const setProfileLocation = invokeProxy('set-profile-location', 3)
export const cancelProfileLocation = invokeProxy('cancel-profile-location', 0)
export const getPath = invokeProxy('get-path', 1)

/**
 * Tell the main process to obtain the applications architecture
 */
export const getAppArchitecture = invokeProxy('get-app-architecture', 0)

/**
 * Tell the main process to obtain the application's app path
 */
export const getAppPathProxy = invokeProxy('get-app-path', 0)

/**
 * Tell the main process to obtain whether the app is running under a rosetta
 * translation
 */
export const isRunningUnderARM64Translation = invokeProxy(
  'is-running-under-arm64-translation',
  0
)

/**
 * Tell the main process that the user cancelled quitting.
 *
 * This event is sent synchronously to avoid any races with subsequent calls
 * that would tell the app to quit.
 */
export function sendCancelQuittingSync() {
  // eslint-disable-next-line no-sync
  ipcRenderer.sendSync('cancel-quitting')
}

/**
 * Tell the main process to move the application to the application folder
 */
export const moveToApplicationsFolder = invokeProxy(
  'move-to-applications-folder',
  0
)

/**
 * Ask the main-process to send over a copy of the application menu.
 * The response will be send as a separate event with the name 'app-menu' and
 * will be received by the dispatcher.
 */
export const getAppMenu = sendProxy('get-app-menu', 0)

export const invokeContextualMenu = invokeProxy('show-contextual-menu', 2)

/** Update the menu item labels with the user's preferred apps. */
export const updatePreferredAppMenuItemLabels = sendProxy(
  'update-preferred-app-menu-item-labels',
  1
)

function getIpcFriendlyError(error: Error) {
  return {
    message: error.message || `${error}`,
    name: error.name || `${error.name}`,
    stack: error.stack || undefined,
  }
}

export const _reportUncaughtException = sendProxy('uncaught-exception', 1)

export function reportUncaughtException(error: Error) {
  _reportUncaughtException(getIpcFriendlyError(error))
}

const _sendErrorReport = sendProxy('send-error-report', 3)

export function sendErrorReport(
  error: Error,
  extra: Record<string, string>,
  nonFatal: boolean
) {
  _sendErrorReport(getIpcFriendlyError(error), extra, nonFatal)
}

export const updateAccounts = sendProxy('update-accounts', 1)

/** Tells the main process to resolve the proxy for a given url */
export const resolveProxy = invokeProxy('resolve-proxy', 1)

/**
 * Tell the main process to obtain whether the Desktop application is in the
 * application folder
 *
 * Note: will return null when not running on darwin
 */
export const isInApplicationFolder = invokeProxy('is-in-application-folder', 0)

/**
 * Tell the main process to show save dialog
 */
const nativeSaveDialog = invokeProxy('show-save-dialog', 1)

export function showSaveDialog(options: Electron.SaveDialogOptions) {
  const folder = localStorage.getItem(saveFolderKey)
  const name = options.defaultPath
  if (folder && Path.isAbsolute(folder) && (!name || Path.basename(name) === name)) {
    return nativeSaveDialog({ ...options, defaultPath: Path.join(folder, name || '') })
  }
  return nativeSaveDialog(options)
}

/**
 * Tell the main process to show open dialog
 */
export const showOpenDialog = invokeProxy('show-open-dialog', 1)
export const showOpenDialogMultiple = invokeProxy(
  'show-open-dialog-multiple',
  1
)

/** Bounded byte-signature inspection for a user-selected converter source. */
export const inspectFileConverterSource = invokeProxy(
  'file-converter-inspect-source',
  1
)

/** Privileged free-space preflight for a user-selected converter destination. */
export const preflightFileConverterStorage = invokeProxy(
  'file-converter-preflight-storage',
  2
)

export const listExtensions = invokeProxy('extensions-list', 0)
export const setExtensionEnabled = invokeProxy('extensions-set-enabled', 2)
export const grantExtensionConsent = invokeProxy('extensions-grant-consent', 1)
export const revokeExtensionConsent = invokeProxy(
  'extensions-revoke-consent',
  1
)
export const runExtension = invokeProxy('extensions-run', 2)
export const openExtensionsFolder = invokeProxy('extensions-open-folder', 0)

export const listMinecraftServers = invokeProxy('minecraft-list', 0)
export const saveMinecraftServer = invokeProxy('minecraft-save', 2)
export const removeMinecraftServer = invokeProxy('minecraft-remove', 1)
export const acceptMinecraftEula = invokeProxy('minecraft-accept-eula', 1)
export const startMinecraftServer = invokeProxy('minecraft-start', 1)
export const stopMinecraftServer = invokeProxy('minecraft-stop', 1)
export const sendMinecraftCommand = invokeProxy('minecraft-command', 2)
export const readMinecraftConsole = invokeProxy('minecraft-console', 2)
export const openMinecraftServerFolder = invokeProxy('minecraft-open-folder', 1)

export const readMinecraftSettings = invokeProxy('minecraft-settings', 1)
export const setMinecraftSetting = invokeProxy('minecraft-set-setting', 3)
export const listMinecraftBackups = invokeProxy('minecraft-backups', 1)
export const backUpMinecraftWorld = invokeProxy('minecraft-backup', 1)
export const restoreMinecraftBackup = invokeProxy('minecraft-restore', 2)
export const listMinecraftAddOns = invokeProxy('minecraft-addons', 1)

export const listMinecraftSchedules = invokeProxy('minecraft-schedules', 1)
export const addMinecraftSchedule = invokeProxy('minecraft-add-schedule', 1)
export const removeMinecraftSchedule = invokeProxy(
  'minecraft-remove-schedule',
  1
)
export const readMinecraftCurrentWorld = invokeProxy(
  'minecraft-current-world',
  1
)
export const readGenerationCatalog = invokeProxy('minecraft-generation-catalog', 1)
export const generateMinecraftWorld = invokeProxy('minecraft-generate-world', 2)
export const readWorldGeneration = invokeProxy('minecraft-generation-status', 1)
export const cancelWorldGeneration = invokeProxy('minecraft-generation-cancel', 1)
export const createMinecraftWorld = invokeProxy('minecraft-new-world', 2)

export const getWebPanelStatus = invokeProxy('web-panel-status', 0)
export const startWebPanel = invokeProxy('web-panel-start', 0)
export const stopWebPanel = invokeProxy('web-panel-stop', 0)
export const startWebPanelTunnel = invokeProxy('web-panel-start-tunnel', 0)
export const stopWebPanelTunnel = invokeProxy('web-panel-stop-tunnel', 0)
export const setWebPanelWebhook = invokeProxy('web-panel-set-webhook', 1)
export const setWebPanelOptions = invokeProxy('web-panel-set-options', 1)
export const newWebPanelPairingCode = invokeProxy('web-panel-new-code', 0)
export const revokeWebPanelDevice = invokeProxy('web-panel-revoke', 1)
export const sendWebPanelLinkNow = invokeProxy('web-panel-send-now', 0)

/** Expand dropped files and folders into the regular files to convert. */
export const expandFileConverterDrop = invokeProxy(
  'file-converter-expand-drop',
  2
)

/** Encode or decode one file as Base64 text beside its original. */
export const convertFileConverterBinaryEncoding = invokeProxy(
  'file-converter-convert-binary-encoding',
  1
)

/** Tell the main process read/save the user GUID from/to file */
export const saveGUID = invokeProxy('save-guid', 1)
export const getGUID = invokeProxy('get-guid', 0)

/** Tell the main process to show a notification */
export const showNotification = invokeProxy('show-notification', 3)

/** Tell the main process to obtain the app's permission to display notifications */
export const getNotificationsPermission = invokeProxy(
  'get-notifications-permission',
  0
)

/** Tell the main process to request the app's permission to display notifications */
export const requestNotificationsPermission = invokeProxy(
  'request-notifications-permission',
  0
)

/** Tell the main process to (un)install the CLI on Windows */
export const installWindowsCLI = sendProxy('install-windows-cli', 0)
export const uninstallWindowsCLI = sendProxy('uninstall-windows-cli', 0)

/** Hand a resolved Build & Run plan to the main-process runner. */
export const startBuildRun = invokeProxy('start-build-run', 1)

/** Request cancellation of an in-flight Build & Run. */
export const cancelBuildRun = invokeProxy('cancel-build-run', 1)

/** Ask the main process to run a notification automation's webhook action. */
export const runNotificationAutomationWebhook = invokeProxy(
  'notification-automation-run-webhook',
  1
)

/** Ask the main process to run a notification automation's command action. */
export const runNotificationAutomationCommand = invokeProxy(
  'notification-automation-run-command',
  1
)

/** Subscribe to streamed Build & Run log lines pushed from the main process. */
export function onBuildRunLog(
  handler: (event: Electron.IpcRendererEvent, log: IBuildRunLogEvent) => void
) {
  ipcRenderer.on('build-run-log', handler)
}

/** Subscribe to Build & Run phase transitions pushed from the main process. */
export function onBuildRunState(
  handler: (
    event: Electron.IpcRendererEvent,
    state: IBuildRunStateEvent
  ) => void
) {
  ipcRenderer.on('build-run-state', handler)
}

/** Probe the host for the Local Actions runner toolchain (act + Docker). */
export const detectActionsLocalTools = invokeProxy(
  'detect-actions-local-tools',
  0
)

/**
 * Download and install `act` into the app's own data directory, resolving to a
 * fresh availability probe so the caller never has to re-detect afterwards.
 */
export const installActionsLocalAct = invokeProxy(
  'install-actions-local-act',
  0
)

/** List and parse the workflows under a repository's `.github/workflows`. */
export const listActionsWorkflows = invokeProxy('list-actions-workflows', 1)

/** Hand a resolved local-run plan to the main-process Actions runner. */
export const startActionsLocalRun = invokeProxy('start-actions-local-run', 1)

/** Request cancellation of an in-flight local Actions run. */
export const cancelActionsLocalRun = invokeProxy('cancel-actions-local-run', 1)

/**
 * Subscribe to streamed local-run log lines pushed from the main process.
 * Returns a disposer that removes the listener (dialogs mount/unmount, so they
 * must not leak a subscription per open).
 */
export function onActionsLocalRunLog(
  handler: (
    event: Electron.IpcRendererEvent,
    log: IActionsLocalRunLogEvent
  ) => void
): () => void {
  ipcRenderer.on('actions-local-run-log', handler)
  return () => ipcRenderer.removeListener('actions-local-run-log', handler)
}

/**
 * Subscribe to local-run phase transitions pushed from the main process.
 * Returns a disposer that removes the listener.
 */
export function onActionsLocalRunState(
  handler: (
    event: Electron.IpcRendererEvent,
    state: IActionsLocalRunStateEvent
  ) => void
): () => void {
  ipcRenderer.on('actions-local-run-state', handler)
  return () => ipcRenderer.removeListener('actions-local-run-state', handler)
}

/** Probe the host for a usable opencode install (installed? authed?). */
export const detectOpencode = invokeProxy('opencode-detect', 0)

/** Install the opencode CLI; output streams on the `opencode-log` channel. */
export const installOpencode = invokeProxy('opencode-install', 1)

/** Launch `opencode run` to fix a failed build; output streams on `opencode-log`. */
export const runOpencodeFix = invokeProxy('opencode-run-fix', 1)

/** Launch `opencode run` with a user-authored prompt; streams on `opencode-log`. */
export const runOpencodePrompt = invokeProxy('opencode-run-prompt', 1)

/** Request cancellation of the opencode operation with this id. */
export const cancelOpencode = invokeProxy('opencode-cancel', 1)

/** Subscribe to streamed opencode log lines pushed from the main process. */
export function onOpencodeLog(
  handler: (event: Electron.IpcRendererEvent, log: IOpencodeLogEvent) => void
): () => void {
  ipcRenderer.on('opencode-log', handler)
  return () => ipcRenderer.removeListener('opencode-log', handler)
}

/** Probe the installed Codex CLI with shell-free version/login-status calls. */
export const detectCodex = invokeProxy('codex-detect', 0)

/** Install the official Codex npm package; output streams on `codex-log`. */
export const installCodex = invokeProxy('codex-install', 1)

/** Launch bounded Codex exec stdin for a failure; output uses `codex-log`. */
export const runCodexFix = invokeProxy('codex-run-fix', 1)

/** Launch Codex exec with a bounded free-form stdin prompt. */
export const runCodexPrompt = invokeProxy('codex-run-prompt', 1)

/** Cancel one Codex process tree. */
export const cancelCodex = invokeProxy('codex-cancel', 1)

/** Run a reviewed Agent setup list in its newly created Git worktree. */
export const runAgentSetupCommands = invokeProxy('run-agent-setup-commands', 1)

/** Main-process-confirmed status; credentials and Discord bridge state stay private. */
export const getStatusHubStatus = invokeProxy('get-status-hub-status', 0)
export const getStatusHubConfiguration = invokeProxy(
  'get-status-hub-configuration',
  0
)
export const setStatusHubConfiguration = invokeProxy(
  'set-status-hub-configuration',
  1
)
export const clearStatusHubAuthorization = invokeProxy(
  'clear-status-hub-authorization',
  0
)
export const publishStatusHubSession = invokeProxy(
  'publish-status-hub-session',
  1
)
export const pollStatusHubReplies = invokeProxy('poll-status-hub-replies', 2)

/** Cancel only the setup operation owned by this renderer. */
export const cancelAgentSetupCommands = invokeProxy(
  'cancel-agent-setup-commands',
  1
)

/** Subscribe to bounded Codex stdout/stderr lines. */
export function onCodexLog(
  handler: (event: Electron.IpcRendererEvent, log: ICodexLogEvent) => void
): () => void {
  ipcRenderer.on('codex-log', handler)
  return () => ipcRenderer.removeListener('codex-log', handler)
}

/** Query tool availability without exposing a command catalog to the UI. */
export const getCLIWorkbenchRuntime = invokeProxy(
  'get-cli-workbench-runtime',
  0
)

/** Start a validated named operation; the main process owns its argv. */
export const startCLICommand = invokeProxy('start-cli-command', 1)

/** Cancel the exact workbench run owned by this renderer. */
export const cancelCLICommand = invokeProxy('cancel-cli-command', 1)

export function onCLICommandOutput(
  handler: (
    event: Electron.IpcRendererEvent,
    output: ICLICommandOutputEvent
  ) => void
): () => void {
  ipcRenderer.on('cli-command-output', handler)
  return () => ipcRenderer.removeListener('cli-command-output', handler)
}

export function onCLICommandState(
  handler: (
    event: Electron.IpcRendererEvent,
    state: ICLICommandStateEvent
  ) => void
): () => void {
  ipcRenderer.on('cli-command-state', handler)
  return () => ipcRenderer.removeListener('cli-command-state', handler)
}
