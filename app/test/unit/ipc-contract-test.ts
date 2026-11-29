import { describe, it } from 'node:test'
import assert from 'node:assert'
import {
  RequestChannels,
  RequestResponseChannels,
} from '../../src/lib/ipc-shared'

/**
 * These tests verify the IPC channel contract — the set of channels that
 * the renderer and main processes use to communicate. The curated runtime
 * lists below are compile-time checked to ensure they enumerate every
 * channel in the corresponding type exactly once.
 */
describe('IPC channel contract', () => {
  type AssertExactUnion<TExpected, TActual> = [
    Exclude<TExpected, TActual>,
    Exclude<TActual, TExpected>
  ] extends [never, never]
    ? true
    : never

  const expectedRequestChannels = [
    'restart-for-profile',
    'open-quicktype-studio',
    'cancel-actions-artifact-provenance',
    'release-actions-artifact-provenance-credential-lease',
    'invalidate-actions-artifact-provenance-credential-lease-generation',
    'cancel-actions-artifact-subject-operation',
    'release-actions-artifact-download',
    'cancel-actions-transfer',
    'actions-transfer-progress',
    'cancel-github-release-transfer',
    'github-release-transfer-progress',
    'agent-command',
    'agent-command-result',
    'agent-server-status',
    'self-hosted-server-provisioning-progress',
    'self-hosted-runner-progress',
    'select-all-window-contents',
    'dialog-did-open',
    'update-menu-state',
    'renderer-ready',
    'execute-menu-item-by-id',
    'show-certificate-trust-dialog',
    'get-app-menu',
    'update-preferred-app-menu-item-labels',
    'uncaught-exception',
    'send-error-report',
    'unsafe-open-directory',
    'menu-event',
    'log',
    'set-verbose-logging',
    'cancel-quitting',
    'crash-ready',
    'crash-quit',
    'window-state-changed',
    'error',
    'zoom-factor-changed',
    'window-content-size-changed',
    'app-menu',
    'launch-timing-stats',
    'url-action',
    'cli-action',
    'certificate-error',
    'focus',
    'blur',
    'update-accounts',
    'accounts-changed',
    'contained-background-failure',
    'browser-external-open-failed',
    'quit-and-install-updates',
    'quit-app',
    'open-repository-in-new-window',
    'set-window-title',
    'set-window-repository-state',
    'minimize-window',
    'maximize-window',
    'unmaximize-window',
    'close-window',
    'prepare-window-close',
    'window-close-prepared',
    'cancel-window-close-preparation',
    'auto-updater-error',
    'auto-updater-checking-for-update',
    'auto-updater-update-available',
    'auto-updater-update-not-available',
    'auto-updater-update-downloaded',
    'native-theme-updated',
    'set-native-theme-source',
    'update-window-background-color',
    'focus-window',
    'notification-event',
    'set-window-zoom-factor',
    'show-installing-update',
    'install-windows-cli',
    'uninstall-windows-cli',
    'quick-action-request',
    'quick-action-ready',
    'quick-action-close',
    'quick-action-open-in-app',
    'quick-action-opened',
    'set-browser-open-mode',
    'internal-browser-ready',
    'internal-browser-command',
    'internal-browser-content-bounds',
    'internal-browser-state',
    'internal-browser-find',
    'internal-browser-page-text',
    'internal-browser-oauth-result',
    'build-run-log',
    'build-run-state',
    'actions-local-run-log',
    'actions-local-run-state',
    'opencode-log',
    'codex-log',
    'cli-command-output',
    'cli-command-state',
    'browser-extension-download-progress',
  ] as const

  const expectedResponseChannels = [
    'unlock-ladder-start',
    'unlock-ladder-record-mole-hit',
    'unlock-ladder-issue',
    'unlock-ladder-submit',
    'get-status-hub-status',
    'get-status-hub-configuration',
    'set-status-hub-configuration',
    'clear-status-hub-authorization',
    'publish-status-hub-session',
    'poll-status-hub-replies',
    'fetch-scheduled-settings',
    'fetch-home-assistant-state',
    'set-home-assistant-token',
    'acquire-profile-repository-lock',
    'release-profile-repository-lock',
    'start-window-close-preparation',
    'cleanup-cheap-lfs-payload-credentials',
    'register-actions-artifact-provenance-credential-lease',
    'verify-actions-artifact-provenance',
    'inspect-actions-artifact-subjects',
    'prepare-actions-artifact-subject',
    'download-actions-artifact',
    'fetch-actions-job-log',
    'download-release-asset',
    'upload-release-asset',
    'silent-install-release-asset',
    'get-agent-server-status',
    'set-agent-server-enabled',
    'initialize-agent-server',
    'regenerate-agent-server-token',
    'configure-agent-server',
    'regenerate-agent-server-pairing',
    'revoke-agent-server-device',
    'set-agent-server-gateway-url',
    'set-agent-server-remote-site-url',
    'get-self-hosted-server-status',
    'provision-self-hosted-server',
    'cancel-self-hosted-server-provisioning',
    'get-self-hosted-runner-status',
    'preflight-self-hosted-runner',
    'setup-self-hosted-runner',
    'cancel-self-hosted-runner-operation',
    'start-self-hosted-runner',
    'stop-self-hosted-runner',
    'remove-self-hosted-runner',
    'get-windows-context-menu-state',
    'set-windows-context-menu-entry',
    'set-modern-context-menu-installed',
    'get-path',
    'get-app-architecture',
    'get-app-path',
    'get-exec-path',
    'is-running-under-arm64-translation',
    'move-to-trash',
    'force-delete-directory',
    'show-item-in-folder',
    'show-contextual-menu',
    'is-window-focused',
    'open-external',
    'is-in-application-folder',
    'move-to-applications-folder',
    'check-for-updates',
    'get-current-window-state',
    'get-current-window-zoom-factor',
    'resolve-proxy',
    'show-save-dialog',
    'get-profile-location',
    'set-profile-location',
    'cancel-profile-location',
    'show-open-dialog',
    'show-open-dialog-multiple',
    'file-converter-inspect-source',
    'file-converter-preflight-storage',
    'file-converter-expand-drop',
    'extensions-list',
    'extensions-set-enabled',
    'extensions-grant-consent',
    'extensions-revoke-consent',
    'extensions-run',
    'extensions-open-folder',
    'minecraft-list',
    'minecraft-save',
    'minecraft-remove',
    'minecraft-accept-eula',
    'minecraft-start',
    'minecraft-stop',
    'minecraft-command',
    'minecraft-console',
    'minecraft-open-folder',
    'minecraft-settings',
    'minecraft-set-setting',
    'minecraft-backups',
    'minecraft-backup',
    'minecraft-restore',
    'minecraft-addons',
    'minecraft-schedules',
    'minecraft-add-schedule',
    'minecraft-remove-schedule',
    'minecraft-current-world',
    'minecraft-new-world',
    'minecraft-generation-catalog',
    'minecraft-generation-status',
    'minecraft-generation-cancel',
    'minecraft-generate-world',
    'web-panel-status',
    'web-panel-start',
    'web-panel-stop',
    'web-panel-start-tunnel',
    'web-panel-stop-tunnel',
    'web-panel-set-webhook',
    'web-panel-set-options',
    'web-panel-new-code',
    'web-panel-revoke',
    'web-panel-send-now',
    'file-converter-convert-binary-encoding',
    'is-window-maximized',
    'get-apple-action-on-double-click',
    'should-use-dark-colors',
    'save-guid',
    'get-guid',
    'show-notification',
    'get-notifications-permission',
    'request-notifications-permission',
    'start-build-run',
    'cancel-build-run',
    'detect-actions-local-tools',
    'install-actions-local-act',
    'list-actions-workflows',
    'start-actions-local-run',
    'cancel-actions-local-run',
    'notification-automation-run-webhook',
    'notification-automation-run-command',
    'opencode-detect',
    'opencode-install',
    'opencode-run-fix',
    'opencode-run-prompt',
    'opencode-cancel',
    'codex-detect',
    'codex-install',
    'codex-run-fix',
    'codex-run-prompt',
    'codex-cancel',
    'run-agent-setup-commands',
    'cancel-agent-setup-commands',
    'get-cli-workbench-runtime',
    'start-cli-command',
    'cancel-cli-command',
    'browser-extension-download-confirm',
    'browser-extension-download-cancel',
    'browser-extension-download-pause',
    'browser-extension-download-resume',
    'browser-extension-download-accept-native-frame',
  ] as const

  describe('RequestChannels', () => {
    it('lists every request channel exactly once', () => {
      const isValid: ReadonlyArray<keyof RequestChannels> =
        expectedRequestChannels
      const isExhaustive: AssertExactUnion<
        keyof RequestChannels,
        typeof expectedRequestChannels[number]
      > = true

      assert.equal(isValid.length, expectedRequestChannels.length)
      assert.equal(isExhaustive, true)
    })

    it('includes critical lifecycle channels', () => {
      const critical: ReadonlyArray<keyof RequestChannels> = [
        'renderer-ready',
        'uncaught-exception',
        'prepare-window-close',
        'window-close-prepared',
        'cancel-window-close-preparation',
        'browser-external-open-failed',
        'log',
        'error',
      ]
      for (const channel of critical) {
        assert.ok(
          expectedRequestChannels.includes(channel),
          `Missing critical channel: ${channel}`
        )
      }
    })

    it('keeps external-browser failure reports detail-free', () => {
      const noPayload: Parameters<
        RequestChannels['browser-external-open-failed']
      > = []

      assert.deepEqual(noPayload, [])
    })
  })

  describe('RequestResponseChannels', () => {
    it('lists every request-response channel exactly once', () => {
      const isValid: ReadonlyArray<keyof RequestResponseChannels> =
        expectedResponseChannels
      const isExhaustive: AssertExactUnion<
        keyof RequestResponseChannels,
        typeof expectedResponseChannels[number]
      > = true

      assert.equal(isValid.length, expectedResponseChannels.length)
      assert.equal(isExhaustive, true)
    })

    it('includes critical request-response channels', () => {
      const critical: ReadonlyArray<keyof RequestResponseChannels> = [
        'acquire-profile-repository-lock',
        'release-profile-repository-lock',
        'start-window-close-preparation',
        'get-path',
        'open-external',
        'show-save-dialog',
    'get-profile-location',
    'set-profile-location',
    'cancel-profile-location',
        'show-open-dialog',
        'show-open-dialog-multiple',
        'should-use-dark-colors',
      ]
      for (const channel of critical) {
        assert.ok(
          expectedResponseChannels.includes(channel),
          `Missing critical channel: ${channel}`
        )
      }
    })

    it('keeps raw executables and argv out of the CLI operation request', () => {
      type StartRequest = Parameters<
        RequestResponseChannels['start-cli-command']
      >[0]
      type RawFields = Extract<keyof StartRequest, 'tool' | 'args' | 'cwd'>
      const hasNoRawFields: RawFields extends never ? true : never = true

      assert.equal(hasNoRawFields, true)
    })

    it('keeps setup execution free of command lines, shells, env, and cwd overrides', () => {
      type SetupRequest = Parameters<
        RequestResponseChannels['run-agent-setup-commands']
      >[0]
      type UnsafeFields = Extract<
        keyof SetupRequest,
        'commandLine' | 'shell' | 'env' | 'cwd'
      >
      const hasNoUnsafeFields: UnsafeFields extends never ? true : never = true
      type MissingIdentityFields = Exclude<
        'repositoryPath' | 'branchName',
        keyof SetupRequest
      >
      const bindsRepositoryAndBranch: MissingIdentityFields extends never
        ? true
        : never = true

      assert.equal(hasNoUnsafeFields, true)
      assert.equal(bindsRepositoryAndBranch, true)
    })
  })
})
