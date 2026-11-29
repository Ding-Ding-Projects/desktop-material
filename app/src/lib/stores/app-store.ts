import * as Path from 'path'
import { constants as FsConstants } from 'fs'
import { retryableRemoteOperation } from '../unreachable-remote'
import {
  copyFile,
  lstat,
  mkdtemp,
  readFile,
  rm,
  unlink,
  writeFile,
} from 'fs/promises'
import { tmpdir } from 'os'
import { renameWithRetry } from '../rename-with-retry'
import {
  AccountsStore,
  BatchCloneStore,
  selectRegisteredBatchClonePaths,
  CloningRepositoriesStore,
  CopilotStore,
  GitHubUserStore,
  GitStore,
  IssuesStore,
  PullRequestCoordinator,
  RepositoriesStore,
  SignInResult,
  SignInStore,
  UpstreamRemoteName,
} from '.'
import type {
  CopilotFeature,
  CopilotModelSelections,
  CopilotModelsByAccount,
  CopilotQuotaSnapshots,
  CopilotQuotaSnapshotsByAccount,
  CopilotQuotaStatesByAccount,
} from './copilot-store'
import {
  CommitMessageGenerationCancelledError,
  getCopilotAccountCacheKey,
  getConflictResolutionAIProviderBinding,
  isCopilotAccountEligible,
  readCopilotModelSelectionsByAccount,
  writeCopilotModelSelectionsByAccount,
  migrateCopilotModelSelectionsStorage,
} from './copilot-store'
import { FileBatchCloneStagingManager } from './batch-clone-staging'
import {
  getGitHubReleasesAccount,
  getGitHubReleasesAvailability,
  getGitHubReleasesReadAccount,
  GitHubReleasesError,
  GitHubReleasesStore,
} from './github-releases-store'
import {
  GitLabMergeRequestAvailability,
  GitLabMergeRequestStore,
  IGitLabMergeRequestMutationReview,
} from './gitlab-merge-request-store'
import { ICheapLfsAnnotatablePin } from '../cheap-lfs/asset-version'
import {
  annotateCheapLfsPinnedAssets,
  autoPinLargeFilesForCommit,
  cheapLfsAnnotatablePins,
  cheapLfsRetainedPins,
  createCheapLfsMaterializeCache,
  defaultCheapLfsFileSystem,
  discardCheapLfsRetainedPins,
  getCheapLfsReleaseLaneTag,
  ICheapLfsAutoPinFailure,
  ICheapLfsAutoPinProgress,
  ICheapLfsAutoPinnedFile,
  ICheapLfsBatchProgress,
  ICheapLfsBatchMaterializeResult,
  ICheapLfsManagedPointerEntry,
  ICheapLfsMaterializeResult,
  ICheapLfsMaterializeTransferProgress,
  ICheapLfsPinOptions,
  ICheapLfsPinResult,
  ICheapLfsRetainedPin,
  ICheapLfsWorkingTreePinFailure,
  ICheapLfsWorkingTreePinFile,
  ICheapLfsWorkingTreePinResult,
  ensureCheapLfsPathIsNotOwnedArtifact,
  isCheapLfsPayloadProvenStored,
  CheapLfsPinStage,
  listAllCheapLfsPointers,
  listAllCheapLfsPointersAtHead,
  materializeCheapLfsPointers,
  materializePointer,
  pinFileToRelease,
  restoreCheapLfsPinnedPayloads,
  sanitizeCheapLfsFailureReason,
  selectCheapLfsAutoPinTargets,
  shouldAutoPinLargeFilesOnCommit,
} from '../cheap-lfs/operations'
import {
  CheapLfsRestoreLookAheadThresholdPercent,
  CheapLfsRestoreProvider,
  ICheapLfsRestoreLaneProgress,
  ICheapLfsRestoreProgress,
} from '../cheap-lfs/restore-progress'
import { ensureCheapLfsCloneHelperBundle } from '../cheap-lfs/clone-helper'
import {
  readCheapLfsCloneManifestEvidence,
  validateCheapLfsCloneSelection,
} from '../cheap-lfs/clone-selection-validation'
import { cheapLfsPinFailureReasonText } from '../cheap-lfs/failure-reason'
import {
  buildCheapLfsFirstPublishAbort,
  CheapLfsBootstrapCommitMessage,
  cheapLfsFirstPublishBlocksUpload,
  cheapLfsFirstPublishNeedsBootstrapCommit,
  cheapLfsFirstPublishReasonKey,
  decideCheapLfsFirstPublish,
  ICheapLfsFirstPublishFailure,
  ICheapLfsPublicationState,
  ICheapLfsReleaseAnchorOutcome,
  isCheapLfsFirstPublishProven,
} from '../cheap-lfs/first-publish'
import {
  ICheapLfsReleaseReview,
  takeCheapLfsReleaseReview,
} from '../cheap-lfs/release-review'
import {
  buildCheapLfsInventoryKey,
  CheapLfsInventoryCache,
  CheapLfsInventoryChangedPathCap,
  ICheapLfsInventoryChangeSignal,
} from '../cheap-lfs/inventory-cache'
import {
  getCheapLfsReleaseUploadURL,
  manualPinFilesToRelease,
} from '../cheap-lfs/manual-upload'
import {
  ICheapLfsOciMutationResult,
  ICheapLfsOciOperationProgress,
  ICheapLfsOciPinTarget,
  materializeCheapLfsOciFile,
  pinCheapLfsFilesToOci,
  removeCheapLfsOciFile,
} from '../cheap-lfs/oci-operations'
import { withCheapLfsOciRuntimeForRepository } from '../cheap-lfs/oci-app-runtime'
import {
  clearCheapLfsRegistryCredentials,
  resolveCheapLfsDockerHubCredentials,
} from '../cheap-lfs/oci-registry-runtime'
import {
  CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
  cheapLfsWorkflowSnapshotsMatch,
  cheapLfsCloudCompressionUsesInRepoWorkflow,
  ensureCheapLfsCloudCompressionWorkflow,
  ICheapLfsWorkflowSnapshot,
  IEnsureCheapLfsCloudCompressionResult,
  inspectCheapLfsCloudCompressionWorkflow,
  removeCheapLfsCloudCompressionWorkflow,
  restoreCheapLfsCloudCompressionWorkflowSnapshot,
} from '../cheap-lfs/cloud-compression'
import {
  CheapLfsEncryptedBuilderPreparation,
  cheapLfsPrivateIdentityFromRepository,
  prepareCheapLfsEncryptedBuilder,
} from '../cheap-lfs/encrypted-builder'
import {
  claimInFlight,
  EmptyInFlightGuard,
  InFlightGuardState,
  releaseInFlight,
} from '../cheap-lfs/in-flight-guard'
import {
  CheapLfsWorkflowInstallCommitMessage,
  cheapLfsWorkflowNoticeDedupeKey,
  cheapLfsWorkflowPublishIsBlocked,
  cheapLfsWorkflowPublishReasonKey,
  cheapLfsWorkflowPushFailureKey,
  cheapLfsEncryptedBuilderBlockerKey,
  classifyCheapLfsWorkflowPushFailure,
  decideCheapLfsWorkflowInstall,
  decideCheapLfsWorkflowPublish,
  ICheapLfsWorkflowPublicationState,
  CheapLfsWorkflowPublishDecision,
} from '../cheap-lfs/workflow-auto-install'
import {
  ICheapLfsStorageRecommendation,
  recommendCheapLfsStorage,
} from '../cheap-lfs/storage-recommendation'
import { ensureCheapLfsScratchHygiene } from '../cheap-lfs/scratch-storage'
import {
  acquireCheapLfsOperationPassword,
  cleanupLegacyCheapLfsPayloadPasswords,
  forgetSavedCheapLfsPayloadPassword,
  ICheapLfsOperationPassword,
  readSavedCheapLfsPayloadPassword,
  saveCheapLfsPayloadPassword,
} from '../cheap-lfs/payload-encryption-credentials'
import {
  buildCheapLfsUnattendedEncryptionSkip,
  decideCheapLfsUnattendedEncryption,
  ICheapLfsUnattendedSkipTarget,
} from '../cheap-lfs/unattended-encryption'
import {
  ICheapLfsPointer,
  cheapLfsTrackedPathsForCommit,
  isEncryptedCheapLfsPointer,
  validateCheapLfsTrackedPath,
} from '../cheap-lfs/pointer'
import { isOnlyCheapLfsAuthenticationError } from '../cheap-lfs/payload-encryption'
import {
  CheapLfsCommitKeyError,
  ICheapLfsRequiredCommitFile,
  resolveCheapLfsCommitKeyRequirement,
} from '../cheap-lfs/commit-key'
import { CheapLfsPinThresholdBytes } from '../large-files'
import {
  AutomaticCommitPushBatchByteLimit,
  AutomaticCommitPushBatchGitMaintenanceArgs,
  assertAutomaticCommitPushBatchSafety,
  computeCommitBatchProgress,
  CommitPushBatchError,
  executeCommitPushBatches,
  ICommitPushBatch,
  measureWorkingTreeBatchFiles,
  splitCommitPushBatchesWithFirstBatchFiles,
} from '../commit-push-batching'
import { IGitHubRelease } from '../github-releases'
import { IGitHubReleaseTransferProgressEvent } from '../github-release-transfer'
import {
  IBYOKProvider,
  loadBYOKProviders,
  saveBYOKProviders,
  setBYOKSecret,
  deleteBYOKSecret,
  getBYOKSecret,
  parseModelKey,
} from '../copilot/byok'
import { getConflictResolutionModelDisplay } from '../copilot/conflict-resolution-model'
import type {
  CopilotModelRequest,
  CopilotProviderConfig,
} from './copilot-store'
import { Account, getAccountKey, isDotComAccount } from '../../models/account'
import { AppMenu, IMenu } from '../../models/app-menu'
import { setMenuAccelerators } from '../menu-accelerators'
import { Author } from '../../models/author'
import { Branch, BranchType, IAheadBehind } from '../../models/branch'
import { BranchesTab } from '../../models/branches-tab'
import {
  BranchSortOrder,
  DefaultBranchSortOrder,
} from '../../models/branch-sort-order'
import {
  IAppearanceCustomization,
  IRepositoryAppearanceOverrides,
  normalizeAppearanceCustomization,
} from '../../models/appearance-customization'
import {
  IScheduledSettingsConfig,
  IScheduledSettingsValue,
  ScheduledTheme,
} from '../../models/scheduled-settings'
import { CloneRepositoryTab } from '../../models/clone-repository-tab'
import type { CloneOptions } from '../../models/clone-options'
import type { ICheapLfsCloneSelection } from '../../models/cheap-lfs-clone-selection'
import { CloningRepository } from '../../models/cloning-repository'
import {
  getPreferAbsoluteDates,
  setPreferAbsoluteDates,
} from '../../models/formatting-preferences'
import {
  Commit,
  ICommitContext,
  CommitOneLine,
  shortenSHA,
} from '../../models/commit'
import {
  DiffSelection,
  DiffSelectionType,
  DiffType,
  ImageDiffType,
  ITextDiff,
} from '../../models/diff'
import { FetchType } from '../../models/fetch'
import {
  GitHubRepository,
  hasWritePermission,
} from '../../models/github-repository'
import {
  defaultPullRequestSuggestedNextAction,
  PullRequest,
  PullRequestSuggestedNextAction,
} from '../../models/pull-request'
import {
  forkPullRequestRemoteName,
  IRemote,
  IRemoteManagementPlan,
  IRemoteManagementSnapshot,
  remoteEquals,
} from '../../models/remote'
import {
  nameOf,
  Repository,
  isRepositoryWithGitHubRepository,
  RepositoryWithGitHubRepository,
  getNonForkGitHubRepository,
  isForkedRepositoryContributingToParent,
  isSubmoduleRepository,
  SubmoduleRepository,
} from '../../models/repository'
import { worktreePathsEqual } from '../../models/worktree'
import { DefaultAppDisplayName } from '../../models/app-identity'
import {
  buildGitHubPullRequestTargets,
  getGitHubPullRequestBaseBranchName,
  getGitHubPullRequestCreationURL,
  getGitHubPullRequestContextVersion,
  resolveRefreshedGitHubPullRequestBranch,
} from '../github-pull-request'
import {
  buildGitLabMergeRequestBranchContext,
  buildGitLabMergeRequestManageBranchContext,
  getGitLabMergeRequestManageVersion,
  getGitLabMergeRequestWorkspaceRoute,
  getGitLabMergeRequestWorkspaceVersion,
  getPullRequestBrowserURL,
  getPullRequestCreationBrowserURL,
  getPullRequestInteractionRoute,
  IGitLabMergeRequestWorkspaceRoute,
} from '../gitlab-merge-request-workspace'
import {
  IGitLabMergeRequest,
  IGitLabMergeRequestApprovalState,
  IGitLabMergeRequestDraft,
  IGitLabMergeRequestMemberList,
  IGitLabMergeRequestUpdate,
} from '../gitlab-merge-request'
import {
  CommittedFileChange,
  WorkingDirectoryFileChange,
  WorkingDirectoryStatus,
  AppFileStatusKind,
  isConflictedFileStatus,
  GitStatusEntry,
} from '../../models/status'
import { TipState, tipEquals, IValidBranch } from '../../models/tip'
import {
  DefaultCommitMessage,
  ICommitMessage,
} from '../../models/commit-message'
import {
  Progress,
  ICheckoutProgress,
  IFetchProgress,
  IPullProgress,
  IPushProgress,
  IRevertProgress,
  IMultiCommitOperationProgress,
} from '../../models/progress'
import {
  CheapLfsPayloadPasswordContext,
  CheapLfsPayloadPasswordPurpose,
  Popup,
  PopupType,
} from '../../models/popup'
import { themeChangeMonitor } from '../../ui/lib/theme-change-monitor'
import { getAppPath } from '../../ui/lib/app-proxy'
import {
  ApplicableTheme,
  ApplicationTheme,
  getCurrentlyAppliedTheme,
  getPersistedThemeName,
  setPersistedTheme,
} from '../../ui/lib/application-theme'
import {
  getAppMenu,
  getCurrentWindowState,
  getCurrentWindowZoomFactor,
  updatePreferredAppMenuItemLabels,
  updateAccounts,
  setWindowZoomFactor,
  setNativeThemeSource,
  onShowInstallingUpdate,
  quitApp,
  sendCancelQuittingSync,
  sendVerboseLoggingEnabled,
  showOpenDialog,
  runNotificationAutomationWebhook,
  runNotificationAutomationCommand,
} from '../../ui/main-process-proxy'
import {
  resetRendererShutdown,
  runAfterRendererShutdown,
} from '../../ui/lib/renderer-shutdown'
import {
  API,
  getAccountForEndpoint,
  getAccountForEndpointAndToken,
  getHTMLURL,
  IAPIOrganization,
  IAPIFullRepository,
  IAPIComment,
  IAPIRepoRuleset,
  deleteToken,
  IAPICreatePushProtectionBypassResponse,
} from '../api'
import { validateGitHubRepositoryPart } from '../github-issue'
import {
  IRepositoryTransferProgress,
  RepositoryTransferMode,
  RepositoryTransferRecoveryRefPrefix,
  RepositoryTransferSnapshotCommitMessage,
  validateRepositoryTransferName,
} from '../repository-transfer'
import {
  missingRequiredScopes,
  parseGrantedScopes,
} from '../oauth-scope-validation'
import {
  clearDismissedScopePrompt,
  isScopePromptDismissed,
  recordDismissedScopePrompt,
} from '../insufficient-scopes-prompt'
import { findAccountForRemoteURL } from '../find-account'
import { shell } from '../app-shell'
import {
  CompareAction,
  HistoryScope,
  HistoryTabMode,
  Foldout,
  FoldoutType,
  IAppState,
  ICompareBranch,
  ICompareFormUpdate,
  ICompareToBranch,
  IDisplayHistory,
  PossibleSelections,
  RepositorySectionTab,
  SelectionType,
  IRepositoryState,
  ChangesSelectionKind,
  ChangesWorkingDirectorySelection,
  isRebaseConflictState,
  isCherryPickConflictState,
  IFileListFilterState,
  isMergeConflictState,
  IMultiCommitOperationState,
  ConflictState,
  IConstrainedValue,
  ICompareState,
  IChangesState,
  CommitOptions,
  OneClickCommitPushPhase,
  IAddRepositoriesProgress,
  ICheapLfsRestoreState,
  IBatchCloneFinalizingState,
} from '../app-state'
import { afterRendererPaint } from '../after-renderer-paint'
import { invalidateCommitAuthorOrigins } from '../commit-author-origins'
import { compareFormUpdateChangesState } from '../compare-form-update'
import {
  findEditorOrDefault,
  getAvailableEditors,
  launchCustomExternalEditor,
  launchExternalEditor,
  launchAndReturnStdout,
} from '../editors'
import { assertNever, fatalError, forceUnwrap } from '../fatal-error'
import {
  IBranchNamePreset,
  parseBranchNamePresets,
} from '../../models/branch-preset'

import { formatCommitMessage } from '../format-commit-message'
import {
  getAccountForCommitMessageGeneration,
  getAccountForComposeCommitsWithAI,
  getAccountForCopilotConflictResolution,
  getAccountForRepository,
  getRepositoryAccountKeyForActiveAccount,
  getRepositoryCredentialAccountKey,
  getRepositoryOwnerAccountToPromote,
} from '../get-account-for-repository'
import {
  evaluateAIAdminGate,
  issueAISecurityPolicyAuthorization,
} from '../ai-security-policy'
import { IInteractiveRebasePlan } from '../interactive-rebase/interactive-rebase-plan'
import {
  IChangeSummaryReview,
  IChangeSummaryResult,
  createChangeSummaryReview,
} from '../change-summary/change-summary-model'
import {
  autoSwitchAccountToRepositoryOwnerDefault,
  autoSwitchAccountToRepositoryOwnerKey,
} from '../auto-switch-account-preference'
import { getForkRepositoryEligibility } from '../fork-repository'
import {
  assertCheckoutPlanSelection,
  createForkNetworkBranchCatalog,
  createForkNetworkCatalog,
  ForkBranchCheckoutError,
  getForkNetworkRepositoryIdentity,
  IForkBranchCheckoutPlan,
  IForkBranchCheckoutResult,
  IForkNetworkBranch,
  IForkNetworkBranchCatalog,
  IForkNetworkCatalog,
  IForkNetworkRepository,
} from '../fork-network'
import {
  abortMerge,
  addRemote,
  beginCommitPushBatchIntent,
  captureCommitPushBatchBase,
  clearCommitPushBatchIntentAfterNoCommit,
  clearPendingCommitPushBatch,
  checkoutBranch,
  createCommit,
  createLocalCommitBatchingGitSession,
  ILocalCommitBatchingGitPreparation,
  LocalCommitBatchingGitError,
  getAuthorIdentity,
  getChangedFiles,
  getStatus,
  getCommitDiff,
  getMergeBase,
  getRemotes,
  removeRemote,
  setRemoteURL,
  setRemotePushURL,
  getWorkingDirectoryDiff,
  isCoAuthoredByTrailer,
  handleLocalCommitPushBatching,
  hashCommitPushRemoteUrl,
  ICommitPushBatchIntent,
  ICommitPushBatchTarget,
  IPendingCommitPushBatch,
  fetch as fetchRepo,
  pull as pullRepo,
  push as pushRepo,
  recoverCommitPushBatchIntent,
  readPendingCommitPushBatchState,
  renameBranch,
  saveGitIgnore,
  appendIgnoreRule,
  createMergeCommit,
  getBranches,
  getBranchesPointedAt,
  abortRebase,
  continueRebase,
  rebase,
  PushOptions,
  RebaseResult,
  getRebaseSnapshot,
  IStatusResult,
  upstreamStateFromStatus,
  GitError,
  merge as mergeBranch,
  MergeResult,
  getBranchesDifferingFromUpstream,
  deleteLocalBranch,
  deleteReviewedLocalBranches,
  executeComposeCommitsPlan,
  deleteRemoteBranch,
  IReviewedBranchDeletion,
  IReviewedBranchDeletionResult,
  fastForwardBranches,
  GitResetMode,
  reset,
  getBranchAheadBehind,
  findPotentialConflict,
  getRebaseInternalState,
  getCommit,
  appendIgnoreFile,
  getRepositoryType,
  RepositoryType,
  addWorktree,
  checkoutBranchesAsWorktrees,
  IBranchWorktreeCandidate,
  IBranchWorktreeProgress,
  IBranchWorktreeResult,
  listWorktrees,
  resolveMainWorktreePath,
  removeWorktree,
  moveWorktree,
  lockWorktree,
  unlockWorktree,
  pruneWorktrees,
  repairWorktrees,
  validateWorktreeRepairPaths,
  getCommitRangeDiff,
  getCommitRangeChangedFiles,
  updateRemoteHEAD,
  getBranchMergeBaseChangedFiles,
  getBranchMergeBaseDiff,
  checkoutCommit,
  getRemoteURL,
  getRemotePushURL,
  getGlobalConfigPath,
  getFilesDiffText,
  isMergeHeadSet,
  TerminalOutput,
  HookProgress,
  git,
  getSubmodules,
  createSubmoduleRepository,
  revalidateSubmoduleRepository,
  addSubmodule,
  updateSubmodules,
  syncSubmodules,
  removeSubmodule,
  setSubmoduleUrl,
  setSubmoduleBranch,
  setSubmoduleConfigKey,
  initSubmodule,
  deinitSubmodule,
  IManagedSubmodule,
  SubmoduleTopologyKind,
  IAddSubmoduleOptions,
  SubmoduleConfigKey,
  discoverSubtrees,
  addSubtree,
  pullSubtree,
  pushSubtree,
  splitSubtree,
  isSubtreeAvailable,
  IManagedSubtree,
  ISubtreeMergeOptions,
  ISubtreeRemoteOptions,
  ISubtreeSplitOptions,
  IRemoteManagementApplyOptions,
  unstageAll,
  fetchRepositoryShallowHistory,
  applyForkBranchCheckoutPlan,
  reviewForkBranchCheckout,
  getAheadBehind,
  revSymmetricDifference,
} from '../git'
import { ensurePushAutoSetupRemote } from '../git/auto-setup-remote'
import { envForRemoteOperation } from '../git/environment'
import {
  isMissingRemoteRefFailure,
  probeRemoteBranch,
} from '../git/remote-branch-existence'
import {
  buildPullBranchDeletedPlan,
  createPullBranchDeletedOfferBudget,
  decidePullBranchDeletedRecovery,
  IFailedPullFacts,
  IFailedPullSignals,
  IPullBranchDeletedOfferBudget,
  IPullBranchDeletedPlan,
  PullBranchDeletedDecision,
  PullBranchDeletedRecoveryOutcome,
} from '../pull-branch-deleted'
import type {
  ICreateTagLifecycleOptions,
  IMoveTagLifecycleOptions,
  IRemoteTagDeletionReview,
  ITagRefReview,
  ITagPushReview,
  IRepositoryShallowHistoryFetchRequest,
  ITagLifecycleInventory,
} from '../git'
import {
  installGlobalLFSFilters,
  installLFSHooks,
  isUsingLFS,
} from '../git/lfs'
import { inferLastPushForRepository } from '../infer-last-push-for-repository'
import {
  getPullPreview,
  isPullPreviewIdentityCurrent,
  PullPreviewResult,
} from '../git/pull-preview'
import { pullToCommit } from '../git/pull'
import {
  getPullStrategyPlan,
  IPullStrategyPlan,
  PullStrategyError,
  pullStrategyPlansEqual,
} from '../git/pull-strategy'
import {
  IPreparedPullPreview,
  PullPreviewError,
  PullPreviewWorktreeState,
} from '../pull-preview'
import { shouldRetryPushWithGitHubCLICredentials } from '../gh-cli'
import { updateMenuState } from '../menu-update'
import { merge } from '../merge'
import {
  matchExistingRepository,
  IResolvedGitHubRepositoryMatch,
  resolveGitHubRepositoryMatch,
  urlMatchesRemote,
  urlMatchesCloneURL,
  urlsMatch,
} from '../repository-matching'
import { ForcePushBranchState, getCurrentBranchForcePushState } from '../rebase'
import { RetryAction, RetryActionType } from '../../models/retry-actions'
import {
  Default as DefaultShell,
  findShellOrDefault,
  launchCustomShell,
  launchShell,
  parse as parseShell,
  Shell,
} from '../shells'
import { ILaunchStats, StatsStore } from '../stats'
import { hasShownWelcomeFlow, markWelcomeFlowComplete } from '../welcome'
import { WindowState } from '../window-state'
import { TypedBaseStore } from './base-store'
import { MergeTreeResult } from '../../models/merge'
import { promiseWithMinimumTimeout } from '../promise'
import {
  loadIndicatorCache,
  saveIndicatorCache,
} from './helpers/repository-indicator-cache'
import { BackgroundFetcher } from './helpers/background-fetcher'
import { RepositoryStateCache } from './repository-state-cache'
import { getDefaultRemoteWebPage } from '../repository-remote-web-pages'
import { readEmoji } from '../read-emoji'
import { Emoji } from '../emoji'
import { GitStoreCache } from './git-store-cache'
import { GitErrorContext } from '../git-error-context'
import {
  setNumber,
  setBoolean,
  getBoolean,
  getNumber,
  getNumberArray,
  setNumberArray,
  getEnum,
  getObject,
  setObject,
  getFloatNumber,
} from '../local-storage'
import { getPersistedLanguageMode, t } from '../i18n'
import { readFunnyLevels, translateWithFunnyLevel } from '../funny-level-text'
import { TranslationKey } from '../i18n-resources'
import { CanonicalRemoteVerificationError } from '../canonical-remote-verification-error'
import {
  defaultShowBranchNameInRepoListSetting,
  ShowBranchNameInRepoListSetting,
} from '../../models/show-branch-name-in-repo-list'
import {
  clampZoom,
  computeAutoFitMultiplier,
  resolveEffectiveZoom,
  stepZoom,
  EffectiveZoomEpsilon,
  AutoFitDebounceMs,
  MaxAutoFitAppliesPerInput,
} from '../zoom'
import { ExternalEditorError, suggestedExternalEditor } from '../editors/shared'
import { ApiRepositoriesStore } from './api-repositories-store'
import {
  updateChangedFiles,
  updateConflictState,
  selectWorkingDirectoryFiles,
} from './updates/changes-state'
import { ManualConflictResolution } from '../../models/manual-conflict-resolution'
import {
  IAutomationSettingsState,
  loadAutomationSettings,
  saveAutomationSettings,
  saveRepositoryAutomationOverrides,
  IAutomationSettingsOverrides,
  loadRepositoryAutomationOverrides,
  resolveAutomationSettings,
} from '../automation/automation-settings'
import { buildFallbackCommitMessage } from '../automation/fallback-commit-message'
import {
  IAutomationGuardState,
  canAutoCommitPush,
  canAutoPull,
} from '../automation/automation-guards'
import { AutomationScheduler } from './helpers/automation-scheduler'
import {
  IMergeAllCandidate,
  IMergeAllResult,
  DefaultMergeAllOptions,
  IMergeAllOptions,
  IMergeAllState,
  MergeAllMode,
  selectBranchCandidates,
  selectWorktreeCandidates,
} from '../automation/merge-all'
import {
  IPullAllCandidate,
  IPullAllResult,
  IRepositorySyncRequest,
  PullAllProgressListener,
  RepositorySyncAgentRunner,
  runBoundedPullAll,
} from '../automation/pull-all'
import {
  buildSyncMergeConflictPrompt,
  deleteRemoteBranchWithLease,
  isExactAncestor,
  ISyncMergeCleanupCandidate,
  planSyncMergeCleanup,
  readExactRef,
  SyncMergeCleanupBranchName,
} from '../automation/sync-merge-cleanup'
import {
  commitPushAllRepository,
  CommitPushAllProgressListener,
  ICommitPushAllRepositoryActions,
  ICommitPushAllResult,
  isCommitPushAllRepositoryClean,
  runBoundedCommitPushAll,
} from '../automation/commit-push-all'
import {
  PullAllFallbackSuccessDetail,
  pullWithAccountFallback,
} from '../automation/pull-all-account-fallback'
import { fetchShallowHistoryWithAccountFallback } from '../automation/shallow-history-account-fallback'
import { BranchPruner } from './helpers/branch-pruner'
import {
  enableCopilotConflictResolution,
  enableCopilotSdkCommitMessageGeneration,
  enableCustomIntegration,
  enableWorktreeSupport,
} from '../feature-flag'
import { Banner, BannerType } from '../../models/banner'
import { ComputedAction } from '../../models/computed-action'
import {
  applyDesktopStashEntry,
  clearReviewedDesktopStashes,
  createBranchFromDesktopStash,
  createDesktopStashEntry,
  createNamedDesktopStashEntry,
  getStashes,
  getLastDesktopStashEntryForBranch,
  popStashEntry,
  moveStashEntry,
  StashManagerError,
  updateDesktopStashEntry,
} from '../git/stash'
import {
  UncommittedChangesStrategy,
  defaultUncommittedChangesStrategy,
} from '../../models/uncommitted-changes-strategy'
import {
  ICreateManagedStashRequest,
  IStashEntry,
  IUpdateManagedStashRequest,
  StashedChangesLoadStates,
} from '../../models/stash-entry'
import { arrayEquals } from '../equality'
import { MenuLabelsEvent } from '../../models/menu-labels'
import { findRemoteBranchName } from './helpers/find-branch-name'
import { updateRemoteUrl } from './updates/update-remote-url'
import {
  TutorialStep,
  orderedTutorialSteps,
  isValidTutorialStep,
} from '../../models/tutorial-step'
import { OnboardingTutorialAssessor } from './helpers/tutorial-assessor'
import {
  getConflictedFiles,
  getUntrackedFiles,
  hasConflictedFiles,
} from '../status'
import { isBranchPushable } from '../helpers/push-control'
import {
  findAssociatedPullRequest,
  isPullRequestAssociatedWithBranch,
} from '../helpers/pull-request-matching'
import { parseRemote } from '../../lib/remote-parsing'
import { createTutorialRepository } from './helpers/create-tutorial-repository'
import { sendNonFatalException } from '../helpers/non-fatal-exception'
import { ProgressiveLoad } from '../progressive-load'
import { getDefaultDir } from '../../ui/lib/default-dir'
import {
  applyCloudPatch,
  shareCloudPatch,
} from '../cloud-patches/cloud-patch-orchestration'
import type {
  CloudPatchApplyResult,
  CloudPatchShareResult,
} from '../cloud-patches/cloud-patch-orchestration'
import { WorkflowPreferences } from '../../models/workflow-preferences'
import {
  defaultBuildRunPreferences,
  getCheapLfsStorageProvider,
  getCheapLfsUploadConcurrency,
  IBuildRunPreferences,
} from '../../models/build-run-preferences'
import {
  RepositoryIndicatorUpdater,
  withRepositoryIndicatorProgressCleanup,
} from './helpers/repository-indicator-updater'
import { isAttributableEmailFor } from '../email'
import { RemoveRepositoryResult } from '../../models/remove-repository-result'
import { GitError as DugiteError } from 'dugite'
import {
  ErrorWithMetadata,
  CheckoutError,
  DiscardChangesError,
  StashChangesError,
} from '../error-with-metadata'
import {
  ShowSideBySideDiffDefault,
  getShowSideBySideDiff,
  setShowSideBySideDiff,
} from '../../ui/lib/diff-mode'
import {
  abortCherryPick,
  cherryPick,
  CherryPickResult,
  continueCherryPick,
  getCherryPickSnapshot,
  isCherryPickHeadFound,
} from '../git/cherry-pick'
import { DragElement } from '../../models/drag-drop'
import { ILastThankYou } from '../../models/last-thank-you'
import { squash } from '../git/squash'
import { getTipSha } from '../tip'
import {
  MultiCommitOperationDetail,
  MultiCommitOperationKind,
  MultiCommitOperationStep,
  MultiCommitOperationStepKind,
} from '../../models/multi-commit-operation'
import { reorder } from '../git/reorder'
import { UseWindowsOpenSSHKey } from '../ssh/ssh'
import {
  loadSSHDockerDeploymentsForPush,
  runSSHWorkingCopyAction,
} from '../ssh/ssh-working-copy'
import { isConflictsFlow } from '../multi-commit-operation'
import { clamp } from '../clamp'
import { EndpointToken } from '../endpoint-token'
import { IRefCheck } from '../ci-checks/ci-checks'
import {
  NotificationsStore,
  getNotificationsEnabled,
} from './notifications-store'
import { NotificationCentreStore } from './notification-centre-store'
import { NotificationAutomationStore } from './notification-automation-store'
import {
  evaluateLargeRepository,
  setLargeRepositoryRepackObserver,
} from '../large-repository/large-repository-controller'
import { buildMissingRepositoryNotification } from '../large-repository/missing-repository-polling'
import { LogStore } from './log-store'
import { setLogSinkVerbose } from '../logging/renderer/log-sink'
import {
  INotificationEntry,
  INotificationInput,
} from '../../models/notification-centre'
import {
  INotificationAutomationRule,
  NotificationAutomationReceiptPrefix,
} from '../notifications/automation/notification-automation'
import { evaluateNotificationAutomations } from '../notifications/automation/evaluate'
import { getAudioCueStore } from '../audio/audio-cue-store'
import type { GitAudioOperation } from '../audio/sfx-event-map'
import {
  dismissErrorNotice,
  enqueueErrorNotice,
  IErrorNotice,
  IErrorNoticeAction,
} from '../../models/error-notice'
import {
  ErrorPresentationStyle,
  getErrorPresentationStyle,
  setErrorPresentationStyle,
} from '../../models/error-presentation'
import {
  getAppErrorPresentation,
  shouldPresentErrorAsNotice,
} from '../app-error-presentation'
import {
  BatchCloneMode,
  BatchCloneSource,
  IBatchCloneInput,
  IBatchCloneItem,
  IBatchCloneState,
  buildBatchCloneItems,
} from '../../models/batch-clone'
import { AutoCloneStore } from './auto-clone-store'
import { IProfileHistoryPage } from '../../models/profile'
import * as ipcRenderer from '../ipc-renderer'
import { pathExists } from '../path-exists'
import { offsetFromNow } from '../offset-from'
import { findContributionTargetDefaultBranch } from '../branch'
import {
  gitErrorReferencesRepositoryIndexLock,
  removeStaleRepositoryLock,
} from '../git/remove-lock'
import { AutoFixKind, classifyGitOperationError } from '../git/auto-fix'
import { coerceToString } from '../git/coerce-to-string'
import { ValidNotificationPullRequestReview } from '../valid-notification-pull-request-review'
import { determineMergeability } from '../git/merge-tree'
import { PopupManager } from '../popup-manager'
import { resizableComponentClass } from '../../ui/resizable'
import { compare } from '../compare'
import { parseRepoRules, useRepoRulesLogic } from '../helpers/repo-rules'
import { RepoRulesInfo } from '../../models/repo-rules'
import {
  setUseExternalCredentialHelper,
  useExternalCredentialHelper,
  useExternalCredentialHelperDefault,
} from '../trampoline/use-external-credential-helper'
import { IOAuthAction, ISelfHostedOAuthAction } from '../parse-app-url'
import {
  ICustomIntegration,
  migratedCustomIntegration,
} from '../custom-integration'
import { updateStore } from '../../ui/lib/update-store'
import { startTimer } from '../../ui/lib/timing'
import { BypassReasonType } from '../../ui/secret-scanning/bypass-push-protection-dialog'
import {
  selectReferencedContext,
  fallbackReferencedContext,
  IConflictResolutionProgress,
  ICopilotResolutionSummary,
  IFileResolution,
  ICopilotSkippedFile,
} from '../copilot-conflict-resolution'
import {
  applyCopilotResolutionIfSafe,
  fingerprintCopilotConflictStages,
  hashCopilotConflictContent,
} from '../copilot-conflict-application-safety'
import type {
  ICopilotConflictApplicationAssessment,
  ICopilotConflictApplicationResult,
  ICopilotConflictStageEntry,
} from '../copilot-conflict-application-safety'
import { parseNulTerminatedIndexEntries } from '../git/batched-object-reads'
import {
  buildConflictContext,
  gatherCommitContext,
  IConflictContextCommit,
  IConflictContextPullRequest,
  IConflictResolutionContext,
} from '../copilot-conflict-context'
import {
  extractPullRequestNumbersFromCommits,
  findPullRequestsByNumbers,
} from '../pull-request-refs'
import { resolveWithin } from '../path'
import { shouldShowWorktreeDropdown } from '../worktree-dropdown'
import {
  IWorktreeMaintenancePreview,
  WorktreeEntry,
  WorktreeMaintenanceOperation,
} from '../../models/worktree'
import type { Model } from '@github/copilot-sdk/dist/generated/rpc'
import {
  getAppearanceCustomization,
  getRepositoryAppearanceOverrides,
  setAppearanceCustomization,
  setRepositoryAppearanceOverrides,
} from '../appearance-customization'
import type { ElementAppearanceCoordinator } from './element-appearance-coordinator'
import { ScheduledSettingsRuntime } from '../scheduled-settings'
import { isSchoolModeEnabled, SchoolModeChangedEvent } from '../school-mode'
import {
  fetchHomeAssistantState,
  fetchScheduledSettingsAPI,
} from '../scheduled-settings-api-client'

class CheapLfsPasswordPromptCanceledError extends Error {
  public constructor() {
    super('The Cheap LFS password prompt was canceled.')
    this.name = 'AbortError'
  }
}

class CheapLfsUnattendedPinSkippedAllError extends Error {
  public constructor() {
    super('Every selected file was safely excluded from the unattended commit.')
    this.name = 'CheapLfsUnattendedPinSkippedAllError'
  }
}

/**
 * A scheduled-automation failure whose real cause has already been shown to the
 * user by the code that produced it. The scheduler still needs the rejection —
 * it is the operation's only failure signal — but its generic "Automatic commit
 * failed" notification would be the second, less informative notice for the same
 * event (#80).
 */
class AlreadyReportedAutomationError extends Error {
  public constructor(message: string) {
    super(message)
    this.name = 'AlreadyReportedAutomationError'
  }
}

const LastSelectedRepositoryIDKey = 'last-selected-repository-id'

/**
 * Upper bound on how many pull requests we'll resolve (across both sides)
 * when gathering Copilot conflict-resolution context. Caps best-effort API
 * lookups so a noisy set of `#NNNN` references can't stall resolution.
 */
const MaxPullRequestLookups = 10

const RecentRepositoriesKey = 'recently-selected-repositories'
/**
 *  maximum number of repositories shown in the "Recent" repositories group
 *  in the repository switcher dropdown
 */
const RecentRepositoriesLength = 3

const defaultSidebarWidth: number = 372
const sidebarWidthConfigKey: string = 'sidebar-width'

const defaultCommitSummaryWidth: number = 250
const commitSummaryWidthConfigKey: string = 'commit-summary-width'

const defaultStashedFilesWidth: number = 250
const stashedFilesWidthConfigKey: string = 'stashed-files-width'

const defaultPullRequestFileListWidth: number = 250
const pullRequestFileListConfigKey: string = 'pull-request-files-width'

const defaultBranchDropdownWidth: number = 230
const branchDropdownWidthConfigKey: string = 'branch-dropdown-width'

const defaultWorktreeDropdownWidth: number = 230
const worktreeDropdownWidthConfigKey: string = 'worktree-dropdown-width'

const defaultPushPullButtonWidth: number = 230
const pushPullButtonWidthConfigKey: string = 'push-pull-button-width'
export const zoomFactorKey = 'zoom-factor'
export const autoFitZoomEnabledKey = 'zoom-auto-fit-enabled'

const askToMoveToApplicationsFolderDefault: boolean = true
export const confirmRepoRemovalDefault: boolean = true
const showCommitLengthWarningDefault: boolean = false
export const confirmDiscardChangesDefault: boolean = true
export const confirmDiscardChangesPermanentlyDefault: boolean = true
export const confirmDiscardStashDefault: boolean = true
export const confirmCheckoutCommitDefault: boolean = true
export const askForConfirmationOnForcePushDefault = true
export const confirmUndoCommitDefault: boolean = true
export const confirmCommitFilteredChangesDefault: boolean = true
export const confirmCommitMessageOverrideDefault: boolean = true
export const confirmWorktreeRemovalDefault: boolean = true
const askToMoveToApplicationsFolderKey: string = 'askToMoveToApplicationsFolder'
export const confirmRepoRemovalKey: string = 'confirmRepoRemoval'
export const showCommitLengthWarningKey: string = 'showCommitLengthWarning'
export const confirmDiscardChangesKey: string = 'confirmDiscardChanges'
export const confirmDiscardStashKey: string = 'confirmDiscardStash'
export const confirmCheckoutCommitKey: string = 'confirmCheckoutCommit'
export const confirmDiscardChangesPermanentlyKey: string =
  'confirmDiscardChangesPermanentlyKey'
export const confirmForcePushKey: string = 'confirmForcePush'
export const confirmUndoCommitKey: string = 'confirmUndoCommit'
export const confirmCommitFilteredChangesKey: string =
  'confirmCommitFilteredChangesKey'
export const confirmCommitMessageOverrideKey: string =
  'confirmCommitMessageOverride'
export const confirmWorktreeRemovalKey: string = 'confirmWorktreeRemoval'

export const uncommittedChangesStrategyKey = 'uncommittedChangesStrategyKind'

export const externalEditorKey: string = 'externalEditor'

const imageDiffTypeDefault = ImageDiffType.TwoUp
const imageDiffTypeKey = 'image-diff-type'

const hideWhitespaceInChangesDiffDefault = false
const hideWhitespaceInChangesDiffKey = 'hide-whitespace-in-changes-diff'
const hideWhitespaceInHistoryDiffDefault = false
const hideWhitespaceInHistoryDiffKey = 'hide-whitespace-in-diff'
const hideWhitespaceInPullRequestDiffDefault = false
const hideWhitespaceInPullRequestDiffKey =
  'hide-whitespace-in-pull-request-diff'

const commitSpellcheckEnabledDefault = true
const commitSpellcheckEnabledKey = 'commit-spellcheck-enabled'

export const tabSizeDefault: number = 4
export const tabSizeKey: string = 'tab-size'

export const shellKey = 'shell'

export const showRecentRepositoriesKey = 'show-recent-repositories'
export const showBranchNameInRepoListKey = 'show-branch-name-in-repo-list'
export const repositoryIndicatorsEnabledKey = 'enable-repository-indicators'
export const branchSortOrderKey = 'branch-sort-order'
export const verboseLoggingKey = 'verboseLogging'

// background fetching should occur hourly when Desktop is active, but this
// lower interval ensures user interactions like switching repositories and
// switching between apps does not result in excessive fetching in the app
const BackgroundFetchMinimumInterval = 30 * 60 * 1000

// Provider metadata is authoritative for repository transfers and renames.
// Background surfaces share a short cache so indicator/fetch/scheduler ticks
// cannot fan out duplicate API lookups, while explicit network actions always
// revalidate immediately.
const BackgroundRemoteCanonicalizationInterval = 5 * 60 * 1000

/**
 * Wait 2 minutes before refreshing repository indicators
 */
const InitialRepositoryIndicatorTimeout = 2 * 60 * 1000

const MaxInvalidFoldersToDisplay = 3

const lastThankYouKey = 'version-and-users-of-last-thank-you'
const pullRequestSuggestedNextActionKey =
  'pull-request-suggested-next-action-key'

export const useCustomEditorKey = 'use-custom-editor'
export const customEditorKey = 'custom-editor'

export const useCustomShellKey = 'use-custom-shell'
export const customShellKey = 'custom-shell'
export const branchPresetScriptKey = 'branch-preset-script'

export const underlineLinksKey = 'underline-links'
export const underlineLinksDefault = true

export const showDiffCheckMarksDefault = true
export const showDiffCheckMarksKey = 'diff-check-marks-visible'

const alwaysShowWorktreeListKey = 'always-show-worktree-list'

const commitMessageGenerationDisclaimerLastSeenKey =
  'commit-message-generation-disclaimer-last-seen'

const commitMessageGenerationButtonClickedKey =
  'commit-message-generation-button-clicked'

const copilotConflictResolutionDisclaimerLastSeenKey =
  'copilot-conflict-resolution-disclaimer-last-seen'

const copilotConflictResolutionClickCountKey =
  'copilot-conflict-resolution-button-clicked'

export const alwaysUseCopilotForConflictResolutionKey =
  'always-use-copilot-for-conflict-resolution'

export const showChangesFilterKey = 'show-changes-filter'

export const selectedCopilotModelsKey = 'selected-copilot-models'
export const showChangesFilterDefault = true

interface IScheduledAutomationFence {
  readonly repositoryIdentity: string
  readonly selectionEpoch: number
}

interface ICheapLfsMaterializeOwner {
  readonly controller: AbortController
  readonly requestSignal: AbortSignal | undefined
}

interface ICheapLfsRestoreRun {
  readonly id: number
  progress: ICheapLfsRestoreState | null
}

export async function runBoundedCopilotAccountRefreshes<T>(
  accounts: ReadonlyArray<Account>,
  refresh: (account: Account) => Promise<T>,
  concurrency: number = 2
): Promise<ReadonlyArray<PromiseSettledResult<T>>> {
  const results: Array<PromiseSettledResult<T>> = new Array(accounts.length)
  let nextIndex = 0
  const worker = async () => {
    while (true) {
      const index = nextIndex++
      if (index >= accounts.length) return
      try {
        results[index] = {
          status: 'fulfilled',
          value: await refresh(accounts[index]),
        }
      } catch (reason) {
        results[index] = { status: 'rejected', reason }
      }
    }
  }
  const workers = Array.from(
    { length: Math.max(1, Math.min(concurrency, accounts.length)) },
    () => worker()
  )
  await Promise.all(workers)
  return results
}

interface ICheapLfsMaterializeBatchOptions {
  readonly requestedPaths?: ReadonlySet<string>
  readonly includeReleasePointers?: boolean
  readonly requestSignal?: AbortSignal
  readonly onProgress?: (progress: IGitHubReleaseTransferProgressEvent) => void
  readonly shouldRun?: () => boolean
}

function cheapLfsRestoreProvider(
  provider: string | undefined
): CheapLfsRestoreProvider {
  switch (provider) {
    case 'release':
      return 'github-release'
    case 'ghcr':
      return 'ghcr'
    case 'docker-hub':
      return 'docker-hub'
    default:
      return 'unknown'
  }
}

function cheapLfsBatchRestoreProvider(
  entries: ReadonlyArray<ICheapLfsManagedPointerEntry>
): CheapLfsRestoreProvider {
  const providers = new Set(
    entries.map(entry => cheapLfsRestoreProvider(entry.provider))
  )
  return providers.size === 1 ? [...providers][0] : 'mixed'
}

function cheapLfsRestoreLane(
  lane: NonNullable<ICheapLfsBatchProgress['activeMaterializations']>[number],
  filesTotal: number
): ICheapLfsRestoreLaneProgress {
  // Multipart callbacks can interleave. The scheduler publishes active parts
  // ordinal-sorted, so keep presenting the earliest unsettled part until it
  // verifies instead of oscillating with whichever network callback was last.
  const foregroundPart = lane.activeParts?.[0]
  const partTotal =
    foregroundPart !== undefined
      ? foregroundPart.totalBytes
      : lane.partOrdinal !== undefined &&
        lane.partsTotal !== undefined &&
        lane.partTransferredBytes !== undefined &&
        lane.partTotalBytes !== undefined
      ? lane.partTotalBytes
      : undefined
  const processedBytes =
    foregroundPart !== undefined
      ? foregroundPart.processedBytes
      : partTotal === undefined
      ? lane.processedBytes
      : lane.partTransferredBytes ?? 0
  const totalBytes = partTotal ?? lane.totalBytes
  return {
    provider: cheapLfsRestoreProvider(lane.provider),
    phase: foregroundPart?.phase ?? lane.phase,
    relativePath: lane.relativePath,
    fileOrdinal: lane.fileOrdinal,
    filesTotal,
    partOrdinal: foregroundPart?.partOrdinal ?? lane.partOrdinal ?? null,
    partsTotal: foregroundPart?.partsTotal ?? lane.partsTotal ?? null,
    processedBytes,
    totalBytes: totalBytes > 0 ? totalBytes : null,
    percent:
      totalBytes > 0
        ? Math.min(100, Math.floor((processedBytes / totalBytes) * 100))
        : null,
  }
}

function cheapLfsMaterializeRepositoryKey(repository: Repository): string {
  const normalized = Path.normalize(Path.resolve(repository.path))
  return __WIN32__ ? normalized.toLowerCase() : normalized
}

function cheapLfsMaterializeAbortError(): Error {
  const error = new Error('Cheap LFS materialization was canceled.')
  error.name = 'AbortError'
  return error
}

function throwIfCheapLfsMaterializeAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw cheapLfsMaterializeAbortError()
  }
}

/**
 * Let a queued caller observe its own cancellation immediately without
 * canceling or detaching the serialized operation which owns the queue slot.
 */
function observeCheapLfsMaterializeRequest<T>(
  operation: Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  if (signal === undefined) {
    return operation
  }
  if (signal.aborted) {
    return Promise.reject(cheapLfsMaterializeAbortError())
  }
  return new Promise<T>((resolve, reject) => {
    let settled = false
    const finish = (callback: () => void) => {
      if (settled) {
        return
      }
      settled = true
      signal.removeEventListener('abort', onAbort)
      callback()
    }
    const onAbort = () => finish(() => reject(cheapLfsMaterializeAbortError()))
    signal.addEventListener('abort', onAbort, { once: true })
    void operation.then(
      value => finish(() => resolve(value)),
      error => finish(() => reject(error))
    )
  })
}

function scheduledAutomationRepositoryIdentity(
  repository: Repository | CloningRepository | null
): string | null {
  if (
    !(repository instanceof Repository) ||
    isSubmoduleRepository(repository)
  ) {
    return null
  }

  // Repository models are immutable and are routinely replaced after API or
  // account refreshes. The database id plus canonical Windows path identifies
  // the persisted checkout without coupling an in-flight run to one model
  // instance.
  return `${repository.id}\0${Path.win32
    .normalize(repository.path)
    .toLocaleLowerCase()}`
}

interface ICheapLfsCommitPinOutcome {
  readonly pinned: ReadonlyArray<
    Pick<ICheapLfsAutoPinnedFile, 'relativePath' | 'sizeInBytes'>
  >
  readonly failures: ReadonlyArray<ICheapLfsAutoPinFailure>
  /** Every OCI pointer/key path which must be committed as one snapshot. */
  readonly commitPaths: ReadonlyArray<string>
  /**
   * Release-backed pins, retained only so the assets they uploaded can be
   * labeled with the introducing commit once that commit exists. Absent on the
   * OCI route, whose provenance lives in the image manifest instead.
   */
  readonly annotatablePins?: ReadonlyArray<ICheapLfsAnnotatablePin>
  /**
   * Verified private copies of the payloads this run uploaded, kept alive so
   * the commit that records their pointers can put the real bytes straight
   * back instead of downloading them again (#55). Ownership transfers with
   * this outcome: the caller must discard every entry on every path.
   */
  readonly retainedPins?: ReadonlyArray<ICheapLfsRetainedPin>
  /**
   * Selected paths whose working-tree bytes were proven identical to the
   * pointer HEAD already holds. Nothing was re-uploaded for them and they are
   * dropped from the commit, because committing them would stage raw bytes
   * over a pointer the commit already contains.
   */
  readonly alreadyStoredPaths?: ReadonlyArray<string>
}

function cheapLfsOciAutoPinPhase(
  phase: ICheapLfsOciOperationProgress['phase']
): ICheapLfsAutoPinProgress['phase'] {
  switch (phase) {
    case 'hashing':
      return 'hashing'
    case 'publishing':
      return 'uploading'
    case 'updating-pointers':
      return 'verifying'
    case 'scanning':
    case 'pulling':
    case 'preparing':
      return 'preparing'
  }
}

export function cheapLfsOciTransferProgress(
  progress: ICheapLfsOciOperationProgress,
  direction: IGitHubReleaseTransferProgressEvent['direction'],
  logicalTotalBytes?: number
): ICheapLfsMaterializeTransferProgress {
  const actualTotalBytes = Math.min(
    Number.MAX_SAFE_INTEGER,
    Math.floor(Math.max(0, progress.transfer?.totalBytes ?? 0))
  )
  const actualTransferredBytes = Math.min(
    actualTotalBytes,
    Math.floor(Math.max(0, progress.transfer?.processedBytes ?? 0))
  )
  const normalizedLogicalTotal =
    logicalTotalBytes === undefined
      ? actualTotalBytes
      : Math.min(
          Number.MAX_SAFE_INTEGER,
          Math.floor(Math.max(0, logicalTotalBytes))
        )
  // OCI transfer totals describe the complete image (config, unequal object
  // layers, and manifest), not the selected pointer's logical bytes. Project
  // the cumulative image ratio onto that pointer without clamping physical
  // bytes directly to its usually much smaller logical size.
  const logicalTransferredBytes =
    actualTotalBytes > 0
      ? Number(
          (BigInt(actualTransferredBytes) * BigInt(normalizedLogicalTotal)) /
            BigInt(actualTotalBytes)
        )
      : 0
  return {
    operationId: `cheap-lfs-oci-${progress.phase}`,
    direction,
    transferredBytes: logicalTransferredBytes,
    totalBytes: normalizedLogicalTotal,
    ...(logicalTotalBytes === undefined
      ? {}
      : {
          phase: 'downloading' as const,
          logicalTransferredBytes,
          logicalTotalBytes: normalizedLogicalTotal,
          actualTransferredBytes,
          actualTotalBytes,
        }),
  }
}

export function cheapLfsOciCommitProgress(
  progress: ICheapLfsOciOperationProgress,
  targetSizes: ReadonlyMap<string, number>
): ICheapLfsAutoPinProgress {
  const transferTotal = Math.max(0, progress.transfer?.totalBytes ?? 0)
  const targetTotal = [...targetSizes.values()].reduce(
    (sum, value) => sum + value,
    0
  )
  const totalBytes = transferTotal > 0 ? transferTotal : targetTotal
  const transferredBytes =
    transferTotal > 0
      ? Math.min(
          transferTotal,
          Math.max(0, progress.transfer?.processedBytes ?? 0)
        )
      : progress.totalFiles > 0
      ? Math.round(
          targetTotal *
            Math.min(1, progress.completedFiles / progress.totalFiles)
        )
      : 0
  const phase = cheapLfsOciAutoPinPhase(progress.phase)
  const activeFiles =
    progress.activeFiles?.map(file => ({
      relativePath: file.relativePath,
      phase,
      processedBytes: file.processedBytes,
      totalBytes: file.totalBytes,
    })) ??
    (progress.currentPath === null
      ? []
      : [
          {
            relativePath: progress.currentPath,
            phase,
            processedBytes: Math.min(
              targetSizes.get(progress.currentPath) ?? transferTotal,
              Math.max(0, progress.transfer?.processedBytes ?? 0)
            ),
            totalBytes: targetSizes.get(progress.currentPath) ?? transferTotal,
          },
        ])
  const currentPath =
    progress.currentPath ?? activeFiles[0]?.relativePath ?? null
  return {
    phase,
    completedFiles: progress.completedFiles,
    totalFiles: progress.totalFiles,
    currentPath,
    transferredBytes,
    totalBytes,
    activeFiles,
  }
}

function cheapLfsOciMutationError(
  action: string,
  result: ICheapLfsOciMutationResult
): Error | null {
  if (result.published && result.failures.length === 0) {
    return null
  }
  const detail = result.failures[0]?.message
  return new Error(
    detail === undefined
      ? `Cheap LFS could not ${action} the registry image safely.`
      : `Cheap LFS could not ${action} the registry image safely: ${detail}`
  )
}

/** Probe Docker's trusted local helper without retaining or exposing a token. */
export async function probeCheapLfsDockerHubCapability(
  resolveCredentials: typeof resolveCheapLfsDockerHubCredentials = resolveCheapLfsDockerHubCredentials,
  clearCredentials: typeof clearCheapLfsRegistryCredentials = clearCheapLfsRegistryCredentials
): Promise<boolean> {
  try {
    const credentials = await resolveCredentials()
    clearCredentials(credentials)
    return true
  } catch {
    return false
  }
}

/**
 * Project a cryptographically verified materialized file as clean in Desktop.
 * Git still sees raw bytes versus the committed pointer; only entries whose
 * index pointer's exact size and SHA were proven by inventory are suppressed.
 */
export function projectCheapLfsMaterializedStatus(
  status: IStatusResult,
  entries: ReadonlyArray<ICheapLfsManagedPointerEntry>
): IStatusResult {
  const materializedPaths = new Set(
    entries
      .filter(entry => entry.workingTreeState === 'materialized')
      .map(entry => entry.relativePath)
  )
  if (materializedPaths.size === 0) {
    return status
  }
  const files = status.workingDirectory.files.filter(
    file =>
      !(
        materializedPaths.has(file.path) &&
        file.status.kind === AppFileStatusKind.Modified
      )
  )
  return files.length === status.workingDirectory.files.length
    ? status
    : {
        ...status,
        workingDirectory: WorkingDirectoryStatus.fromFiles(files),
      }
}

/**
 * Rebuild the explicit commit selection after pointer replacement. OCI image
 * mutations can rewrite already-tracked pointers and create the shared private
 * key, so their complete commit-path set is selected even when those paths
 * were not part of the user's original raw-file selection. Failed raw targets
 * are always excluded.
 */
export function selectCheapLfsCommitFilesAfterPin(
  refreshedFiles: ReadonlyArray<WorkingDirectoryFileChange>,
  originalSelectedPaths: ReadonlySet<string>,
  requiredCommitPaths: ReadonlySet<string>,
  failedPaths: ReadonlySet<string>
): WorkingDirectoryFileChange[] {
  return refreshedFiles
    .filter(
      file =>
        (originalSelectedPaths.has(file.path) ||
          requiredCommitPaths.has(file.path)) &&
        !failedPaths.has(file.path)
    )
    .map(file =>
      requiredCommitPaths.has(file.path) ? file.withIncludeAll(true) : file
    )
    .filter(
      file => file.selection.getSelectionType() !== DiffSelectionType.None
    )
}

/**
 * Build the pointer inventory that the pending commit will expose.
 *
 * A hydrated or locally deleted worktree is not evidence that an unselected
 * pointer disappeared from Git. Start with the exact HEAD tree, remove only
 * paths included in this commit (including a rename's old path), then overlay
 * selected paths whose current bytes are valid pointer text.
 */
export function mergeCheapLfsPointersForProspectiveCommit(
  headEntries: ReadonlyArray<ICheapLfsManagedPointerEntry>,
  selectedWorktreeEntries: ReadonlyArray<ICheapLfsManagedPointerEntry>,
  committedPaths: ReadonlySet<string>
): ReadonlyArray<ICheapLfsManagedPointerEntry> {
  const merged = new Map(
    headEntries.map(entry => [entry.relativePath, entry] as const)
  )
  for (const path of committedPaths) {
    merged.delete(path)
  }
  for (const entry of selectedWorktreeEntries) {
    if (
      committedPaths.has(entry.relativePath) &&
      entry.workingTreeState === 'pointer'
    ) {
      merged.set(entry.relativePath, entry)
    }
  }
  return [...merged.values()].sort((left, right) =>
    left.relativePath < right.relativePath
      ? -1
      : left.relativePath > right.relativePath
      ? 1
      : 0
  )
}

interface IRendererShutdownResumeFlight {
  readonly generation: number
  readonly promise: Promise<void>
}

interface ICheapLfsWorkflowReconcileRequest {
  readonly generation: number
  readonly repository: Repository
  readonly preferences: IBuildRunPreferences
  /**
   * Consent from the explicit "update managed workflow" action. This belongs
   * only to this generation; an ordinary later reconcile must never inherit it.
   */
  readonly replaceDivergent: boolean
}

interface ICheapLfsWorkflowReconcileWaiter {
  readonly resolve: () => void
}

interface ICheapLfsWorkflowReconcileState {
  generation: number
  latest: ICheapLfsWorkflowReconcileRequest | null
  worker: Promise<void> | null
  waiters: Array<ICheapLfsWorkflowReconcileWaiter>
}

interface ICheapLfsWorkflowIndexTransaction {
  readonly indexPath: string
  readonly indexExisted: boolean
  readonly lockPath: string
  readonly environment: Readonly<Record<string, string>>
  readonly priorContents: Buffer
  readonly priorEntry: string
}

interface ICheapLfsWorkflowIndexReceipt {
  readonly indexPath: string
  readonly priorContents: Buffer
  readonly committedContents: Buffer
  readonly priorEntry: string
  readonly committedEntry: string
}

interface ICheapLfsWorkflowCommitReceipt {
  readonly commitSha: string
  readonly expectedBlobSha: string | null
  readonly expectedWorkingTree: ICheapLfsWorkflowSnapshot | null
  readonly index: ICheapLfsWorkflowIndexReceipt
}

interface ICheapLfsAutoMaterializeOptions {
  readonly requireSelected?: boolean
  readonly cheapLfsSelection?: ICheapLfsCloneSelection
  readonly expectedCloneUrl?: string
  readonly expectedDefaultBranch?: string
}

export class AppStore extends TypedBaseStore<IAppState> {
  private readonly gitStoreCache: GitStoreCache

  private accounts: ReadonlyArray<Account> = new Array<Account>()
  private repositories: ReadonlyArray<Repository> = new Array<Repository>()
  private recentRepositories: ReadonlyArray<number> = new Array<number>()
  /** Live reading for a running bulk repository add, or null. */
  private addRepositoriesProgress: IAddRepositoriesProgress | null = null
  /** Live reading for a running Cheap LFS restore batch, or null. */
  private cheapLfsRestore: ICheapLfsRestoreState | null = null
  /**
   * Different checkouts may restore concurrently. Keep every run's latest
   * snapshot so an older run cannot overwrite or clear a newer visible run,
   * and so the older run can become visible again if the newer one finishes
   * first.
   */
  private cheapLfsRestoreRunSequence = 0
  private readonly cheapLfsRestoreRuns = new Map<number, ICheapLfsRestoreRun>()
  /** Live reading for the batch clone post-clone finalization, or null. */
  private batchCloneFinalizing: IBatchCloneFinalizingState | null = null
  private batchCloneFinalization: Promise<void> | null = null

  private selectedRepository: Repository | CloningRepository | null = null
  private repositorySectionChangeSequence = 0
  private automationSettings: IAutomationSettingsState =
    loadAutomationSettings()

  /** The background fetcher for the currently selected repository. */
  private currentBackgroundFetcher: BackgroundFetcher | null = null
  private currentAutomationScheduler: AutomationScheduler | null = null
  private readonly remoteCanonicalizationRefreshes = new Map<
    string,
    Promise<Repository>
  >()
  private readonly remoteCanonicalizedAt = new Map<string, number>()
  /**
   * Changes only when selection moves to a different persisted checkout.
   * Equivalent immutable Repository replacements deliberately retain the
   * epoch, while a switch away and back fences the abandoned scheduler run.
   */
  private scheduledAutomationSelectionEpoch = 0
  private readonly mergeAllControllers = new Map<number, AbortController>()
  /**
   * Fences overlapping protected-branch refreshes per repository. A response
   * that started earlier must not replace the result of a newer refresh.
   */
  private protectedBranchRefreshGenerations = new Map<number, number>()

  /**
   * Every pending materialization owner (queued and active) for each canonical
   * checkout path. Owners register at enqueue time so a cancel can reach
   * batches still waiting behind the queue slot, not only the slot holder.
   */
  private readonly cheapLfsMaterializeOwners = new Map<
    string,
    Set<ICheapLfsMaterializeOwner>
  >()
  /**
   * Rejection-tolerant per-checkout tails shared by automatic, individual, and
   * Materialize-all requests. A queued request never mutates its predecessor.
   */
  private readonly cheapLfsMaterializeTails = new Map<string, Promise<void>>()
  /**
   * Automatic Cheap LFS work started by repository selection. The materialize
   * queue owns each checkout only after pointer discovery reaches it, so keep
   * the complete detect-and-restore promise observed as well. This lets
   * repository selection return without leaving preflight work as an
   * unhandled, untracked promise.
   */
  private readonly cheapLfsRepositoryOpenTasks = new Set<Promise<void>>()
  /**
   * One gate for each checkout whose commit phase currently owns the working
   * tree. A materialize request which arrives after the commit claim waits on
   * this promise; a commit which arrives after a materialize owner registered
   * is refused instead. The synchronous claim order makes the two mutations
   * mutually exclusive without a timing debounce.
   */
  private cheapLfsCommitGates = new Map<string, Promise<void>>()

  /**
   * Memoized Cheap LFS pointer inventory for the status-projection hot path,
   * keyed by canonical checkout path. The three whole-tree `git grep` passes
   * are ~49s cold on the 211k-file test repository, and a clean repository
   * re-ran them on every status refresh; the memo lets an unchanged repository
   * pay nothing after the first scan. The commit-time staging safety gate never
   * reads this memo — it always recomputes a fresh inventory.
   */
  private readonly cheapLfsInventoryCache = new CheapLfsInventoryCache<
    ReadonlyArray<ICheapLfsManagedPointerEntry>
  >()

  /** The currently cancelable automatic or browser-assisted commit pin. */
  private readonly cheapLfsCommitControllers = new Map<
    number,
    AbortController
  >()
  /** Reinterprets the next automatic-pin abort as a manual-upload handoff. */
  private readonly cheapLfsManualUploadRequests = new Set<number>()
  /** Explicit cancel requests, kept distinct from account/repository aborts. */
  private readonly cheapLfsCommitCancelRequests = new Set<number>()

  private currentBranchPruner: BranchPruner | null = null

  private readonly repositoryIndicatorUpdater: RepositoryIndicatorUpdater

  private showWelcomeFlow = false
  private focusCommitMessage = false
  private currentFoldout: Foldout | null = null
  private currentBanner: Banner | null = null
  private emitQueued = false

  /**
   * Sidebar indicators, seeded from the last session so the repository list
   * paints something true on the very first frame instead of showing every row
   * blank until a `git status` has walked each repository. Each refresh
   * overwrites its entry, so the cache is only ever ahead of the truth for the
   * moment between the list appearing and the status landing.
   */
  private readonly localRepositoryStateLookup = loadIndicatorCache()

  /** Map from shortcut (e.g., :+1:) to on disk URL. */
  private emoji = new Map<string, Emoji>()

  /**
   * The Application menu as an AppMenu instance or null if
   * the main process has not yet provided the renderer with
   * a copy of the application menu structure.
   */
  private appMenu: AppMenu | null = null

  /**
   * Used to highlight access keys throughout the app when the
   * Alt key is pressed. Only applicable on non-macOS platforms.
   */
  private highlightAccessKeys: boolean = false

  /**
   * A value indicating whether or not the current application
   * window has focus.
   */
  private appIsFocused: boolean = false

  private sidebarWidth = constrain(defaultSidebarWidth)
  private commitSummaryWidth = constrain(defaultCommitSummaryWidth)
  private stashedFilesWidth = constrain(defaultStashedFilesWidth)
  private pullRequestFileListWidth = constrain(defaultPullRequestFileListWidth)
  private branchDropdownWidth = constrain(defaultBranchDropdownWidth)
  private worktreeDropdownWidth = constrain(defaultWorktreeDropdownWidth)
  private pushPullButtonWidth = constrain(defaultPushPullButtonWidth)

  private windowState: WindowState | null = null

  /** The applied effective zoom (base × auto-fit multiplier, clamped). */
  private windowZoomFactor: number = 1
  /** The user's chosen scale base (slider value, persisted to 'zoom-factor'). */
  private zoomBaseFactor: number = 1
  /** Whether the auto-fit-to-window multiplier is applied. Default ON. */
  private autoFitZoomEnabled: boolean = true
  /** The current auto-fit shrink multiplier (≤ 1). Never persisted. */
  private autoFitMultiplier: number = 1
  /** Pending debounced resize recompute timer id, if any. */
  private zoomResizeDebounceId: number | null = null
  /**
   * The window content size (device-independent pixels) most recently delivered
   * by the main process via the 'window-content-size-changed' channel. This is
   * the auto-fit input: unlike `window.innerWidth × appliedZoom` it does NOT
   * change when we apply a zoom (nor when a scrollbar toggles), so feeding it
   * back through recomputeAutoFit is a true fixed point and can't oscillate.
   * `null` until the first delivery, during which we fall back to the viewport.
   */
  private lastContentSize: { width: number; height: number } | null = null
  /**
   * The device-independent size the current auto-fit multiplier was computed
   * against. Used to detect a genuine input change (vs. a self-triggered
   * re-entry) so the apply budget below is only refilled when the window
   * actually changed size.
   */
  private lastAutoFitDip: { width: number; height: number } | null = null
  /** The base the current auto-fit multiplier was computed against. */
  private lastAutoFitBase: number | null = null
  /** The auto-fit-enabled state the current multiplier was computed against. */
  private lastAutoFitEnabled: boolean | null = null
  /**
   * Remaining effective-zoom applications allowed for the current (unchanged)
   * auto-fit input. Refilled whenever the input genuinely changes; drained on
   * each apply. A convergence backstop — with the zoom-invariant content-size
   * input a single apply already settles, so this only ever engages under
   * pathological drift, and because a real size change refills it, it can never
   * deadlock. See MaxAutoFitAppliesPerInput.
   */
  private autoFitApplyBudget: number = MaxAutoFitAppliesPerInput

  private resizablePaneActive = false
  private isUpdateAvailableBannerVisible: boolean = false
  private isUpdateShowcaseVisible: boolean = false

  private askToMoveToApplicationsFolderSetting: boolean =
    askToMoveToApplicationsFolderDefault
  private useExternalCredentialHelper: boolean =
    useExternalCredentialHelperDefault
  private askForConfirmationOnRepositoryRemoval: boolean =
    confirmRepoRemovalDefault
  private confirmDiscardChanges: boolean = confirmDiscardChangesDefault
  private confirmDiscardChangesPermanently: boolean =
    confirmDiscardChangesPermanentlyDefault
  private confirmDiscardStash: boolean = confirmDiscardStashDefault
  private confirmCheckoutCommit: boolean = confirmCheckoutCommitDefault
  private askForConfirmationOnForcePush = askForConfirmationOnForcePushDefault
  private confirmUndoCommit: boolean = confirmUndoCommitDefault
  private confirmCommitFilteredChanges: boolean =
    confirmCommitFilteredChangesDefault
  private confirmCommitMessageOverride: boolean =
    confirmCommitMessageOverrideDefault
  private confirmWorktreeRemoval: boolean = confirmWorktreeRemovalDefault
  private autoSwitchAccountToRepositoryOwner: boolean =
    autoSwitchAccountToRepositoryOwnerDefault
  private imageDiffType: ImageDiffType = imageDiffTypeDefault
  private hideWhitespaceInChangesDiff: boolean =
    hideWhitespaceInChangesDiffDefault
  private hideWhitespaceInHistoryDiff: boolean =
    hideWhitespaceInHistoryDiffDefault
  private hideWhitespaceInPullRequestDiff: boolean =
    hideWhitespaceInPullRequestDiffDefault
  /** Whether or not the spellchecker is enabled for commit summary and description */
  private commitSpellcheckEnabled: boolean = commitSpellcheckEnabledDefault
  private showSideBySideDiff: boolean = ShowSideBySideDiffDefault

  private uncommittedChangesStrategy = defaultUncommittedChangesStrategy

  private selectedExternalEditor: string | null = null
  private readonly externalEditorDiscoveryLoad = new ProgressiveLoad<
    string | null
  >()
  private externalEditorResolutionGeneration = 0

  /**
   * Bumped every time the selected editor is set.
   *
   * The startup availability scan captures this before it starts and compares
   * it afterwards, so a choice the user makes while the scan is running is
   * never overwritten by the scan's older answer.
   */
  private externalEditorSelectionGeneration = 0

  private resolvedExternalEditor: string | null = null

  /** The user's preferred shell. */
  private selectedShell: Shell = DefaultShell

  /** The current repository filter text */
  private repositoryFilterText: string = ''

  private currentMergeTreePromise: Promise<void> | null = null

  /** The function to resolve the current Open in Desktop flow. */
  private resolveOpenInDesktop:
    | ((repository: Repository | null) => void)
    | null = null

  private selectedCloneRepositoryTab = CloneRepositoryTab.DotCom

  private selectedBranchesTab = BranchesTab.Branches
  private selectedTheme = ApplicationTheme.System
  private currentTheme: ApplicableTheme = ApplicationTheme.Light
  private appearanceCustomization = getAppearanceCustomization()
  private scheduledBaseAppearanceCustomization = this.appearanceCustomization
  private scheduledSettingsValue: IScheduledSettingsValue | null = null
  private scheduledThemeOverride: ApplicationTheme | null = null
  private readonly scheduledSettingsRuntime: ScheduledSettingsRuntime
  private scheduledThemeApplyVersion = 0
  private appearanceCustomizationMutationVersion = 0
  private repositoryAppearanceOverrides: IRepositoryAppearanceOverrides = {}
  private selectedTabSize = tabSizeDefault
  private showRecentRepositories = true
  private showBranchNameInRepoList = defaultShowBranchNameInRepoListSetting

  private useWindowsOpenSSH: boolean = false

  /** Whether debug-level lines reach the log file and the log history. */
  private verboseLogging: boolean = false

  private showCommitLengthWarning: boolean = showCommitLengthWarningDefault

  private hasUserViewedStash = false

  private repositoryIndicatorsEnabled: boolean

  /** Which step the user needs to complete next in the onboarding tutorial */
  private currentOnboardingTutorialStep = TutorialStep.NotApplicable
  private readonly tutorialAssessor: OnboardingTutorialAssessor

  private currentDragElement: DragElement | null = null
  private lastThankYou: ILastThankYou | undefined

  private useCustomEditor: boolean = false
  private customEditor: ICustomIntegration | null = null

  private useCustomShell: boolean = false
  private customShell: ICustomIntegration | null = null
  private branchPresetScript: ICustomIntegration | null = null

  private showCIStatusPopover: boolean = false

  /** A service for managing the stack of open popups */
  private popupManager = new PopupManager()

  private pullRequestSuggestedNextAction:
    | PullRequestSuggestedNextAction
    | undefined = undefined

  private showDiffCheckMarks: boolean = showDiffCheckMarksDefault
  private alwaysShowWorktreeList: boolean = false

  private preferAbsoluteDates: boolean = false
  private branchSortOrder = DefaultBranchSortOrder

  private cachedRepoRulesets = new Map<number, IAPIRepoRuleset>()

  private underlineLinks: boolean = underlineLinksDefault

  private commitMessageGenerationDisclaimerLastSeen: number | null = null
  private commitMessageGenerationButtonClicked: boolean = false

  private copilotConflictResolutionDisclaimerLastSeen: number | null = null
  private copilotConflictResolutionClickCount: number = 0

  private alwaysUseCopilotForConflictResolution: boolean = false

  private showChangesFilter: boolean = false

  private selectedCopilotModels: CopilotModelSelections = {}
  private copilotModels: ReadonlyArray<Model> | null = null
  private selectedCopilotModelsByAccount: ReadonlyMap<
    string,
    CopilotModelSelections
  > = new Map()
  private copilotModelsByAccount: CopilotModelsByAccount = new Map()
  private readonly copilotModelsRequestGeneration = new Map<string, number>()
  private copilotQuotaSnapshots: CopilotQuotaSnapshots | null = null
  private copilotQuotaSnapshotsByAccount: CopilotQuotaSnapshotsByAccount =
    new Map()
  private copilotQuotaStatesByAccount: CopilotQuotaStatesByAccount = new Map()
  private readonly copilotQuotaRequestGeneration = new Map<string, number>()
  private byokProviders: ReadonlyArray<IBYOKProvider> = []

  /** Mirror of the notification centre store's state (see NotificationCentreStore). */
  private notifications: ReadonlyArray<INotificationEntry> = []
  private unreadNotificationCount = 0
  private isNotificationCentreOpen = false

  /** Non-modal acknowledgement-only errors, newest at the bottom of the stack. */
  private errorNotices: ReadonlyArray<IErrorNotice> = []
  private errorPresentationStyle = getErrorPresentationStyle()
  private readonly repositoryLockRemovalInFlight = new Set<number>()
  private readonly gitAutoFixInFlight = new Set<string>()
  private readonly copilotConflictMutationTails = new Map<
    string,
    Promise<void>
  >()
  private static readonly maxCopilotConflictApplicationSummaryChars = 2048

  /**
   * Latest-wins cloud-compression policy reconciliation, one queue per
   * checkout. A toggle arriving while an older pass waits or runs replaces its
   * generation; the worker drains the replacement before releasing the shared
   * commit/materialize gate.
   */
  private cheapLfsWorkflowReconciles = new Map<
    string,
    ICheapLfsWorkflowReconcileState
  >()

  /**
   * Repositories whose commit-provenance annotation pass is running right now,
   * and the chain a later pass queues behind. The pass is deliberately not
   * awaited by the commit flow, so without this two passes could relabel assets
   * in the same release buckets at once and invalidate each other's reviews.
   */
  private cheapLfsAnnotations: InFlightGuardState = EmptyInFlightGuard
  private readonly cheapLfsAnnotationChain = new Map<string, Promise<void>>()

  /** Coordinates cloning many repositories at once (see BatchCloneStore). */
  private readonly batchCloneStore: BatchCloneStore
  private batchCloneState: IBatchCloneState | null = null
  private readonly autoCloneStore: AutoCloneStore
  private deferredStartupGeneration = 0
  private deferredStartupShutdown = false
  private rendererShutdownFlush: Promise<void> | null = null
  private rendererShutdownResume: IRendererShutdownResumeFlight | null = null
  private resumeBatchCloneAfterCancelledShutdown = false

  /** Account-bound Releases coordinator backing the cheap-LFS delegations. */
  private readonly githubReleasesStore: GitHubReleasesStore

  /** Injectable, secret-owning production boundary for OCI registry sessions. */
  private readonly cheapLfsOciSessionRunner: typeof withCheapLfsOciRuntimeForRepository
  private readonly cheapLfsDockerHubCapabilityProbe: () => Promise<boolean>

  /** Exact-account GitLab merge-request coordinator. */
  private readonly gitLabMergeRequestStore: GitLabMergeRequestStore

  /** Accounts already audited for missing OAuth scopes this session. */
  private readonly scopeAuditedAccounts = new Set<string>()

  public constructor(
    private readonly gitHubUserStore: GitHubUserStore,
    private readonly cloningRepositoriesStore: CloningRepositoriesStore,
    private readonly issuesStore: IssuesStore,
    private readonly statsStore: StatsStore,
    private readonly signInStore: SignInStore,
    private readonly accountsStore: AccountsStore,
    private readonly repositoriesStore: RepositoriesStore,
    private readonly pullRequestCoordinator: PullRequestCoordinator,
    private readonly repositoryStateCache: RepositoryStateCache,
    private readonly apiRepositoriesStore: ApiRepositoriesStore,
    private readonly notificationsStore: NotificationsStore,
    private readonly copilotStore: CopilotStore,
    private readonly notificationCentreStore: NotificationCentreStore,
    private readonly notificationAutomationStore: NotificationAutomationStore,
    private readonly logStore: LogStore,
    private readonly elementAppearanceCoordinator?: ElementAppearanceCoordinator,
    cheapLfsOciSessionRunner?: typeof withCheapLfsOciRuntimeForRepository,
    cheapLfsDockerHubCapabilityProbe?: () => Promise<boolean>
  ) {
    super()

    this.scheduledSettingsRuntime = new ScheduledSettingsRuntime({
      fetchAPI: fetchScheduledSettingsAPI,
      fetchHomeAssistant: fetchHomeAssistantState,
      onEffectiveValueChanged: value => this.applyScheduledSettingsValue(value),
      onError: error => {
        log.error(
          'A scheduled settings source could not be read.',
          error instanceof Error ? error : new Error(String(error))
        )
      },
    })

    // Fire user-defined automations for genuinely new notifications. The trigger
    // is installed here (rather than inside the Electron-free notification store)
    // because running an action requires rule storage and main-process IPC.
    this.notificationCentreStore.setAutomationTrigger(entry =>
      this.runNotificationAutomations(entry)
    )

    // The idle repack for large repositories reports through the notification
    // centre so the "Repack large repositories when idle" setting has visible,
    // non-blocking behavior (progress and outcome are toasts, never dialogs).
    setLargeRepositoryRepackObserver(event => {
      const name = event.repository.name
      if (event.phase === 'started') {
        this.postNotification({
          kind: 'info',
          title: t('largeRepo.repack.progressTitle'),
          body: t('largeRepo.repack.progressBody', { name }),
        })
      } else if (event.phase === 'ok') {
        this.postNotification({
          kind: 'info',
          title: t('largeRepo.repack.successTitle'),
          body: t('largeRepo.repack.successBody', { name }),
        })
      } else {
        this.postNotification({
          kind: 'app-error',
          title: t('largeRepo.repack.failedTitle'),
          body: t('largeRepo.repack.failedBody', {
            name,
            error: event.error ?? 'unknown error',
          }),
        })
      }
    })

    this.batchCloneStore = new BatchCloneStore(
      this.cloningRepositoriesStore,
      undefined,
      undefined,
      new FileBatchCloneStagingManager()
    )
    this.githubReleasesStore = new GitHubReleasesStore(this.accountsStore)
    this.cheapLfsOciSessionRunner =
      cheapLfsOciSessionRunner ?? withCheapLfsOciRuntimeForRepository
    this.cheapLfsDockerHubCapabilityProbe =
      cheapLfsDockerHubCapabilityProbe ?? probeCheapLfsDockerHubCapability
    this.gitLabMergeRequestStore = new GitLabMergeRequestStore(
      this.accountsStore
    )
    this.autoCloneStore = new AutoCloneStore({
      getAccounts: () => this.accounts,
      getApiRepositories: () => this.apiRepositoriesStore.getState(),
      isRepositoryTracked: this.isAutoCloneRepositoryTracked,
      refreshRepositories: account =>
        this.apiRepositoriesStore.loadAll(account),
      startBackgroundBatch: this.startBackgroundAutoCloneBatch,
      notify: (title, body) =>
        this.postNotification({ kind: 'clone-batch', title, body }),
    })

    this.showWelcomeFlow = !hasShownWelcomeFlow()

    if (__WIN32__) {
      const useWindowsOpenSSH = getBoolean(UseWindowsOpenSSHKey)

      // If the user never selected whether to use Windows OpenSSH or not, use it
      // by default if we have to show the welcome flow (i.e. if it's a new install)
      if (useWindowsOpenSSH === undefined) {
        this._setUseWindowsOpenSSH(this.showWelcomeFlow)
      } else {
        this.useWindowsOpenSSH = useWindowsOpenSSH
      }
    }

    this.verboseLogging = getBoolean(verboseLoggingKey, false)
    this.applyVerboseLogging()

    this.gitStoreCache = new GitStoreCache(
      shell,
      this.statsStore,
      (repo, store) => this.onGitStoreUpdated(repo, store),
      error => this.emitError(error)
    )

    window.addEventListener('resize', () => {
      this.updateResizableConstraints()
      this.emitUpdate()

      // Auto-fit is driven by the zoom-invariant content size the main process
      // delivers (see onWindowContentSizeChanged). We deliberately do NOT feed
      // this renderer 'resize' into the recompute once that channel is alive —
      // applying a zoom fires a resize, and recomputing from the post-zoom
      // `innerWidth` here is exactly what caused the vibration. Until the first
      // content-size delivery proves the channel is alive we fall back to the
      // viewport so auto-fit still works (e.g. in tests or a stale main process).
      if (this.lastContentSize === null) {
        this.scheduleRecomputeAutoFit()
      }
    })

    this.initializeWindowState()
    this.initializeZoomFactor()
    this.wireupIpcEventHandlers()
    this.wireupStoreEventHandlers()
    getAppMenu()
    this.tutorialAssessor = new OnboardingTutorialAssessor(
      this.getResolvedExternalEditor
    )

    // We're considering flipping the default value and have new users
    // start off with repository indicators disabled. As such we'll start
    // persisting the current default to localstorage right away so we
    // can change the default in the future without affecting current
    // users.
    if (getBoolean(repositoryIndicatorsEnabledKey) === undefined) {
      setBoolean(repositoryIndicatorsEnabledKey, true)
    }

    this.repositoryIndicatorsEnabled =
      getBoolean(repositoryIndicatorsEnabledKey) ?? true
    this.showRecentRepositories = getBoolean(showRecentRepositoriesKey) ?? true
    this.showBranchNameInRepoList =
      getEnum(showBranchNameInRepoListKey, ShowBranchNameInRepoListSetting) ??
      defaultShowBranchNameInRepoListSetting

    this.repositoryIndicatorUpdater = new RepositoryIndicatorUpdater(
      this.getRepositoriesForIndicatorRefresh,
      this.refreshIndicatorForRepository
    )

    window.setTimeout(() => {
      if (this.repositoryIndicatorsEnabled) {
        this.repositoryIndicatorUpdater.start()
      }
    }, InitialRepositoryIndicatorTimeout)

    API.onTokenInvalidated(this.onTokenInvalidated)

    this.notificationsStore.onChecksFailedNotification(
      this.onChecksFailedNotification
    )

    this.notificationsStore.onPullRequestReviewSubmitNotification(
      this.onPullRequestReviewSubmitNotification
    )

    this.notificationsStore.onPullRequestCommentNotification(
      this.onPullRequestCommentNotification
    )

    onShowInstallingUpdate(this.onShowInstallingUpdate)
  }

  private initializeWindowState = async () => {
    const currentWindowState = await getCurrentWindowState()
    if (currentWindowState === undefined) {
      return
    }

    this.windowState = currentWindowState
  }

  private initializeZoomFactor = async () => {
    // Recover the user's chosen scale as the *base*. On WIN32 after an update
    // chromium resets zoomFactor to 1, so getWindowZoomFactor restores the
    // locally stored value; we treat whatever we get as the base (free
    // migration — the old applied-zoom value becomes the new base).
    const recovered = await this.getWindowZoomFactor()
    this.zoomBaseFactor = clampZoom(
      getFloatNumber(zoomFactorKey, recovered ?? 1)
    )
    this.autoFitZoomEnabled = getBoolean(autoFitZoomEnabledKey, true)

    // Seed the applied value with the base so the first auto-fit computation has
    // a sensible currently-applied zoom to reconstruct DIPs from.
    this.windowZoomFactor = this.zoomBaseFactor

    // Compute the initial auto-fit multiplier from the current window size, then
    // force-apply the effective zoom once (bypassing the epsilon guard) so the
    // saved base and any shrink take effect on startup regardless of chromium's
    // current zoom state.
    if (this.autoFitZoomEnabled) {
      const dipW = window.innerWidth * this.windowZoomFactor
      const dipH = window.innerHeight * this.windowZoomFactor
      this.autoFitMultiplier = computeAutoFitMultiplier(
        dipW,
        dipH,
        this.zoomBaseFactor
      )
    } else {
      this.autoFitMultiplier = 1
    }

    const effective = this.computeEffectiveZoom()
    this.windowZoomFactor = effective
    setWindowZoomFactor(effective)
    this.updateResizableConstraints()
    this.emitUpdate()
  }

  /** The effective zoom = base × (auto-fit multiplier when enabled), clamped. */
  private computeEffectiveZoom(): number {
    const multiplier = this.autoFitZoomEnabled ? this.autoFitMultiplier : 1
    return clampZoom(this.zoomBaseFactor * multiplier)
  }

  /**
   * The zoom-invariant device-independent size auto-fit is computed from.
   *
   * We prefer the main-process content bounds delivered over
   * 'window-content-size-changed': `getContentSize` does NOT change when we
   * change the renderer zoom (and is unaffected by the page's own scrollbars),
   * so it's a true fixed point — recomputing after applying a zoom yields the
   * same input and therefore the same result, which is what stops the vibration.
   *
   * Before the first delivery we fall back to the renderer viewport. Note that
   * `innerWidth × appliedZoom` is only zoom-invariant while our belief matches
   * Chromium's actual (post-rounding) zoom; that fragility is exactly why the
   * main-process size is preferred once it arrives.
   */
  private getAutoFitDipSize(): { width: number; height: number } {
    if (this.lastContentSize !== null) {
      return this.lastContentSize
    }
    const applied = this.windowZoomFactor
    return {
      width: window.innerWidth * applied,
      height: window.innerHeight * applied,
    }
  }

  /**
   * Push the current effective zoom into the single sink (webContents via
   * setWindowZoomFactor). No-ops when the newly resolved zoom is within the
   * epsilon of what's applied (the hysteresis that makes the resize → apply →
   * resize sequence an idempotent fixed point). A drained apply budget clamps to
   * the last value rather than continue flipping. Does NOT persist — only the
   * base is persisted, when it changes.
   */
  private applyEffectiveZoom() {
    const { width, height } = this.getAutoFitDipSize()
    const next = resolveEffectiveZoom(
      width,
      height,
      this.zoomBaseFactor,
      this.windowZoomFactor,
      this.autoFitZoomEnabled
    )
    // resolveEffectiveZoom returns the current value unchanged when within the
    // epsilon, so an identity check cleanly detects the no-op case.
    if (next === this.windowZoomFactor) {
      return
    }
    if (this.autoFitApplyBudget <= 0) {
      log.warn(
        'Auto-fit zoom stopped re-applying for one window size to avoid oscillation'
      )
      return
    }
    this.autoFitApplyBudget -= 1
    this.windowZoomFactor = next
    setWindowZoomFactor(next)
    this.updateResizableConstraints()
    this.emitUpdate()
  }

  /**
   * Recompute the auto-fit multiplier from the (zoom-invariant) window size and
   * apply the resulting effective zoom. Refills the convergence budget on a
   * genuine input change — a resize, a new base, or an auto-fit toggle — but not
   * on a self-triggered re-entry with the same input, which is what bounds any
   * residual oscillation should we ever be running on the viewport fallback.
   */
  private recomputeAutoFit() {
    const { width, height } = this.getAutoFitDipSize()

    const dipChanged =
      this.lastAutoFitDip === null ||
      Math.abs(this.lastAutoFitDip.width - width) > 0.5 ||
      Math.abs(this.lastAutoFitDip.height - height) > 0.5
    if (
      dipChanged ||
      this.zoomBaseFactor !== this.lastAutoFitBase ||
      this.autoFitZoomEnabled !== this.lastAutoFitEnabled
    ) {
      this.autoFitApplyBudget = MaxAutoFitAppliesPerInput
    }
    this.lastAutoFitDip = { width, height }
    this.lastAutoFitBase = this.zoomBaseFactor
    this.lastAutoFitEnabled = this.autoFitZoomEnabled

    this.autoFitMultiplier = this.autoFitZoomEnabled
      ? computeAutoFitMultiplier(width, height, this.zoomBaseFactor)
      : 1
    this.applyEffectiveZoom()
  }

  /**
   * Debounce an auto-fit recompute so a burst of size events settles into a
   * single computation.
   */
  private scheduleRecomputeAutoFit() {
    if (this.zoomResizeDebounceId !== null) {
      window.clearTimeout(this.zoomResizeDebounceId)
    }
    this.zoomResizeDebounceId = window.setTimeout(() => {
      this.zoomResizeDebounceId = null
      this.recomputeAutoFit()
    }, AutoFitDebounceMs)
  }

  /**
   * Consume a zoom-invariant window content size delivered by the main process.
   * This is the sole driver of auto-fit once the channel is alive; because the
   * value is independent of the applied zoom, feeding it back through the
   * recompute is a fixed point and cannot oscillate.
   */
  private onWindowContentSizeChanged(width: number, height: number) {
    if (!(width > 0) || !(height > 0)) {
      return
    }
    this.lastContentSize = { width, height }
    this.scheduleRecomputeAutoFit()
  }

  /** Step the scale base up one notch on the zoom ladder. */
  public _zoomIn = () => {
    this._setZoomBaseFactor(stepZoom(this.zoomBaseFactor, 'in'))
  }

  /** Step the scale base down one notch on the zoom ladder. */
  public _zoomOut = () => {
    this._setZoomBaseFactor(stepZoom(this.zoomBaseFactor, 'out'))
  }

  /** Reset the scale base to 100%. */
  public _zoomReset = () => {
    this._setZoomBaseFactor(1)
  }

  /** Set the scale base (slider value), persist it, and re-derive the applied zoom. */
  public _setZoomBaseFactor = (factor: number) => {
    const base = clampZoom(factor)
    if (base === this.zoomBaseFactor) {
      return
    }
    this.zoomBaseFactor = base
    setNumber(zoomFactorKey, base)
    // Re-derive the multiplier against the new base, then apply.
    this.recomputeAutoFit()
    // Always emit so the (controlled) scale slider reflects the new base even
    // when the applied effective zoom didn't cross the epsilon (e.g. auto-fit
    // floor is already clamping).
    this.emitUpdate()
  }

  /** Toggle whether auto-fit is applied, persist it, and re-derive. */
  public _setAutoFitZoomEnabled = (enabled: boolean) => {
    if (enabled === this.autoFitZoomEnabled) {
      return
    }
    this.autoFitZoomEnabled = enabled
    setBoolean(autoFitZoomEnabledKey, enabled)
    this.recomputeAutoFit()
    // Always emit so the auto-fit checkbox reflects the new value even when the
    // applied effective zoom didn't change.
    this.emitUpdate()
  }

  /**
   * On Windows OS, whenever a user toggles their zoom factor, chromium stores it
   * in their `%AppData%/Roaming/GitHub Desktop/Preferences.js` denoted by the
   * file path to the application. That file path contains the apps version.
   * Thus, on every update, the users set zoom level gets reset as there is not
   * defined value for the current app version.
   * */
  private async getWindowZoomFactor() {
    const zoomFactor = await getCurrentWindowZoomFactor()
    // One is the default value, we only care about checking the locally stored
    // value if it is one because that is the default value after an
    // update
    if (zoomFactor !== 1 || !__WIN32__) {
      return zoomFactor
    }

    const locallyStoredZoomFactor = getFloatNumber(zoomFactorKey)
    if (
      locallyStoredZoomFactor !== undefined &&
      locallyStoredZoomFactor !== zoomFactor
    ) {
      setWindowZoomFactor(locallyStoredZoomFactor)
      return locallyStoredZoomFactor
    }

    return zoomFactor
  }

  private onTokenInvalidated = (endpoint: string, token: string) => {
    // Several accounts can be signed in on the same host, so the endpoint on
    // its own does not say whose credential died. Resolving by endpoint
    // position used to pick whichever account sorted first and then bail on the
    // token mismatch, which meant an invalidated token belonging to any account
    // but the first signed nobody out at all — the app carried on using the
    // dead credential and re-prompting forever.
    //
    // The token the failing request was made with is the identity. Matching on
    // it signs out exactly the affected account and leaves every other account
    // on the host signed in.
    const account = getAccountForEndpointAndToken(
      this.accounts,
      endpoint,
      token
    )

    if (account === null) {
      // No signed-in account on this endpoint holds this credential any more.
      // Either it was already replaced by a re-authorization or the account is
      // already signed out; invalidating an active account here would be worse
      // than doing nothing.
      log.warn(
        `Token for ${endpoint} invalidated but no signed-in account holds it`
      )
      return
    }

    // If the token was invalidated for an account, sign out from that account
    this._removeAccount(account)

    this._showPopup({
      type: PopupType.InvalidatedToken,
      account,
    })
  }

  private onShowInstallingUpdate = () => {
    this._showPopup({
      type: PopupType.InstallingUpdate,
    })
  }

  /** Figure out what step of the tutorial the user needs to do next */
  private async updateCurrentTutorialStep(
    repository: Repository
  ): Promise<void> {
    const currentStep = await this.tutorialAssessor.getCurrentStep(
      repository.isTutorialRepository,
      this.repositoryStateCache.get(repository)
    )
    // only emit an update if its changed
    if (currentStep !== this.currentOnboardingTutorialStep) {
      this.currentOnboardingTutorialStep = currentStep
      log.info(`Current tutorial step is now ${currentStep}`)
      this.recordTutorialStepCompleted(currentStep)
      this.emitUpdate()
    }
  }

  private recordTutorialStepCompleted(step: TutorialStep): void {
    if (!isValidTutorialStep(step)) {
      return
    }

    this.statsStore.recordHighestTutorialStepCompleted(
      orderedTutorialSteps.indexOf(step)
    )

    switch (step) {
      case TutorialStep.PickEditor:
        // don't need to record anything for the first step
        break
      case TutorialStep.CreateBranch:
        this.statsStore.recordTutorialEditorInstalled()
        break
      case TutorialStep.EditFile:
        this.statsStore.recordTutorialBranchCreated()
        break
      case TutorialStep.MakeCommit:
        this.statsStore.recordTutorialFileEdited()
        break
      case TutorialStep.PushBranch:
        this.statsStore.recordTutorialCommitCreated()
        break
      case TutorialStep.OpenPullRequest:
        this.statsStore.recordTutorialBranchPushed()
        break
      case TutorialStep.AllDone:
        this.statsStore.recordTutorialPrCreated()
        this.statsStore.recordTutorialCompleted()
        break
      case TutorialStep.Announced:
        // don't need to record anything for announcment
        break
      default:
        assertNever(step, 'Unaccounted for step type')
    }
  }

  public async _resumeTutorial(repository: Repository) {
    this.tutorialAssessor.resumeTutorial()
    await this.updateCurrentTutorialStep(repository)
  }

  public async _pauseTutorial(repository: Repository) {
    this.tutorialAssessor.pauseTutorial()
    await this.updateCurrentTutorialStep(repository)
  }

  /** Call via `Dispatcher` when the user opts to skip the pick editor step of the onboarding tutorial */
  public async _skipPickEditorTutorialStep(repository: Repository) {
    this.tutorialAssessor.skipPickEditor()
    await this.updateCurrentTutorialStep(repository)
  }

  /**
   * Call  via `Dispatcher` when the user has either created a pull request or opts to
   * skip the create pull request step of the onboarding tutorial
   */
  public async _markPullRequestTutorialStepAsComplete(repository: Repository) {
    this.tutorialAssessor.markPullRequestTutorialStepAsComplete()
    await this.updateCurrentTutorialStep(repository)
  }

  public async _markTutorialCompletionAsAnnounced(repository: Repository) {
    this.tutorialAssessor.markTutorialCompletionAsAnnounced()
    await this.updateCurrentTutorialStep(repository)
  }

  private wireupIpcEventHandlers() {
    ipcRenderer.on('accounts-changed', () => {
      this.accountsStore
        .reloadFromStore()
        .catch(error =>
          log.error('Failed to reload accounts from another window', error)
        )
    })

    ipcRenderer.on('window-state-changed', (_, windowState) => {
      this.windowState = windowState
      this.emitUpdate()
    })

    ipcRenderer.on('zoom-factor-changed', (event: any, zoomFactor: number) => {
      this.onWindowZoomFactorChanged(zoomFactor)
    })

    ipcRenderer.on(
      'window-content-size-changed',
      (_, width: number, height: number) => {
        this.onWindowContentSizeChanged(width, height)
      }
    )

    ipcRenderer.on('app-menu', (_, menu) => this.setAppMenu(menu))
  }

  private wireupStoreEventHandlers() {
    window.addEventListener(SchoolModeChangedEvent, this.onSchoolModeChanged)
    this.elementAppearanceCoordinator?.onDidUpdate(state => {
      this.scheduledBaseAppearanceCustomization = state.appearance
      this.applyScheduledSettingsValue(this.scheduledSettingsValue)
    })
    this.elementAppearanceCoordinator?.onDidError(error =>
      this.emitError(error)
    )

    this.gitHubUserStore.onDidUpdate(() => {
      this.emitUpdate()
    })

    this.notificationCentreStore.onDidUpdate(state => {
      this.notifications = state.entries
      this.unreadNotificationCount = state.unreadCount
      this.isNotificationCentreOpen = state.isOpen
      this.emitUpdate()
    })

    this.cloningRepositoriesStore.onDidUpdate(() => {
      this.autoCloneStore.dataChanged()
      this.emitUpdate()
    })

    this.cloningRepositoriesStore.onDidError(e => this.emitError(e))
    this.cloningRepositoriesStore.onDidSkipSubmodules(path => {
      this.postNotification({
        kind: 'clone-batch',
        title: t('cloneRecovery.submodulesIncompleteTitle'),
        body: t('cloneRecovery.submodulesIncompleteBody', { path }),
      })
    })

    this.batchCloneStore.onDidUpdate(state => {
      this.batchCloneState = state
      this.autoCloneStore.dataChanged()
      this.emitUpdate()
    })
    this.batchCloneStore.onDidError(error => this.emitError(error))

    this.signInStore.onDidAuthenticate(account => this._addAccount(account))
    this.signInStore.onDidUpdate(() => this.emitUpdate())
    this.signInStore.onDidError(error => this.emitError(error))

    this.accountsStore.onDidUpdate(accounts => {
      this.accounts = accounts
      const accountKeys = new Set(accounts.map(getCopilotAccountCacheKey))
      this.selectedCopilotModelsByAccount = new Map(
        [...this.selectedCopilotModelsByAccount].filter(([key]) =>
          accountKeys.has(key)
        )
      )
      this.saveCopilotModelSelectionsByAccount()
      this.syncCopilotModelsFromCache()
      this.updateCopilotModelsForCurrentAccount()
      this.updateCopilotQuotaSnapshotsForCurrentAccounts()
      const endpointTokens = accounts.map<EndpointToken>(account => ({
        endpoint: account.endpoint,
        token: account.token,
        accountKey: getAccountKey(account),
      }))

      updateAccounts(endpointTokens)

      // Account updates are background state refreshes. A temporarily
      // unavailable provider must not become an unhandled renderer rejection
      // (and therefore a generic red toast) while an unrelated action runs.
      void this.refreshSelectedRepositoryAfterAccountChange().catch(error =>
        log.warn(
          'Could not refresh the selected repository after an account update.',
          error
        )
      )
      this.autoCloneStore.dataChanged()

      this.emitUpdate()
    })
    this.accountsStore.onDidError(error => this.emitError(error))

    this.repositoriesStore.onDidUpdate(updateRepositories => {
      this.repositories = updateRepositories
      this.updateRepositorySelectionAfterRepositoriesChanged()
      this.autoCloneStore.dataChanged()
      this.emitUpdate()
    })

    this.pullRequestCoordinator.onPullRequestsChanged((repo, pullRequests) =>
      this.onPullRequestChanged(repo, pullRequests)
    )
    this.pullRequestCoordinator.onIsLoadingPullRequests(
      (repository, isLoadingPullRequests) => {
        this.repositoryStateCache.updateBranchesState(repository, () => {
          return { isLoadingPullRequests }
        })
        this.emitUpdate()
      }
    )

    this.apiRepositoriesStore.onDidUpdate(() => {
      this.autoCloneStore.dataChanged()
      this.emitUpdate()
    })
    this.apiRepositoriesStore.onDidError(error => this.emitError(error))

    // updateStore is a global, App.tsx handles most of it but we carry the
    // UpdateState in the AppState so we need to emit whenever it updates.
    updateStore.onDidChange(() => this.emitUpdate())

    this.copilotStore.onDidUpdate(() => {
      this.syncCopilotModelsFromCache()
      this.emitUpdate()
    })
  }

  private scheduledThemeToApplicationTheme(
    theme: ScheduledTheme
  ): ApplicationTheme {
    switch (theme) {
      case 'light':
        return ApplicationTheme.Light
      case 'dark':
        return ApplicationTheme.Dark
      case 'system':
        return ApplicationTheme.System
    }
  }

  private onSchoolModeChanged = () => {
    this.applyScheduledSettingsValue(this.scheduledSettingsValue)
  }

  /** Apply a schedule as a reversible overlay on the user's stored values. */
  private applyScheduledSettingsValue(
    value: IScheduledSettingsValue | null
  ): void {
    this.scheduledSettingsValue = value
    const base = this.scheduledBaseAppearanceCustomization
    this.appearanceCustomization = normalizeAppearanceCustomization({
      ...base,
      ...(value?.appearance ?? {}),
      languageMode: isSchoolModeEnabled()
        ? 'english'
        : value?.languageMode ?? base.languageMode,
    })

    this.scheduledThemeOverride =
      value?.theme === undefined
        ? null
        : this.scheduledThemeToApplicationTheme(value.theme)
    const effectiveTheme = this.scheduledThemeOverride ?? this.selectedTheme
    const themeApplyVersion = ++this.scheduledThemeApplyVersion
    if (effectiveTheme === ApplicationTheme.System) {
      setNativeThemeSource('system')
      void getCurrentlyAppliedTheme().then(theme => {
        if (themeApplyVersion === this.scheduledThemeApplyVersion) {
          this.currentTheme = theme
          this.emitUpdate()
        }
      })
    } else {
      setNativeThemeSource(effectiveTheme)
      this.currentTheme = effectiveTheme
    }
    this.emitUpdate()
  }

  private getCopilotSettingsAccounts(): ReadonlyArray<Account> {
    return this.accounts.filter(account => isCopilotAccountEligible(account))
  }

  private syncCopilotModelsFromCache(): void {
    const accounts = this.getCopilotSettingsAccounts()
    const byAccount = new Map<string, ReadonlyArray<Model> | null>()
    for (const account of accounts) {
      byAccount.set(
        getCopilotAccountCacheKey(account),
        this.copilotStore.getCachedModelList(account)
      )
    }
    this.copilotModelsByAccount = byAccount
    const account = accounts[0]

    if (account === undefined) {
      this.copilotModels = null
      return
    }

    this.copilotModels = this.copilotStore.getCachedModelList(account)

    const quotaByAccount = new Map<string, CopilotQuotaSnapshots | null>()
    const quotaStatesByAccount = new Map<
      string,
      ReturnType<CopilotStore['getQuotaSnapshotState']>
    >()
    for (const quotaAccount of accounts) {
      const key = getCopilotAccountCacheKey(quotaAccount)
      quotaByAccount.set(
        key,
        this.copilotStore.getCachedQuotaSnapshots(quotaAccount)
      )
      quotaStatesByAccount.set(
        key,
        this.copilotStore.getQuotaSnapshotState(quotaAccount)
      )
    }
    this.copilotQuotaSnapshotsByAccount = quotaByAccount
    this.copilotQuotaStatesByAccount = quotaStatesByAccount
    this.copilotQuotaSnapshots =
      quotaByAccount.get(getCopilotAccountCacheKey(account)) ?? null
  }

  private updateCopilotModelsForCurrentAccount(): void {
    const accounts = this.getCopilotSettingsAccounts()

    if (
      accounts.length === 0 ||
      accounts.every(
        account => this.copilotStore.getCachedModelList(account) !== null
      )
    ) {
      return
    }

    this.fetchCopilotModelsForCurrentAccounts().catch(e => {
      log.warn(
        'AppStore: Failed to fetch Copilot models after account update',
        e
      )
    })
  }

  private updateCopilotQuotaSnapshotsForCurrentAccounts(): void {
    const accounts = this.getCopilotSettingsAccounts()
    if (
      accounts.length === 0 ||
      accounts.every(
        account => this.copilotStore.getCachedQuotaSnapshots(account) !== null
      )
    ) {
      return
    }

    this.fetchCopilotQuotaSnapshotsForCurrentAccounts().catch(e => {
      log.warn(
        'AppStore: Failed to fetch Copilot quota snapshots after account update',
        e
      )
    })
  }

  /** Load the emoji from disk. */
  public async loadEmoji() {
    const rootDir = await getAppPath()
    readEmoji(rootDir)
      .then(emoji => {
        this.emoji = emoji
        this.emitUpdate()
      })
      .catch(err => {
        log.warn(`Unexpected issue when trying to read emoji into memory`, err)
      })
  }

  protected emitUpdate() {
    // If the window is hidden then we won't get an animation frame, but there
    // may still be work we wanna do in response to the state change. So
    // immediately emit the update.
    if (this.windowState === 'hidden') {
      this.emitUpdateNow()
      return
    }

    if (this.emitQueued) {
      return
    }

    this.emitQueued = true

    window.requestAnimationFrame(() => {
      this.emitUpdateNow()
    })
  }

  private emitUpdateNow() {
    this.emitQueued = false
    const state = this.getState()

    super.emitUpdate(state)
    updateMenuState(state, this.appMenu)
  }

  /**
   * Called when an *external* zoom change is reported (e.g. a pinch gesture on
   * platforms that surface it). AppStore is the single owner of the applied
   * zoom, so we treat such a change as a change to the user's scale base and
   * re-derive the effective zoom from there. Changes that match our currently
   * applied value (within the epsilon) are ignored to avoid re-entrancy from
   * our own setWindowZoomFactor writes.
   */
  private onWindowZoomFactorChanged(zoomFactor: number) {
    if (Math.abs(zoomFactor - this.windowZoomFactor) <= EffectiveZoomEpsilon) {
      return
    }
    this._setZoomBaseFactor(zoomFactor)
  }

  private getSelectedState(): PossibleSelections | null {
    const repository = this.selectedRepository
    if (!repository) {
      return null
    }

    if (repository instanceof CloningRepository) {
      const progress =
        this.cloningRepositoriesStore.getRepositoryState(repository)
      if (!progress) {
        return null
      }

      return {
        type: SelectionType.CloningRepository,
        repository,
        progress,
      }
    }

    if (repository.missing) {
      return { type: SelectionType.MissingRepository, repository }
    }

    return {
      type: SelectionType.Repository,
      repository,
      state: this.repositoryStateCache.get(repository),
    }
  }

  public getState(): IAppState {
    const repositories = [
      ...this.repositories,
      ...this.cloningRepositoriesStore.repositories,
    ]

    return {
      accounts: this.accounts,
      automationSettings: this.automationSettings,
      repositories,
      addRepositoriesProgress: this.addRepositoriesProgress,
      cheapLfsRestore: this.cheapLfsRestore,
      batchCloneFinalizing: this.batchCloneFinalizing,
      recentRepositories: this.recentRepositories,
      localRepositoryStateLookup: this.localRepositoryStateLookup,
      windowState: this.windowState,
      windowZoomFactor: this.windowZoomFactor,
      zoomBaseFactor: this.zoomBaseFactor,
      autoFitZoomEnabled: this.autoFitZoomEnabled,
      appIsFocused: this.appIsFocused,
      selectedState: this.getSelectedState(),
      signInState: this.signInStore.getState(),
      currentPopup: this.popupManager.currentPopup,
      allPopups: this.popupManager.allPopups,
      currentFoldout: this.currentFoldout,
      errorCount: this.popupManager.getPopupsOfType(PopupType.Error).length,
      showWelcomeFlow: this.showWelcomeFlow,
      focusCommitMessage: this.focusCommitMessage,
      emoji: this.emoji,
      sidebarWidth: this.sidebarWidth,
      branchDropdownWidth: this.branchDropdownWidth,
      worktreeDropdownWidth: this.worktreeDropdownWidth,
      pushPullButtonWidth: this.pushPullButtonWidth,
      commitSummaryWidth: this.commitSummaryWidth,
      stashedFilesWidth: this.stashedFilesWidth,
      pullRequestFilesListWidth: this.pullRequestFileListWidth,
      appMenuState: this.appMenu ? this.appMenu.openMenus : [],
      highlightAccessKeys: this.highlightAccessKeys,
      isUpdateAvailableBannerVisible: this.isUpdateAvailableBannerVisible,
      isUpdateShowcaseVisible: this.isUpdateShowcaseVisible,
      currentBanner: this.currentBanner,
      askToMoveToApplicationsFolderSetting:
        this.askToMoveToApplicationsFolderSetting,
      useExternalCredentialHelper: this.useExternalCredentialHelper,
      askForConfirmationOnRepositoryRemoval:
        this.askForConfirmationOnRepositoryRemoval,
      askForConfirmationOnDiscardChanges: this.confirmDiscardChanges,
      askForConfirmationOnDiscardChangesPermanently:
        this.confirmDiscardChangesPermanently,
      askForConfirmationOnDiscardStash: this.confirmDiscardStash,
      askForConfirmationOnCheckoutCommit: this.confirmCheckoutCommit,
      askForConfirmationOnForcePush: this.askForConfirmationOnForcePush,
      askForConfirmationOnUndoCommit: this.confirmUndoCommit,
      askForConfirmationOnCommitFilteredChanges:
        this.confirmCommitFilteredChanges,
      askForConfirmationOnCommitMessageOverride:
        this.confirmCommitMessageOverride,
      askForConfirmationOnWorktreeRemoval: this.confirmWorktreeRemoval,
      autoSwitchAccountToRepositoryOwner:
        this.autoSwitchAccountToRepositoryOwner,
      uncommittedChangesStrategy: this.uncommittedChangesStrategy,
      selectedExternalEditor: this.selectedExternalEditor,
      imageDiffType: this.imageDiffType,
      hideWhitespaceInChangesDiff: this.hideWhitespaceInChangesDiff,
      hideWhitespaceInHistoryDiff: this.hideWhitespaceInHistoryDiff,
      hideWhitespaceInPullRequestDiff: this.hideWhitespaceInPullRequestDiff,
      showSideBySideDiff: this.showSideBySideDiff,
      selectedShell: this.selectedShell,
      repositoryFilterText: this.repositoryFilterText,
      resolvedExternalEditor: this.resolvedExternalEditor,
      selectedCloneRepositoryTab: this.selectedCloneRepositoryTab,
      selectedBranchesTab: this.selectedBranchesTab,
      selectedTheme: this.scheduledThemeOverride ?? this.selectedTheme,
      currentTheme: this.currentTheme,
      appearanceCustomization: this.appearanceCustomization,
      scheduledSettings: this.scheduledSettingsRuntime.getConfig(),
      repositoryAppearanceOverrides: this.repositoryAppearanceOverrides,
      selectedTabSize: this.selectedTabSize,
      showRecentRepositories: this.showRecentRepositories,
      showBranchNameInRepoList: this.showBranchNameInRepoList,
      apiRepositories: this.apiRepositoriesStore.getState(),
      useWindowsOpenSSH: this.useWindowsOpenSSH,
      verboseLogging: this.verboseLogging,
      showCommitLengthWarning: this.showCommitLengthWarning,
      optOutOfUsageTracking: this.statsStore.getOptOut(),
      currentOnboardingTutorialStep: this.currentOnboardingTutorialStep,
      repositoryIndicatorsEnabled: this.repositoryIndicatorsEnabled,
      commitSpellcheckEnabled: this.commitSpellcheckEnabled,
      currentDragElement: this.currentDragElement,
      lastThankYou: this.lastThankYou,
      useCustomEditor: this.useCustomEditor,
      customEditor: this.customEditor,
      useCustomShell: this.useCustomShell,
      customShell: this.customShell,
      branchPresetScript: this.branchPresetScript,
      showCIStatusPopover: this.showCIStatusPopover,
      notificationsEnabled: getNotificationsEnabled(),
      errorPresentationStyle: this.errorPresentationStyle,
      errorNotices: this.errorNotices,
      pullRequestSuggestedNextAction: this.pullRequestSuggestedNextAction,
      resizablePaneActive: this.resizablePaneActive,
      cachedRepoRulesets: this.cachedRepoRulesets,
      underlineLinks: this.underlineLinks,
      showDiffCheckMarks: this.showDiffCheckMarks,
      alwaysShowWorktreeList: this.alwaysShowWorktreeList,
      preferAbsoluteDates: this.preferAbsoluteDates,
      branchSortOrder: this.branchSortOrder,
      updateState: updateStore.state,
      commitMessageGenerationDisclaimerLastSeen:
        this.commitMessageGenerationDisclaimerLastSeen,
      commitMessageGenerationButtonClicked:
        this.commitMessageGenerationButtonClicked,
      copilotConflictResolutionDisclaimerLastSeen:
        this.copilotConflictResolutionDisclaimerLastSeen,
      copilotConflictResolutionClickCount:
        this.copilotConflictResolutionClickCount,
      alwaysUseCopilotForConflictResolution:
        this.alwaysUseCopilotForConflictResolution,
      showChangesFilter: this.showChangesFilter,
      selectedCopilotModels: this.selectedCopilotModels,
      selectedCopilotModelsByAccount: this.selectedCopilotModelsByAccount,
      copilotModels: this.copilotModels,
      copilotModelsByAccount: this.copilotModelsByAccount,
      copilotQuotaSnapshots: this.copilotQuotaSnapshots,
      copilotQuotaSnapshotsByAccount: this.copilotQuotaSnapshotsByAccount,
      copilotQuotaStatesByAccount: this.copilotQuotaStatesByAccount,
      byokProviders: this.byokProviders,
      notifications: this.notifications,
      unreadNotificationCount: this.unreadNotificationCount,
      isNotificationCentreOpen: this.isNotificationCentreOpen,
      batchCloneState: this.batchCloneState,
    }
  }

  private onGitStoreUpdated(repository: Repository, gitStore: GitStore) {
    // A removed GitStore can finish an in-flight command after Back has
    // disposed a temporary workspace. Never let that completion recreate its
    // cache state or drive global menu/sidebar updates.
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    const prevRepositoryState = this.repositoryStateCache.get(repository)

    this.repositoryStateCache.updateBranchesState(repository, state => {
      let { currentPullRequest } = state
      const { tip, currentRemote: remote } = gitStore

      // If the tip has changed we need to re-evaluate whether or not the
      // current pull request is still valid. Note that we're not using
      // updateCurrentPullRequest here because we know for certain that
      // the list of open pull requests haven't changed so we can find
      // a happy path where the tip has changed but the current PR is
      // still valid which doesn't require us to iterate through the
      // list of open PRs.
      if (
        !tipEquals(state.tip, tip) ||
        !remoteEquals(prevRepositoryState.remote, remote)
      ) {
        if (tip.kind !== TipState.Valid || remote === null) {
          // The tip isn't a branch so or the current branch doesn't have a remote
          // so there can't be a current pull request.
          currentPullRequest = null
        } else {
          const { branch } = tip

          if (
            !currentPullRequest ||
            !isPullRequestAssociatedWithBranch(
              branch,
              currentPullRequest,
              remote
            )
          ) {
            // Either we don't have a current pull request or the current pull
            // request no longer matches the tip, let's go hunting for a new one.
            const prs = state.openPullRequests
            currentPullRequest = findAssociatedPullRequest(branch, prs, remote)
          }

          if (
            tip.kind === TipState.Valid &&
            state.tip.kind === TipState.Valid &&
            tip.branch.name !== state.tip.branch.name
          ) {
            this.refreshBranchProtectionState(repository)
          }
        }
      }

      return {
        tip: gitStore.tip,
        defaultBranch: gitStore.defaultBranch,
        upstreamDefaultBranch: gitStore.upstreamDefaultBranch,
        allBranches: gitStore.allBranches,
        recentBranches: gitStore.recentBranches,
        pullWithRebase: gitStore.pullWithRebase,
        currentPullRequest,
      }
    })

    let selectWorkingDirectory = false
    let selectStashEntry = false

    this.repositoryStateCache.updateChangesState(repository, state => {
      const stashEntries = gitStore.currentBranchStashEntries
      const allStashEntries = gitStore.allStashEntries

      // Figure out what selection changes we need to make as a result of this
      // change.
      if (state.selection.kind === ChangesSelectionKind.Stash) {
        const selectedStashSha = state.selection.selectedStashEntry?.stashSha
        if (state.allStashEntries.length > 0) {
          if (allStashEntries.length === 0) {
            // We're showing a stash and all entries have disappeared,
            // so we need to switch back over to the working directory.
            selectWorkingDirectory = true
          } else if (
            selectedStashSha !== undefined &&
            !allStashEntries.some(entry => entry.stashSha === selectedStashSha)
          ) {
            // The selected stash disappeared, so select the next newest one.
            selectStashEntry = true
          } else if (
            state.selection.selectedStashEntry !==
            allStashEntries.find(entry => entry.stashSha === selectedStashSha)
          ) {
            // File metadata is loaded asynchronously and replaces the entry
            // object. Re-select it so the diff viewer observes the loaded copy.
            selectStashEntry = true
          }
        }
      }

      return {
        commitMessage: gitStore.commitMessage,
        showCoAuthoredBy: gitStore.showCoAuthoredBy,
        coAuthors: gitStore.coAuthors,
        stashEntries,
        allStashEntries,
        foreignStashEntryCount: gitStore.foreignStashEntryCount,
        stashInventoryTruncated: gitStore.stashInventoryTruncated,
      }
    })

    this.repositoryStateCache.update(repository, () => ({
      commitLookup: gitStore.commitLookup,
      localCommitSHAs: gitStore.localCommitSHAs,
      localTags: gitStore.localTags,
      aheadBehind: gitStore.aheadBehind,
      tagsToPush: gitStore.tagsToPush,
      remote: gitStore.currentRemote,
      remotes: gitStore.remotes,
      lastFetched: gitStore.lastFetched,
    }))

    // _selectWorkingDirectoryFiles and _selectStashedFile will
    // emit updates by themselves.
    if (selectWorkingDirectory) {
      this._selectWorkingDirectoryFiles(repository)
    } else if (selectStashEntry) {
      this._selectStashedFile(repository, undefined, undefined, true)
    } else {
      this.emitUpdate()
    }
  }

  private clearBranchProtectionState(repository: Repository) {
    this.repositoryStateCache.updateChangesState(repository, () => ({
      currentBranchProtected: false,
      currentRepoRulesInfo: new RepoRulesInfo(),
    }))
    this.emitUpdate()
  }

  private async refreshBranchProtectionState(repository: Repository) {
    const { tip, currentRemote } = this.gitStoreCache.get(repository)

    if (tip.kind !== TipState.Valid || repository.gitHubRepository === null) {
      return
    }

    const gitHubRepo = repository.gitHubRepository
    const branchName = findRemoteBranchName(tip, currentRemote, gitHubRepo)

    if (branchName !== null) {
      const account = getAccountForEndpoint(this.accounts, gitHubRepo.endpoint)

      if (account === null) {
        return
      }

      // If the user doesn't have write access to the repository
      // it doesn't matter if the branch is protected or not and
      // we can avoid the API call. See the `showNoWriteAccess`
      // prop in the `CommitMessage` component where we specifically
      // test for this scenario and show a message specifically
      // about write access before showing a branch protection
      // warning.
      if (!hasWritePermission(gitHubRepo)) {
        this.repositoryStateCache.updateChangesState(repository, () => ({
          currentBranchProtected: false,
          currentRepoRulesInfo: new RepoRulesInfo(),
        }))
        this.emitUpdate()
        return
      }

      const name = gitHubRepo.name
      const owner = gitHubRepo.owner.login
      const api = API.fromAccount(account)

      const pushControl = await api.fetchPushControl(owner, name, branchName)
      const currentBranchProtected = !isBranchPushable(pushControl)

      let currentRepoRulesInfo = new RepoRulesInfo()
      if (useRepoRulesLogic(account, repository)) {
        const slimRulesets = await api.fetchAllRepoRulesets(owner, name)

        // ultimate goal here is to fetch all rulesets that apply to the repo
        // so they're already cached when needed later on
        if (slimRulesets?.length) {
          const rulesetIds = slimRulesets.map(r => r.id)

          const calls: Promise<IAPIRepoRuleset | null>[] = []
          for (const id of rulesetIds) {
            // check the cache and don't re-query any that are already in there
            if (!this.cachedRepoRulesets.has(id)) {
              calls.push(api.fetchRepoRuleset(owner, name, id))
            }
          }

          if (calls.length > 0) {
            const rulesets = await Promise.all(calls)
            this._updateCachedRepoRulesets(rulesets)
          }
        }

        const branchRules = await api.fetchRepoRulesForBranch(
          owner,
          name,
          branchName
        )

        if (branchRules.length > 0) {
          currentRepoRulesInfo = await parseRepoRules(
            branchRules,
            this.cachedRepoRulesets,
            repository
          )
        }
      }

      this.repositoryStateCache.updateChangesState(repository, () => ({
        currentBranchProtected,
        currentRepoRulesInfo,
      }))
      this.emitUpdate()
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _updateCachedRepoRulesets(rulesets: Array<IAPIRepoRuleset | null>) {
    for (const rs of rulesets) {
      if (rs !== null) {
        this.cachedRepoRulesets.set(rs.id, rs)
      }
    }
  }

  private clearSelectedCommit(repository: Repository) {
    this.repositoryStateCache.updateCommitSelection(repository, () => ({
      shas: [],
      file: null,
      changesetData: { files: [], linesAdded: 0, linesDeleted: 0 },
      diff: null,
    }))
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _changeCommitSelection(
    repository: Repository,
    shas: ReadonlyArray<string>,
    isContiguous: boolean
  ): void {
    const { commitSelection, commitLookup, compareState } =
      this.repositoryStateCache.get(repository)

    if (
      commitSelection.shas.length === shas.length &&
      commitSelection.shas.every((sha, i) => sha === shas[i])
    ) {
      return
    }

    const shasInDiff = this.getShasInDiff(
      this.orderShasByHistory(repository, shas),
      isContiguous,
      commitLookup
    )

    if (shas.length > 1 && isContiguous) {
      this.recordMultiCommitDiff(shas, shasInDiff, compareState)
    }

    this.repositoryStateCache.updateCommitSelection(repository, () => ({
      shas,
      shasInDiff,
      isContiguous,
      file: null,
      changesetData: { files: [], linesAdded: 0, linesDeleted: 0 },
      diff: null,
    }))

    this.emitUpdate()
  }

  private recordMultiCommitDiff(
    shas: ReadonlyArray<string>,
    shasInDiff: ReadonlyArray<string>,
    compareState: ICompareState
  ) {
    const isHistoryTab = compareState.formState.kind === HistoryTabMode.History

    if (isHistoryTab) {
      this.statsStore.increment('multiCommitDiffFromHistoryCount')
    } else {
      this.statsStore.increment('multiCommitDiffFromCompareCount')
    }

    const hasUnreachableCommitWarning = !shas.every(s => shasInDiff.includes(s))

    if (hasUnreachableCommitWarning) {
      this.statsStore.increment(
        'multiCommitDiffWithUnreachableCommitWarningCount'
      )
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _updateShasToHighlight(
    repository: Repository,
    shasToHighlight: ReadonlyArray<string>
  ) {
    this.repositoryStateCache.updateCompareState(repository, () => ({
      shasToHighlight,
    }))
    this.emitUpdate()
  }

  /**
   * When multiple commits are selected, the diff is created using the rev range
   * of firstSha^..lastSha in the selected shas. Thus comparing the trees of the
   * the lastSha and the first parent of the first sha. However, our history
   * list shows commits in chronological order. Thus, when a branch is merged,
   * the commits from that branch are injected in their chronological order into
   * the history list. Therefore, given a branch history of A, B, C, D,
   * MergeCommit where B and C are from the merged branch, diffing on the
   * selection of A through D would not have the changes from B an C.
   *
   * This method traverses the ancestral path from the last commit in the
   * selection back to the first commit via checking the parents. The
   * commits on this path are the commits whose changes will be seen in the
   * diff. This is equivalent to doing `git rev-list firstSha^..lastSha`.
   */
  private getShasInDiff(
    selectedShas: ReadonlyArray<string>,
    isContiguous: boolean,
    commitLookup: Map<string, Commit>
  ) {
    if (selectedShas.length <= 1 || !isContiguous) {
      return selectedShas
    }

    const shasInDiff = new Set<string>()
    const selected = new Set(selectedShas)
    const shasToTraverse = [selectedShas.at(-1)]
    let sha

    while ((sha = shasToTraverse.pop()) !== undefined) {
      if (!shasInDiff.has(sha)) {
        shasInDiff.add(sha)

        commitLookup.get(sha)?.parentSHAs?.forEach(parentSha => {
          if (selected.has(parentSha) && !shasInDiff.has(parentSha)) {
            shasToTraverse.push(parentSha)
          }
        })
      }
    }

    return Array.from(shasInDiff)
  }

  private updateOrSelectFirstCommit(
    repository: Repository,
    commitSHAs: ReadonlyArray<string>
  ) {
    const state = this.repositoryStateCache.get(repository)
    let selectedSHA =
      state.commitSelection.shas.length > 0
        ? state.commitSelection.shas[0]
        : null

    if (selectedSHA != null) {
      const index = commitSHAs.findIndex(sha => sha === selectedSHA)
      if (index < 0) {
        // selected SHA is not in this list
        // -> clear the selection in the app state
        selectedSHA = null
        this.clearSelectedCommit(repository)
      }
    }

    if (selectedSHA === null && commitSHAs.length > 0) {
      this._changeCommitSelection(repository, [commitSHAs[0]], true)
      this._loadChangedFilesForCurrentSelection(repository)
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _initializeCompare(
    repository: Repository,
    initialAction?: CompareAction
  ) {
    const state = this.repositoryStateCache.get(repository)

    const { branchesState, compareState } = state
    const { tip } = branchesState
    const currentBranch = tip.kind === TipState.Valid ? tip.branch : null

    const branches = branchesState.allBranches.filter(
      b => b.name !== currentBranch?.name && !b.isDesktopForkRemoteBranch
    )
    const recentBranches = currentBranch
      ? branchesState.recentBranches.filter(b => b.name !== currentBranch.name)
      : branchesState.recentBranches

    const cachedDefaultBranch = branchesState.defaultBranch

    // only include the default branch when comparing if the user is not on the default branch
    // and it also exists in the repository
    const defaultBranch =
      currentBranch != null &&
      cachedDefaultBranch != null &&
      currentBranch.name !== cachedDefaultBranch.name
        ? cachedDefaultBranch
        : null

    this.repositoryStateCache.updateCompareState(repository, () => ({
      branches,
      recentBranches,
      defaultBranch,
    }))

    const cachedState = compareState.formState
    const action =
      initialAction != null ? initialAction : getInitialAction(cachedState)
    this._executeCompare(repository, action)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _executeCompare(
    repository: Repository,
    action: CompareAction
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const gitStore = this.gitStoreCache.get(repository)
    const kind = action.kind

    if (action.kind === HistoryTabMode.History) {
      const { tip } = gitStore

      let currentSha: string | null = null

      if (tip.kind === TipState.Valid) {
        currentSha = tip.branch.tip.sha
      } else if (tip.kind === TipState.Detached) {
        currentSha = tip.currentSha
      }

      const { compareState } = this.repositoryStateCache.get(repository)
      const { formState, commitSHAs, historyScope } = compareState
      const previousTip = compareState.tip

      const tipIsUnchanged =
        currentSha !== null &&
        previousTip !== null &&
        currentSha === previousTip

      if (
        tipIsUnchanged &&
        historyScope === HistoryScope.CurrentBranch &&
        formState.kind === HistoryTabMode.History &&
        commitSHAs.length > 0
      ) {
        // don't refresh the history view here because we know nothing important
        // has changed and we don't want to rebuild this state
        return
      }

      // load initial group of commits for current branch
      const commits = await gitStore.loadHistoryBatch(historyScope, 0)

      if (commits === null || !this.isTemporaryRepositoryActive(repository)) {
        return
      }

      const newState: IDisplayHistory = {
        kind: HistoryTabMode.History,
      }

      this.repositoryStateCache.updateCompareState(repository, () => ({
        tip: currentSha,
        formState: newState,
        commitSHAs: commits,
        filterText: '',
        showBranchList: false,
      }))
      this.updateOrSelectFirstCommit(repository, commits)

      return this.emitUpdate()
    }

    if (action.kind === HistoryTabMode.Compare) {
      return this.updateCompareToBranch(repository, action)
    }

    return assertNever(action, `Unknown action: ${kind}`)
  }

  /** Switch the normal History view between the current branch and all refs. */
  public async _setHistoryScope(
    repository: Repository,
    historyScope: HistoryScope
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    const current = this.repositoryStateCache.get(repository).compareState
    if (
      current.formState.kind === HistoryTabMode.History &&
      current.historyScope === historyScope &&
      current.commitSHAs.length > 0
    ) {
      return
    }

    const gitStore = this.gitStoreCache.get(repository)
    const tip = gitStore.tip
    const currentSha =
      tip.kind === TipState.Valid
        ? tip.branch.tip.sha
        : tip.kind === TipState.Detached
        ? tip.currentSha
        : null

    this.repositoryStateCache.updateCompareState(repository, () => ({
      formState: { kind: HistoryTabMode.History },
      historyScope,
      tip: currentSha,
      commitSHAs: [],
      filterText: '',
      showBranchList: false,
    }))
    this.emitUpdate()

    const commits = await gitStore.loadHistoryBatch(historyScope, 0)
    if (!this.isTemporaryRepositoryActive(repository) || commits === null) {
      return
    }

    const latest = this.repositoryStateCache.get(repository).compareState
    if (
      latest.formState.kind !== HistoryTabMode.History ||
      latest.historyScope !== historyScope
    ) {
      return
    }

    this.repositoryStateCache.updateCompareState(repository, () => ({
      commitSHAs: commits,
    }))
    this.updateOrSelectFirstCommit(repository, commits)
    this.emitUpdate()
  }

  private async updateCompareToBranch(
    repository: Repository,
    action: ICompareToBranch
  ) {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const gitStore = this.gitStoreCache.get(repository)

    const comparisonBranch = action.branch
    const compare = await gitStore.getCompareCommits(
      comparisonBranch,
      action.comparisonMode
    )

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    this.statsStore.increment('branchComparisons')
    const { branchesState } = this.repositoryStateCache.get(repository)

    if (
      branchesState.defaultBranch !== null &&
      comparisonBranch.name === branchesState.defaultBranch.name
    ) {
      this.statsStore.increment('defaultBranchComparisons')
    }

    if (compare == null) {
      return
    }

    const { ahead, behind } = compare
    const aheadBehind = { ahead, behind }

    const commitSHAs = compare.commits.map(commit => commit.sha)

    const newState: ICompareBranch = {
      kind: HistoryTabMode.Compare,
      comparisonBranch,
      comparisonMode: action.comparisonMode,
      aheadBehind,
    }

    this.repositoryStateCache.updateCompareState(repository, () => ({
      formState: newState,
      filterText: comparisonBranch.name,
      commitSHAs,
    }))

    const tip = gitStore.tip

    const loadingMerge: MergeTreeResult = {
      kind: ComputedAction.Loading,
    }

    this.repositoryStateCache.updateCompareState(repository, () => ({
      mergeStatus: loadingMerge,
    }))

    this.emitUpdate()

    this.updateOrSelectFirstCommit(repository, commitSHAs)

    if (this.currentMergeTreePromise != null) {
      return this.currentMergeTreePromise
    }

    if (tip.kind === TipState.Valid && aheadBehind.behind > 0) {
      this.currentMergeTreePromise = this.setupMergabilityPromise(
        repository,
        tip.branch,
        action.branch
      )
        .then(mergeStatus => {
          if (!this.isTemporaryRepositoryActive(repository)) {
            return
          }
          this.repositoryStateCache.updateCompareState(repository, () => ({
            mergeStatus,
          }))

          this.emitUpdate()
        })
        .finally(() => {
          this.currentMergeTreePromise = null
        })

      return this.currentMergeTreePromise
    } else {
      this.repositoryStateCache.updateCompareState(repository, () => ({
        mergeStatus: null,
      }))

      return this.emitUpdate()
    }
  }

  private setupMergabilityPromise(
    repository: Repository,
    baseBranch: Branch,
    compareBranch: Branch
  ) {
    return promiseWithMinimumTimeout(
      () => determineMergeability(repository, baseBranch, compareBranch),
      500
    ).catch(err => {
      log.warn(
        `Error occurred while trying to merge ${baseBranch.name} (${baseBranch.tip.sha}) and ${compareBranch.name} (${compareBranch.tip.sha})`,
        err
      )
      return null
    })
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _updateCompareForm<K extends keyof ICompareFormUpdate>(
    repository: Repository,
    newState: Pick<ICompareFormUpdate, K>
  ) {
    const current = this.repositoryStateCache.get(repository).compareState
    if (!compareFormUpdateChangesState(current, newState)) {
      return
    }

    this.repositoryStateCache.updateCompareState(repository, state => {
      return merge(state, newState)
    })

    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _loadNextCommitBatch(repository: Repository): Promise<number> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return 0
    }
    const gitStore = this.gitStoreCache.get(repository)

    const state = this.repositoryStateCache.get(repository)
    const { formState } = state.compareState
    if (formState.kind === HistoryTabMode.History) {
      const commits = state.compareState.commitSHAs

      const tip = state.branchesState.tip

      let newCommits: string[] | null = null

      // Prioritize pulling from the local commits if the last one we pulled is local
      if (
        state.compareState.historyScope === HistoryScope.CurrentBranch &&
        commits.length > 0 &&
        tip.kind === TipState.Valid &&
        gitStore.localCommitSHAs.includes(commits[commits.length - 1])
      ) {
        newCommits = await gitStore.loadLocalCommits(tip.branch, commits.length)
        if (!this.isTemporaryRepositoryActive(repository)) {
          return 0
        }
      }

      if (!newCommits || newCommits.length === 0) {
        newCommits = await gitStore.loadHistoryBatch(
          state.compareState.historyScope,
          commits.length
        )
      }

      if (!newCommits || !this.isTemporaryRepositoryActive(repository)) {
        return 0
      }

      this.repositoryStateCache.updateCompareState(repository, () => ({
        commitSHAs: commits.concat(newCommits),
      }))
      this.emitUpdate()
      return newCommits.length
    }
    return 0
  }

  /** Share a reviewed commit range through the joined self-hosted server. */
  public _shareCloudPatch(
    repository: Repository,
    baseRevision: string,
    headRevision: string,
    recipientDeviceIds: ReadonlyArray<string>
  ): Promise<CloudPatchShareResult> {
    return shareCloudPatch(
      repository,
      baseRevision,
      headRevision,
      recipientDeviceIds
    )
  }

  /** Fetch, verify, and apply a Cloud Patch, then refresh the repository state. */
  public async _applyCloudPatch(
    repository: Repository,
    link: string
  ): Promise<CloudPatchApplyResult> {
    const result = await applyCloudPatch(repository, link)
    if (result.kind === 'applied') {
      await this._refreshRepository(repository)
    }
    return result
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _loadChangedFilesForCurrentSelection(
    repository: Repository
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const state = this.repositoryStateCache.get(repository)
    const { commitSelection } = state
    const { shas: currentSHAs, isContiguous } = commitSelection
    if (currentSHAs.length === 0 || (currentSHAs.length > 1 && !isContiguous)) {
      return
    }

    const gitStore = this.gitStoreCache.get(repository)
    const changesetData = await gitStore.performFailableOperation(() =>
      currentSHAs.length > 1
        ? getCommitRangeChangedFiles(
            repository,
            this.orderShasByHistory(repository, currentSHAs)
          )
        : getChangedFiles(repository, currentSHAs[0])
    )
    if (!changesetData || !this.isTemporaryRepositoryActive(repository)) {
      return
    }

    // The selection could have changed between when we started loading the
    // changed files and we finished. We might wanna store the changed files per
    // SHA/path.
    if (
      commitSelection.shas.length !== currentSHAs.length ||
      !commitSelection.shas.every((sha, i) => sha === currentSHAs[i])
    ) {
      return
    }

    // if we're selecting a commit for the first time, we should select the
    // first file in the commit and render the diff immediately

    const noFileSelected = commitSelection.file === null

    const firstFileOrDefault =
      noFileSelected && changesetData.files.length
        ? changesetData.files[0]
        : commitSelection.file

    this.repositoryStateCache.updateCommitSelection(repository, () => ({
      file: firstFileOrDefault,
      changesetData,
      diff: null,
    }))

    this.emitUpdate()

    if (firstFileOrDefault !== null) {
      this._changeFileSelection(repository, firstFileOrDefault)
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setRepositoryFilterText(text: string): Promise<void> {
    this.repositoryFilterText = text
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _changeFileSelection(
    repository: Repository,
    file: CommittedFileChange
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    this.repositoryStateCache.updateCommitSelection(repository, () => ({
      file,
      diff: null,
    }))
    this.emitUpdate()

    const stateBeforeLoad = this.repositoryStateCache.get(repository)
    const { shas, isContiguous } = stateBeforeLoad.commitSelection

    if (shas.length === 0) {
      if (__DEV__) {
        throw new Error(
          "No currently selected sha yet we've been asked to switch file selection"
        )
      } else {
        return
      }
    }

    if (shas.length > 1 && !isContiguous) {
      return
    }

    const diff =
      shas.length > 1
        ? await getCommitRangeDiff(
            repository,
            file,
            this.orderShasByHistory(repository, shas),
            this.hideWhitespaceInHistoryDiff
          )
        : await getCommitDiff(
            repository,
            file,
            shas[0],
            this.hideWhitespaceInHistoryDiff
          )

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const stateAfterLoad = this.repositoryStateCache.get(repository)
    const { shas: shasAfter } = stateAfterLoad.commitSelection
    // A whole bunch of things could have happened since we initiated the diff load
    if (
      shasAfter.length !== shas.length ||
      !shas.every((sha, i) => sha === shasAfter[i])
    ) {
      return
    }

    if (!stateAfterLoad.commitSelection.file) {
      return
    }
    if (stateAfterLoad.commitSelection.file.id !== file.id) {
      return
    }

    this.repositoryStateCache.updateCommitSelection(repository, () => ({
      diff,
    }))

    this.emitUpdate()
  }

  private getCurrentSubmoduleParent(
    repository: SubmoduleRepository
  ): Repository | null {
    const parent = repository.parentRepository
    const normalizedParentPath = Path.normalize(Path.resolve(parent.path))

    return (
      this.repositories.find(candidate => {
        if (candidate.id !== parent.id) {
          return false
        }

        const normalizedCandidatePath = Path.normalize(
          Path.resolve(candidate.path)
        )
        return __WIN32__
          ? normalizedCandidatePath.toLocaleLowerCase() ===
              normalizedParentPath.toLocaleLowerCase()
          : normalizedCandidatePath === normalizedParentPath
      }) ?? null
    )
  }

  private disposeTemporaryRepositoryState(
    repository: SubmoduleRepository
  ): void {
    const state = this.repositoryStateCache.getIfPresent?.(repository)
    state?.commitMessageGenerationAbortController?.abort()
    state?.multiCommitOperationState?.copilotResolutionAbortController?.abort()

    this.mergeAllControllers?.get(repository.id)?.abort()
    this.mergeAllControllers?.delete(repository.id)
    const cheapLfsMaterializeKey = cheapLfsMaterializeRepositoryKey(repository)
    this.cheapLfsMaterializeOwners
      ?.get(cheapLfsMaterializeKey)
      ?.forEach(owner => owner.controller.abort())
    this.cheapLfsMaterializeOwners?.delete(cheapLfsMaterializeKey)
    this.cheapLfsCommitControllers?.get(repository.id)?.abort()
    this.cheapLfsCommitControllers?.delete(repository.id)
    this.cheapLfsManualUploadRequests?.delete(repository.id)
    this.cheapLfsCommitCancelRequests?.delete(repository.id)

    this.gitStoreCache.remove(repository)
    this.repositoryStateCache.remove(repository)
    this.localRepositoryStateLookup.delete(repository.id)
  }

  private async assertTemporaryRepositoryIsSafe(
    repository: Repository
  ): Promise<void> {
    if (!isSubmoduleRepository(repository)) {
      return
    }

    try {
      await revalidateSubmoduleRepository(repository)
    } catch (error) {
      if (this.selectedRepository === repository) {
        const parent = this.getCurrentSubmoduleParent(repository)
        const fallback = parent ?? this.repositories[0] ?? null
        await this._selectRepository(fallback, false).catch(selectionError =>
          log.error(
            'Unable to leave an invalid temporary submodule workspace',
            selectionError
          )
        )
      }
      this.disposeTemporaryRepositoryState(repository)
      throw new Error(
        t('submodule.workspaceUnsafe', {
          parent: repository.parentRepository.name,
          error: String(error),
        })
      )
    }
  }

  /**
   * Revalidate a temporary child at the last asynchronous boundary before a
   * Git mutation. Normal repositories intentionally take the direct path.
   */
  private async withTemporaryRepositoryMutationGuard<T>(
    repository: Repository,
    mutation: () => Promise<T>
  ): Promise<T> {
    if (isSubmoduleRepository(repository)) {
      await this.assertTemporaryRepositoryIsSafe(repository)
      if (this.selectedRepository !== repository) {
        throw new Error(
          'The temporary submodule workspace is no longer selected.'
        )
      }
    }

    return mutation()
  }

  /** Serialize Copilot's read, write, stage, and verification sequence. */
  private async withCopilotConflictMutationLock<T>(
    repository: Repository,
    mutation: () => Promise<T>
  ): Promise<T> {
    const key = repository.path
    const previous =
      this.copilotConflictMutationTails.get(key) ?? Promise.resolve()
    let release!: () => void
    const current = new Promise<void>(resolve => {
      release = resolve
    })
    const tail = previous.then(() => current)
    this.copilotConflictMutationTails.set(key, tail)

    await previous
    try {
      return await mutation()
    } finally {
      release()
      if (this.copilotConflictMutationTails.get(key) === tail) {
        this.copilotConflictMutationTails.delete(key)
      }
    }
  }

  private isTemporaryRepositoryActive(repository: Repository): boolean {
    return (
      !isSubmoduleRepository(repository) ||
      this.selectedRepository === repository
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _selectRepository(
    repository: Repository | CloningRepository | null,
    persistSelection: boolean = true,
    allowSubmoduleRepository: boolean = false,
    autoMaterializeOptions: ICheapLfsAutoMaterializeOptions = {}
  ): Promise<Repository | null> {
    if (isSubmoduleRepository(repository) && !allowSubmoduleRepository) {
      const parent = this.getCurrentSubmoduleParent(repository)
      if (parent === null) {
        throw new Error(
          'The parent repository for this temporary submodule is no longer available.'
        )
      }
      repository = parent
    }

    const previouslySelectedRepository = this.selectedRepository
    if (
      scheduledAutomationRepositoryIdentity(previouslySelectedRepository) !==
      scheduledAutomationRepositoryIdentity(repository)
    ) {
      this.scheduledAutomationSelectionEpoch++
    }

    // do this quick check to see if we have a tutorial repository
    // cause if its not we can quickly hide the tutorial pane
    // in the first `emitUpdate` below
    const previouslyInTutorial =
      this.currentOnboardingTutorialStep !== TutorialStep.NotApplicable
    if (
      previouslyInTutorial &&
      (!(repository instanceof Repository) || !repository.isTutorialRepository)
    ) {
      this.currentOnboardingTutorialStep = TutorialStep.NotApplicable
    }

    this.selectedRepository = repository
    if (!isSubmoduleRepository(repository)) {
      this.maybePromoteAccountForRepository(repository)
    }
    // Never display the previous workspace's appearance while the newly
    // selected repository's local config is loading.
    this.repositoryAppearanceOverrides = {}

    this.emitUpdate()
    this.stopBackgroundFetching()
    this.stopAutomationScheduler()
    this.stopPullRequestUpdater()
    this._clearBanner()
    this.stopBackgroundPruner()

    if (
      isSubmoduleRepository(previouslySelectedRepository) &&
      previouslySelectedRepository !== repository
    ) {
      this.disposeTemporaryRepositoryState(previouslySelectedRepository)
    }

    if (repository == null) {
      return Promise.resolve(null)
    }

    if (!(repository instanceof Repository)) {
      return Promise.resolve(null)
    }

    if (persistSelection && !isSubmoduleRepository(repository)) {
      setNumber(LastSelectedRepositoryIDKey, repository.id)
    }

    if (!isSubmoduleRepository(repository)) {
      const previousRepositoryId = isSubmoduleRepository(
        previouslySelectedRepository
      )
        ? previouslySelectedRepository.parentRepository.id
        : previouslySelectedRepository
        ? previouslySelectedRepository.id
        : null

      this.updateRecentRepositories(previousRepositoryId, repository.id)
    }

    // if repository might be marked missing, try checking if it has been restored
    const refreshedRepository = await this.recoverMissingRepository(repository)
    if (refreshedRepository.missing) {
      // as the repository is no longer found on disk, cleaning this up
      // ensures we don't accidentally run any Git operations against the
      // wrong location if the user then relocates the `.git` folder elsewhere
      this.gitStoreCache.remove(repository)
      return Promise.resolve(null)
    }

    try {
      const overrides = await getRepositoryAppearanceOverrides(
        refreshedRepository
      )
      // Repository selection is re-entrant. Discard an async config result if
      // the user moved to another repository while Git was reading it.
      if (this.selectedRepository !== repository) {
        return null
      }
      this.repositoryAppearanceOverrides = overrides
      this.emitUpdate()
    } catch (error) {
      log.warn(
        `Unable to load appearance customization for ${refreshedRepository.path}`,
        error
      )
    }

    // The appearance read can also reject after a re-entrant selection. Keep
    // the same stale-selection fence on that path before notifications or any
    // repository refresh work can observe the old temporary workspace.
    if (this.selectedRepository !== repository) {
      return null
    }

    // This is now purely for metrics collection for `commitsToRepositoryWithBranchProtections`
    // Understanding how many users actually contribute to repos with branch protections gives us
    // insight into who our users are and what kinds of work they do
    if (!isSubmoduleRepository(repository)) {
      void this.updateBranchProtectionsFromAPI(repository).catch(error => {
        log.warn('Unable to refresh branch protections', error)
      })
    }

    this.notificationsStore.selectRepository(repository)

    return this._selectRepositoryRefreshTasks(
      refreshedRepository,
      previouslySelectedRepository,
      autoMaterializeOptions
    )
  }

  // update the stored list of recently opened repositories
  private updateRecentRepositories(
    previousRepositoryId: number | null,
    currentRepositoryId: number
  ) {
    // No need to update the recent repositories if the selected repository is
    // the same as the old one (this could happen when the alias of the selected
    // repository is changed).
    if (previousRepositoryId === currentRepositoryId) {
      return
    }

    const recentRepositories = getNumberArray(RecentRepositoriesKey).filter(
      el => el !== currentRepositoryId && el !== previousRepositoryId
    )
    if (previousRepositoryId !== null) {
      recentRepositories.unshift(previousRepositoryId)
    }
    const slicedRecentRepositories = recentRepositories.slice(
      0,
      RecentRepositoriesLength
    )
    setNumberArray(RecentRepositoriesKey, slicedRecentRepositories)
    this.recentRepositories = slicedRecentRepositories
    this.notificationsStore.setRecentRepositories(
      this.repositories.filter(r => this.recentRepositories.includes(r.id))
    )
    this.emitUpdate()
  }

  // finish `_selectRepository`s refresh tasks
  private async _selectRepositoryRefreshTasks(
    repository: Repository,
    previouslySelectedRepository: Repository | CloningRepository | null,
    autoMaterializeOptions: ICheapLfsAutoMaterializeOptions = {}
  ): Promise<Repository | null> {
    // Temporary submodule workspaces intentionally have no database record or
    // remote association. A foreground refresh is enough; starting persistent
    // automation, API matching, pruning, or cheap-LFS work with their negative
    // IDs could leak the temporary model into repository-backed state. Await
    // the initial refresh so Back cannot dispose the workspace while refresh
    // tasks still hold its store and state references.
    if (isSubmoduleRepository(repository)) {
      await this._refreshRepository(repository)
      return this.selectedRepository === repository ? repository : null
    }

    this._refreshRepository(repository)

    // A repository transfer must be repaired before the immediate background
    // fetch or automation scheduler can touch the stale URL. The background
    // canonicalization cache keeps re-entrant selection refreshes bounded.
    const refreshedRepository =
      await this.repositoryWithCanonicalRemoteForNetwork(repository, true, true)

    if (isRepositoryWithGitHubRepository(refreshedRepository)) {
      // Load issues from the upstream or fork depending
      // on workflow preferences.
      const ghRepo = getNonForkGitHubRepository(refreshedRepository)

      this._refreshIssues(ghRepo)
      this.refreshMentionables(ghRepo)

      this.pullRequestCoordinator
        .getAllPullRequests(refreshedRepository)
        .then(prs => {
          this.onPullRequestChanged(refreshedRepository, prs)
        })
    }

    // The selected repository could have changed while we were refreshing.
    if (
      !(this.selectedRepository instanceof Repository) ||
      this.selectedRepository.id !== repository.id
    ) {
      return null
    }

    // "Clone in Desktop" from a cold start can trigger this twice, and
    // for edge cases where _selectRepository is re-entract, calling this here
    // ensures we clean up the existing background fetcher correctly (if set)
    this.stopBackgroundFetching()
    this.stopAutomationScheduler()
    this.stopPullRequestUpdater()
    this.stopBackgroundPruner()

    this.startBackgroundFetching(
      refreshedRepository,
      !previouslySelectedRepository
    )
    this.startAutomationScheduler(refreshedRepository)
    this.startPullRequestUpdater(refreshedRepository)

    this.startBackgroundPruner(refreshedRepository)

    this.addUpstreamRemoteIfNeeded(refreshedRepository)

    // Detect point: opening a repository may reveal committed cheap-LFS
    // pointers to auto-materialize. Pointer discovery and provider downloads
    // can take a long time, so keep that work tracked in the background instead
    // of blocking the repository-open result. The selected-repository fence is
    // re-checked inside the task before it can enter the mutation queue.
    this.startRepositoryOpenCheapLfsMaterialize(refreshedRepository, {
      ...autoMaterializeOptions,
      requireSelected: true,
    })

    return refreshedRepository
  }

  /** Observe repository-open materialization without delaying usable UI state. */
  private startRepositoryOpenCheapLfsMaterialize(
    repository: Repository,
    options: ICheapLfsAutoMaterializeOptions
  ): void {
    const materialize = this.maybeAutoMaterializeCheapLfs(repository, options)
    const tracked = materialize
      .then(
        () => undefined,
        error => {
          // maybeAutoMaterializeCheapLfs owns its user-facing, non-modal
          // outcomes and normally never rejects. Keep this final observer so a
          // future regression cannot turn repository selection into an
          // unhandled renderer rejection.
          if ((error as Error)?.name !== 'AbortError') {
            log.error(
              'Background repository-open Cheap LFS materialize failed',
              error
            )
          }
        }
      )
      .finally(() => this.cheapLfsRepositoryOpenTasks.delete(tracked))

    this.cheapLfsRepositoryOpenTasks.add(tracked)
    void tracked.catch(() => undefined)
  }

  private stopBackgroundPruner() {
    const pruner = this.currentBranchPruner

    if (pruner !== null) {
      pruner.stop()
      this.currentBranchPruner = null
    }
  }

  private startBackgroundPruner(repository: Repository) {
    if (this.currentBranchPruner !== null) {
      fatalError(
        `A branch pruner is already active and cannot start updating on ${repository.name}`
      )
    }

    const pruner = new BranchPruner(
      repository,
      this.gitStoreCache,
      this.repositoriesStore,
      this.repositoryStateCache,
      repository => this._refreshRepository(repository)
    )
    this.currentBranchPruner = pruner
    this.currentBranchPruner.start()
  }

  public async _refreshIssues(repository: GitHubRepository) {
    const user = getAccountForEndpoint(this.accounts, repository.endpoint)
    if (!user) {
      return
    }

    try {
      await this.issuesStore.refreshIssues(repository, user)
    } catch (e) {
      log.warn(`Unable to fetch issues for ${repository.fullName}`, e)
    }
  }

  private stopBackgroundFetching() {
    const backgroundFetcher = this.currentBackgroundFetcher
    if (backgroundFetcher) {
      backgroundFetcher.stop()
      this.currentBackgroundFetcher = null
    }
  }

  private stopAutomationScheduler(): void {
    this.currentAutomationScheduler?.stop()
    this.currentAutomationScheduler = null
  }

  private restartAutomationScheduler(): void {
    this.stopAutomationScheduler()
    if (
      this.selectedRepository instanceof Repository &&
      !isSubmoduleRepository(this.selectedRepository)
    ) {
      this.startAutomationScheduler(this.selectedRepository)
    }
  }

  private startAutomationScheduler(repository: Repository): void {
    this.stopAutomationScheduler()
    if (isSubmoduleRepository(repository)) {
      return
    }
    const repositoryAccount = getAccountForRepository(this.accounts, repository)
    const accountKey =
      repository.accountKey ??
      (repositoryAccount === null ? null : getAccountKey(repositoryAccount))
    this.currentAutomationScheduler = new AutomationScheduler(
      () =>
        resolveAutomationSettings(
          this.automationSettings,
          accountKey,
          loadRepositoryAutomationOverrides(repository.id)
        ),
      () => this.runScheduledCommitPush(repository),
      () => this.runScheduledPull(repository),
      (operation, error) => {
        const normalizedError =
          error instanceof Error ? error : new Error(String(error))
        log.error(`Scheduled automation ${operation} failed`, normalizedError)
        // The failing path already posted a notice carrying the real cause;
        // a second generic one would just say "Automatic commit failed" (#80).
        if (normalizedError instanceof AlreadyReportedAutomationError) {
          return
        }
        this.postNotification({
          kind: operation === 'pull' ? 'auto-pull' : 'auto-commit',
          title:
            operation === 'pull'
              ? 'Automatic pull failed'
              : 'Automatic commit failed',
          body: normalizedError.message,
          repositoryId: repository.id,
          action: { kind: 'open-repository', repositoryId: repository.id },
        })
      }
    )
    this.currentAutomationScheduler.start()
  }

  private async runScheduledCommitPush(repository: Repository): Promise<void> {
    const fence = this.captureScheduledAutomationFence(repository)
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return
    }
    await this._refreshRepository(repository)
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return
    }
    const guard = canAutoCommitPush(this.getAutomationGuardState(repository))
    if (!guard.safe) {
      log.info(`Automatic commit and push skipped: ${guard.reason}`)
      return
    }
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return
    }
    await this.performScheduledCommitPush(repository, fence)
  }

  private async runScheduledPull(repository: Repository): Promise<void> {
    const fence = this.captureScheduledAutomationFence(repository)
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return
    }
    await this._refreshRepository(repository)
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return
    }
    const mergeHeadSet = await isMergeHeadSet(repository)
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return
    }
    const guard = canAutoPull(
      this.getAutomationGuardState(repository, mergeHeadSet)
    )
    if (!guard.safe) {
      log.info(`Automatic pull skipped: ${guard.reason}`)
      return
    }

    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return
    }
    const pulled = await this.performScheduledPull(repository, fence)
    if (!pulled) {
      return
    }
    this.postNotification({
      kind: 'auto-pull',
      title: 'Automatic pull completed',
      body: `Updated ${repository.name}.`,
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
  }

  private async performScheduledCommitPush(
    repository: Repository,
    fence: IScheduledAutomationFence = this.captureScheduledAutomationFence(
      repository
    )
  ): Promise<void> {
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return
    }
    const initial = this.repositoryStateCache.get(repository)
    const files = initial.changesState.workingDirectory.files
    let context = buildFallbackCommitMessage(files, new Date())

    try {
      this.setOneClickCommitPushPhase(repository, 'generating')
      context =
        (await this.generateAutomationCommitMessage(repository, files)) ??
        context
      if (!this.isScheduledAutomationFenceCurrent(fence)) {
        return
      }
      await this._changeIncludeAllFiles(repository, true)
      if (!this.isScheduledAutomationFenceCurrent(fence)) {
        return
      }
      this.setOneClickCommitPushPhase(repository, 'committing')
      // Keep scheduled commits on the same path as the commit composer. Besides
      // preserving hook and selection behavior, this is where oversized files
      // are replaced with cheap-LFS pointers before Git creates the commit.
      const committed = await this._commitIncludedChanges(
        repository,
        context,
        false,
        true,
        () => this.isScheduledAutomationFenceCurrent(fence),
        true
      )
      if (!committed) {
        throw new AlreadyReportedAutomationError(
          'The automatic commit did not complete.'
        )
      }
      this.postNotification({
        kind: 'auto-commit',
        title: 'Automatic commit and push completed',
        body: context.summary,
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
    } catch (error) {
      if (error instanceof CheapLfsUnattendedPinSkippedAllError) {
        return
      }
      throw error
    } finally {
      this.setOneClickCommitPushPhase(repository, null)
    }
  }

  private async performScheduledPush(
    repository: Repository,
    fence: IScheduledAutomationFence | null = this.captureScheduledAutomationFence(
      repository
    ),
    isBackgroundTask: boolean = fence !== null,
    commitGateAlreadyHeld: boolean = false
  ): Promise<boolean> {
    if (!this.canContinueScheduledAutomation(fence)) {
      return false
    }
    const resolvedRepository =
      await this.repositoryWithCanonicalRemoteForNetwork(
        repository,
        isBackgroundTask
      )
    if (!this.canContinueScheduledAutomation(fence)) {
      return false
    }
    return this.performScheduledPushWithResolvedRepository(
      resolvedRepository,
      fence,
      isBackgroundTask,
      commitGateAlreadyHeld
    )
  }

  private async performScheduledPushWithResolvedRepository(
    repository: Repository,
    fence: IScheduledAutomationFence | null = this.captureScheduledAutomationFence(
      repository
    ),
    isBackgroundTask: boolean = fence !== null,
    commitGateAlreadyHeld: boolean = false
  ): Promise<boolean> {
    if (!this.canContinueScheduledAutomation(fence)) {
      return false
    }
    const state = this.repositoryStateCache.get(repository)
    const remote = state.remote
    const tip = state.branchesState.tip
    if (remote === null || tip.kind !== TipState.Valid) {
      throw new Error('The current branch has no push remote.')
    }
    if (state.isPushPullFetchInProgress) {
      throw new Error('Another network operation is already in progress.')
    }
    const gitStore = this.gitStoreCache.get(repository)
    const accountKey = getRepositoryCredentialAccountKey(
      this.accounts,
      repository
    )

    let pushed = false
    await this.withPushPullFetch(repository, async () => {
      if (!this.canContinueScheduledAutomation(fence)) {
        return
      }
      const pending = await readPendingCommitPushBatchState(repository)
      // Reading a durable checkpoint touches Git and can overlap a repository
      // switch. Revalidate the fence before resolving or using its remote.
      if (!this.canContinueScheduledAutomation(fence)) {
        return
      }
      const destination =
        pending === null
          ? this.resolveCommitPushBatchDestination(repository)
          : this.requireCommitPushBatchDestination(repository, pending.intent)
      const remoteName = destination.remote.name
      const pushedBranchName = destination.remoteBranchRef.slice(
        'refs/heads/'.length
      )
      const safeRemote = destination.remote
      if (pending === null) {
        await this.handleLegacyLocalCommitPushBatching(
          repository,
          safeRemote,
          accountKey,
          {
            onHookFailure: async () => 'abort',
            isBackgroundTask,
            noVerify: isBackgroundTask,
          },
          false,
          commitGateAlreadyHeld
        )
        await pushRepo(
          repository,
          safeRemote,
          tip.branch.name,
          tip.branch.upstreamWithoutRemote,
          gitStore.tagsToPush,
          {
            onHookFailure: async () => 'abort',
            accountKey,
            isBackgroundTask,
            noVerify: isBackgroundTask,
          }
        )
      } else {
        // A durable pending checkpoint protects one exact commit object. Push
        // that immutable object id rather than the mutable local branch ref: an
        // external commit racing this network operation must remain local.
        await this.pushExactPendingCommitPushBatch(
          repository,
          pending,
          accountKey,
          {
            onHookFailure: async () => 'abort',
            isBackgroundTask,
            noVerify: isBackgroundTask,
          }
        )
      }
      pushed = true

      // Once the remote mutation succeeds, always finish its local cleanup.
      // Selection fencing is only a gate before the irreversible operation.
      if (pending === null) {
        gitStore.clearTagsToPush()
      }
      await this._refreshRepository(repository)
      await this.deployDockerAfterPush(
        repository,
        remoteName,
        pushedBranchName,
        isBackgroundTask
      )
    })
    return pushed
  }

  private async performScheduledPull(
    repository: Repository,
    fence: IScheduledAutomationFence = this.captureScheduledAutomationFence(
      repository
    )
  ): Promise<boolean> {
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return false
    }
    const resolvedRepository =
      await this.repositoryWithCanonicalRemoteForNetwork(repository, true)
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return false
    }
    return this.performScheduledPullWithResolvedRepository(
      resolvedRepository,
      fence
    )
  }

  private async performScheduledPullWithResolvedRepository(
    repository: Repository,
    fence: IScheduledAutomationFence = this.captureScheduledAutomationFence(
      repository
    )
  ): Promise<boolean> {
    if (!this.isScheduledAutomationFenceCurrent(fence)) {
      return false
    }
    const state = this.repositoryStateCache.get(repository)
    const remote = state.remote
    if (remote === null) {
      throw new Error('The current branch has no pull remote.')
    }
    if (state.isPushPullFetchInProgress) {
      throw new Error('Another network operation is already in progress.')
    }

    const accountKey = getRepositoryCredentialAccountKey(
      this.accounts,
      repository
    )

    let pulled = false
    await this.withPushPullFetch(repository, async () => {
      // This path deliberately bypasses performFailableOperation: scheduler
      // failures are logged and posted to the notification centre, never
      // promoted to an interrupting error dialog.
      if (!this.isScheduledAutomationFenceCurrent(fence)) {
        return
      }
      await pullRepo(repository, remote, {
        accountKey,
        isBackgroundTask: true,
        noVerify: true,
      })
      pulled = true

      // Pull has mutated the checkout. Finish reconciliation even if the user
      // changes the visible repository while Git is running.
      await updateRemoteHEAD(repository, remote, true, accountKey).catch(
        error =>
          log.error(
            'Failed updating remote HEAD after automatic pull',
            error instanceof Error ? error : new Error(String(error))
          )
      )
      await this._refreshRepository(repository)
    })
    return pulled
  }

  private captureScheduledAutomationFence(
    repository: Repository
  ): IScheduledAutomationFence {
    return {
      repositoryIdentity:
        scheduledAutomationRepositoryIdentity(repository) ?? '',
      // Object.create(AppStore.prototype) is used by focused unit tests; keep
      // those structural stores equivalent to a newly constructed store.
      selectionEpoch: this.scheduledAutomationSelectionEpoch ?? 0,
    }
  }

  private isScheduledAutomationFenceCurrent(
    fence: IScheduledAutomationFence
  ): boolean {
    return (
      fence.repositoryIdentity.length > 0 &&
      fence.repositoryIdentity ===
        scheduledAutomationRepositoryIdentity(this.selectedRepository) &&
      fence.selectionEpoch === (this.scheduledAutomationSelectionEpoch ?? 0)
    )
  }

  private canContinueScheduledAutomation(
    fence: IScheduledAutomationFence | null
  ): boolean {
    return fence === null || this.isScheduledAutomationFenceCurrent(fence)
  }

  private refreshMentionables(repository: GitHubRepository) {
    const account = getAccountForEndpoint(this.accounts, repository.endpoint)
    if (!account) {
      return
    }

    this.gitHubUserStore.updateMentionables(repository, account)
  }

  private startPullRequestUpdater(repository: Repository) {
    // We don't want to run the pull request updater when the app is in
    // the background.
    if (this.appIsFocused && isRepositoryWithGitHubRepository(repository)) {
      const account = getAccountForRepository(this.accounts, repository)
      if (account !== null) {
        return this.pullRequestCoordinator.startPullRequestUpdater(
          repository,
          account
        )
      }
    }
    // we always want to stop the current one, to be safe
    this.pullRequestCoordinator.stopPullRequestUpdater()
  }

  private stopPullRequestUpdater() {
    this.pullRequestCoordinator.stopPullRequestUpdater()
  }

  public async fetchPullRequest(repoUrl: string, pr: string) {
    const account = await findAccountForRemoteURL(repoUrl, this.accounts)

    if (account) {
      const api = API.fromAccount(account)
      const remoteUrl = parseRemote(repoUrl)
      if (remoteUrl && remoteUrl.owner && remoteUrl.name) {
        return await api.fetchPullRequest(remoteUrl.owner, remoteUrl.name, pr)
      }
    }
    return null
  }

  private async shouldBackgroundFetch(
    repository: Repository,
    lastPush: Date | null
  ): Promise<boolean> {
    const gitStore = this.gitStoreCache.get(repository)
    const lastFetched = await gitStore.updateLastFetched()

    if (lastFetched === null) {
      return true
    }

    const now = new Date()
    const timeSinceFetch = now.getTime() - lastFetched.getTime()
    const repoName = nameOf(repository)
    if (timeSinceFetch < BackgroundFetchMinimumInterval) {
      const timeInSeconds = Math.floor(timeSinceFetch / 1000)

      log.debug(
        `Skipping background fetch as '${repoName}' was fetched ${timeInSeconds}s ago`
      )
      return false
    }

    if (lastPush === null) {
      return true
    }

    // we should fetch if the last push happened after the last fetch
    if (lastFetched < lastPush) {
      return true
    }

    log.debug(
      `Skipping background fetch since nothing has been pushed to '${repoName}' since the last fetch at ${lastFetched}`
    )

    return false
  }

  private startBackgroundFetching(
    repository: Repository,
    withInitialSkew: boolean
  ) {
    if (this.currentBackgroundFetcher) {
      fatalError(
        `We should only have on background fetcher active at once, but we're trying to start background fetching on ${repository.name} while another background fetcher is still active!`
      )
    }

    if (!repository.gitHubRepository) {
      return
    }

    // Todo: add logic to background checker to check the API before fetching
    // similar to what's being done in `refreshAllIndicators`
    const fetcher = new BackgroundFetcher(
      repository,
      this.accountsStore,
      r => this._fetch(r, FetchType.BackgroundTask),
      r => this.shouldBackgroundFetch(r, null)
    )
    fetcher.start(withInitialSkew)
    this.currentBackgroundFetcher = fetcher
  }

  /** Load the initial state for the app. */
  public async loadInitialState() {
    // The CLI's "has no upstream branch" stop has an official remedy —
    // push.autoSetupRemote — and this applies it automatically: an unset key
    // becomes true so a first push of a new branch publishes in the CLI
    // exactly as it does in the app. An explicit user value, true or false,
    // is never overwritten, and a config failure never blocks startup.
    ensurePushAutoSetupRemote()
      .then(result => {
        if (result === 'enabled') {
          log.info(
            '[AppStore] enabled push.autoSetupRemote in the global Git config'
          )
        }
      })
      .catch(error => log.error('Failed ensuring push.autoSetupRemote', error))

    const [accounts, repositories] = await Promise.all([
      this.accountsStore.getAll(),
      this.repositoriesStore.getAll(),
    ])

    log.info(
      `[AppStore] loading ${repositories.length} repositories from store`
    )
    accounts.forEach(a => {
      log.info(`[AppStore] found account: ${a.login} (${a.name})`)
    })

    this.accounts = accounts
    this.repositories = repositories

    this.updateRepositorySelectionAfterRepositoriesChanged()

    this.sidebarWidth = constrain(
      getNumber(sidebarWidthConfigKey, defaultSidebarWidth)
    )
    this.commitSummaryWidth = constrain(
      getNumber(commitSummaryWidthConfigKey, defaultCommitSummaryWidth)
    )
    this.stashedFilesWidth = constrain(
      getNumber(stashedFilesWidthConfigKey, defaultStashedFilesWidth)
    )
    this.pullRequestFileListWidth = constrain(
      getNumber(pullRequestFileListConfigKey, defaultPullRequestFileListWidth)
    )
    this.branchDropdownWidth = constrain(
      getNumber(branchDropdownWidthConfigKey, defaultBranchDropdownWidth)
    )
    this.worktreeDropdownWidth = constrain(
      getNumber(worktreeDropdownWidthConfigKey, defaultWorktreeDropdownWidth)
    )
    this.pushPullButtonWidth = constrain(
      getNumber(pushPullButtonWidthConfigKey, defaultPushPullButtonWidth)
    )

    this.updateResizableConstraints()
    // TODO: Initiliaze here for now... maybe move to dialog mounting
    this.updatePullRequestResizableConstraints()

    this.askToMoveToApplicationsFolderSetting = getBoolean(
      askToMoveToApplicationsFolderKey,
      askToMoveToApplicationsFolderDefault
    )

    this.useExternalCredentialHelper = useExternalCredentialHelper()

    this.askForConfirmationOnRepositoryRemoval = getBoolean(
      confirmRepoRemovalKey,
      confirmRepoRemovalDefault
    )

    // We're planning to flip the default value to false. As such we'll
    // start persisting the current behavior to localstorage, so we
    // can change the default in the future without affecting current
    // users by removing this if statement.
    if (getBoolean(showCommitLengthWarningKey) === undefined) {
      setBoolean(showCommitLengthWarningKey, true)
    }

    this.showCommitLengthWarning = getBoolean(
      showCommitLengthWarningKey,
      showCommitLengthWarningDefault
    )

    this.confirmDiscardChanges = getBoolean(
      confirmDiscardChangesKey,
      confirmDiscardChangesDefault
    )

    this.confirmDiscardChangesPermanently = getBoolean(
      confirmDiscardChangesPermanentlyKey,
      confirmDiscardChangesPermanentlyDefault
    )

    this.confirmDiscardStash = getBoolean(
      confirmDiscardStashKey,
      confirmDiscardStashDefault
    )

    this.confirmCheckoutCommit = getBoolean(
      confirmCheckoutCommitKey,
      confirmCheckoutCommitDefault
    )

    this.askForConfirmationOnForcePush = getBoolean(
      confirmForcePushKey,
      askForConfirmationOnForcePushDefault
    )

    this.confirmUndoCommit = getBoolean(
      confirmUndoCommitKey,
      confirmUndoCommitDefault
    )

    this.confirmCommitFilteredChanges = getBoolean(
      confirmCommitFilteredChangesKey,
      confirmCommitFilteredChangesDefault
    )

    this.confirmCommitMessageOverride = getBoolean(
      confirmCommitMessageOverrideKey,
      confirmCommitMessageOverrideDefault
    )

    this.confirmWorktreeRemoval = getBoolean(
      confirmWorktreeRemovalKey,
      confirmWorktreeRemovalDefault
    )

    this.autoSwitchAccountToRepositoryOwner = getBoolean(
      autoSwitchAccountToRepositoryOwnerKey,
      autoSwitchAccountToRepositoryOwnerDefault
    )

    this.errorPresentationStyle = getErrorPresentationStyle()

    this.uncommittedChangesStrategy =
      getEnum(uncommittedChangesStrategyKey, UncommittedChangesStrategy) ??
      defaultUncommittedChangesStrategy

    // Adopt the editor the user last chose straight from local storage so the
    // shell can paint immediately. Confirming it is still installed means
    // enumerating editors across the filesystem and (on Windows) the registry,
    // which used to hold the entire window blank until it finished; that check
    // now runs in loadDeferredInitialState().
    //
    // Showing the cached choice while the check runs is safe here because a
    // stale value cannot change what any button does: every launch path calls
    // findEditorOrDefault() again first and reports a clear ExternalEditorError
    // when nothing suitable is installed. Nothing is written, moved or
    // discarded on the strength of this value.
    this.selectedExternalEditor =
      localStorage.getItem(externalEditorKey) || null
    this.externalEditorDiscoveryLoad.reset(this.selectedExternalEditor)

    const shellValue = localStorage.getItem(shellKey)
    this.selectedShell = shellValue ? parseShell(shellValue) : DefaultShell

    this.updateMenuLabelsForSelectedRepository()

    const imageDiffTypeValue = localStorage.getItem(imageDiffTypeKey)
    this.imageDiffType =
      imageDiffTypeValue === null
        ? imageDiffTypeDefault
        : parseInt(imageDiffTypeValue)

    this.hideWhitespaceInChangesDiff = getBoolean(
      hideWhitespaceInChangesDiffKey,
      false
    )
    this.hideWhitespaceInHistoryDiff = getBoolean(
      hideWhitespaceInHistoryDiffKey,
      false
    )
    this.hideWhitespaceInPullRequestDiff = getBoolean(
      hideWhitespaceInPullRequestDiffKey,
      false
    )
    this.commitSpellcheckEnabled = getBoolean(
      commitSpellcheckEnabledKey,
      commitSpellcheckEnabledDefault
    )
    this.showSideBySideDiff = getShowSideBySideDiff()

    this.selectedTheme = getPersistedThemeName()
    // Make sure the persisted theme is applied
    setPersistedTheme(this.selectedTheme)

    this.currentTheme = await getCurrentlyAppliedTheme()

    this.scheduledBaseAppearanceCustomization = this.appearanceCustomization
    this.scheduledSettingsRuntime.start()

    this.selectedTabSize = getNumber(tabSizeKey, tabSizeDefault)

    themeChangeMonitor.onThemeChanged(theme => {
      // A scheduled light/dark value is an explicit overlay. The operating
      // system may still report a change while that overlay is active, but it
      // must not leak through until the schedule stops applying a theme.
      if (
        this.scheduledThemeOverride !== null &&
        this.scheduledThemeOverride !== ApplicationTheme.System
      ) {
        return
      }
      this.currentTheme = theme
      this.emitUpdate()
    })

    this.lastThankYou = getObject<ILastThankYou>(lastThankYouKey)

    this.useCustomEditor =
      enableCustomIntegration() && getBoolean(useCustomEditorKey, false)
    this.customEditor = getObject<ICustomIntegration>(customEditorKey) ?? null

    this.useCustomShell =
      enableCustomIntegration() && getBoolean(useCustomShellKey, false)
    this.customShell = getObject<ICustomIntegration>(customShellKey) ?? null
    this.branchPresetScript =
      getObject<ICustomIntegration>(branchPresetScriptKey) ?? null

    // Migrate custom editor and shell to the new format if needed. This
    // will persist the new format to local storage.
    // Hopefully we can remove this migration in the future.
    const migratedCustomEditor = migratedCustomIntegration(this.customEditor)
    if (migratedCustomEditor !== null) {
      this._setCustomEditor(migratedCustomEditor)
    }
    const migratedCustomShell = migratedCustomIntegration(this.customShell)
    if (migratedCustomShell !== null) {
      this._setCustomShell(migratedCustomShell)
    }

    this.pullRequestSuggestedNextAction =
      getEnum(
        pullRequestSuggestedNextActionKey,
        PullRequestSuggestedNextAction
      ) ?? defaultPullRequestSuggestedNextAction

    // Always false if the feature flag is disabled.
    this.underlineLinks = getBoolean(underlineLinksKey, underlineLinksDefault)

    this.showDiffCheckMarks = getBoolean(
      showDiffCheckMarksKey,
      showDiffCheckMarksDefault
    )

    this.alwaysShowWorktreeList = getBoolean(alwaysShowWorktreeListKey, false)

    this.preferAbsoluteDates = getPreferAbsoluteDates()
    this.branchSortOrder =
      getEnum(branchSortOrderKey, BranchSortOrder) ?? DefaultBranchSortOrder

    this.commitMessageGenerationDisclaimerLastSeen =
      getNumber(commitMessageGenerationDisclaimerLastSeenKey) ?? null

    this.commitMessageGenerationButtonClicked = getBoolean(
      commitMessageGenerationButtonClickedKey,
      false
    )

    this.copilotConflictResolutionDisclaimerLastSeen =
      getNumber(copilotConflictResolutionDisclaimerLastSeenKey) ?? null

    // The key was originally a boolean; migrate old `true` values to 1.
    const rawClickCount = localStorage.getItem(
      copilotConflictResolutionClickCountKey
    )
    if (rawClickCount === 'true' || rawClickCount === '1') {
      this.copilotConflictResolutionClickCount = 1
      setNumber(copilotConflictResolutionClickCountKey, 1)
    } else {
      this.copilotConflictResolutionClickCount =
        getNumber(copilotConflictResolutionClickCountKey) ?? 0
    }

    this.alwaysUseCopilotForConflictResolution = getBoolean(
      alwaysUseCopilotForConflictResolutionKey,
      false
    )

    this.showChangesFilter = getBoolean(
      showChangesFilterKey,
      showChangesFilterDefault
    )

    this.selectedCopilotModels = this.loadCopilotModelSelections()
    this.selectedCopilotModelsByAccount =
      this.loadCopilotModelSelectionsByAccount()
    this.migrateCopilotModelSelections()
    this.byokProviders = loadBYOKProviders()

    this.emitUpdateNow()

    // Filesystem/registry editor discovery, durable queue recovery and network
    // refreshes must not keep the first usable shell hidden.
    if (!this.deferredStartupShutdown) {
      const deferredStartupGeneration = ++this.deferredStartupGeneration
      void this.loadDeferredInitialState(deferredStartupGeneration).catch(
        error => {
          if (this.isDeferredStartupCurrent(deferredStartupGeneration)) {
            this.reportDeferredStartupFailure(
              'Deferred startup coordinator',
              error instanceof Error ? error : new Error(String(error))
            )
          }
        }
      )
    }

    this.updateMenuLabelsForSelectedRepository()
  }

  private isDeferredStartupCurrent(generation: number): boolean {
    return (
      !this.deferredStartupShutdown &&
      generation === this.deferredStartupGeneration
    )
  }

  private async loadDeferredInitialState(generation: number): Promise<void> {
    const editorDiscovery = this.runDeferredStartupStep(
      'External editor availability',
      async () => {
        if (!this.isDeferredStartupCurrent(generation)) {
          return
        }
        const selectionGeneration = this.externalEditorSelectionGeneration
        const completion = await this.externalEditorDiscoveryLoad.run(() =>
          this.lookupSelectedExternalEditor()
        )
        if (
          !completion.accepted ||
          !this.isDeferredStartupCurrent(generation) ||
          selectionGeneration !== this.externalEditorSelectionGeneration
        ) {
          return
        }
        if (completion.state.kind === 'failed') {
          throw completion.state.error
        }

        await this.updateSelectedExternalEditor(completion.state.value)
        if (
          !this.isDeferredStartupCurrent(generation) ||
          this.selectedExternalEditor !== completion.state.value
        ) {
          return
        }
        if (completion.state.value === null) {
          localStorage.removeItem(externalEditorKey)
        } else {
          localStorage.setItem(externalEditorKey, completion.state.value)
        }
        this.updateMenuLabelsForSelectedRepository()
        this.emitUpdate()
      },
      generation
    )

    const accountRefresh = this.runDeferredStartupStep(
      'Account refresh',
      async () => {
        if (!this.isDeferredStartupCurrent(generation)) {
          return
        }
        await this.accountsStore.refresh()
      },
      generation
    )

    const scopeAudit = accountRefresh.then(async refreshed => {
      if (!refreshed || !this.isDeferredStartupCurrent(generation)) {
        return false
      }
      return this.runDeferredStartupStep(
        'Account permission audit',
        async () => {
          await this.auditAccountOAuthScopes(generation)
        },
        generation
      )
    })

    const cheapLfsCredentialCleanup = this.runDeferredStartupStep(
      'Cheap LFS legacy credential cleanup',
      async () => {
        if (!this.isDeferredStartupCurrent(generation)) {
          return
        }
        const result = await cleanupLegacyCheapLfsPayloadPasswords(
          this.repositories
        )
        if (
          result.kind === 'unavailable' ||
          result.kind === 'cleanup-pending'
        ) {
          throw new Error(
            'The operating-system credential vault could not finish Cheap LFS credential cleanup. It will retry at the next startup.'
          )
        }
      },
      generation
    )

    // Auto-clone observes the recovered queue, so preserve this one dependency
    // while allowing every unrelated deferred step to make progress in parallel.
    const cloneQueueRecovered = await this.runDeferredStartupStep(
      'Clone queue recovery',
      async () => {
        if (!this.isDeferredStartupCurrent(generation)) {
          return
        }
        await this.cloningRepositoriesStore.initializeDirectCloneRecovery()
        if (!this.isDeferredStartupCurrent(generation)) {
          return
        }
        await this.batchCloneStore.initialize()
        if (!this.isDeferredStartupCurrent(generation)) {
          return
        }
        await this.finalizeBatchClone()
        if (!this.isDeferredStartupCurrent(generation)) {
          return
        }
        this.notifyRecoveredBatchClone()
        this.emitUpdate()
      },
      generation
    )
    if (cloneQueueRecovered && this.isDeferredStartupCurrent(generation)) {
      await this.runDeferredStartupStep(
        'Automatic clone monitoring',
        async () => {
          if (this.isDeferredStartupCurrent(generation)) {
            this.autoCloneStore.start()
          }
        },
        generation
      )
    }

    await Promise.all([
      editorDiscovery,
      accountRefresh,
      scopeAudit,
      cheapLfsCredentialCleanup,
    ])
  }

  private notifyRecoveredBatchClone(): void {
    const recoveredBatch = this.batchCloneStore.getState()
    if (recoveredBatch?.isPaused === true) {
      const interrupted = recoveredBatch.items.filter(item => {
        const kind = recoveredBatch.statuses.get(item.path)?.kind
        return kind === 'interrupted' || kind === 'pending'
      }).length
      this.postNotification({
        kind: 'clone-batch',
        title: 'Clone queue recovered',
        body: `${interrupted} ${
          interrupted === 1 ? 'repository needs' : 'repositories need'
        } to be resumed after the previous app session ended. Existing destination data will be inspected, never deleted.`,
      })
      if (recoveredBatch.source === 'manual') {
        void this._showPopup({ type: PopupType.BatchCloneProgress })
      }
    }
  }

  /**
   * Contain one optional startup task without cancelling its siblings. A
   * failure is both diagnostic and visible in the non-blocking notification
   * centre; no modal is opened and no rejection is left unobserved.
   */
  private async runDeferredStartupStep(
    label: string,
    action: () => Promise<void>,
    generation?: number
  ): Promise<boolean> {
    try {
      await action()
      return (
        generation === undefined || this.isDeferredStartupCurrent(generation)
      )
    } catch (error) {
      if (
        generation === undefined ||
        this.isDeferredStartupCurrent(generation)
      ) {
        this.reportDeferredStartupFailure(
          label,
          error instanceof Error ? error : new Error(String(error))
        )
      }
      return false
    }
  }

  private reportDeferredStartupFailure(label: string, error: Error): void {
    try {
      log.error(`${label} failed during deferred startup`, error)
    } catch {
      // A diagnostic sink must not take down the already usable shell.
    }
    try {
      sendNonFatalException(
        'deferredStartup',
        new Error(`${label}: ${error.message}`)
      )
    } catch {
      // Continue to the visible notification when telemetry is unavailable.
    }
    try {
      this.postNotification({
        kind: 'app-error',
        title: 'A background startup task could not finish',
        body: `${label}: ${error.message} Desktop Material remains usable; reopen the affected surface to retry.`,
      })
    } catch {
      // Startup remains contained even if notification persistence is down.
    }
  }

  /**
   * Detect signed-in GitHub accounts whose tokens predate the scopes the
   * app's current features need (e.g. Releases requires the full `repo`
   * grant) and offer a re-authorization once per account per session.
   */
  private async auditAccountOAuthScopes(
    deferredStartupGeneration?: number
  ): Promise<void> {
    const accounts = await this.accountsStore.getAll()

    for (const account of accounts) {
      if (
        deferredStartupGeneration !== undefined &&
        !this.isDeferredStartupCurrent(deferredStartupGeneration)
      ) {
        return
      }
      if (account.provider !== undefined && account.provider !== 'github') {
        continue
      }
      const key = getAccountKey(account)
      if (this.scopeAuditedAccounts.has(key)) {
        continue
      }

      try {
        const api = API.fromAccount(account)
        const header = await api.fetchGrantedOAuthScopes()
        const currentAccount = (await this.accountsStore.getAll()).find(
          candidate =>
            getAccountKey(candidate) === key &&
            candidate.token === account.token
        )
        if (
          currentAccount === undefined ||
          (deferredStartupGeneration !== undefined &&
            !this.isDeferredStartupCurrent(deferredStartupGeneration))
        ) {
          continue
        }

        this.scopeAuditedAccounts.add(key)
        if (header === null || header.length === 0) {
          // Fine-grained tokens and some proxies report no scopes; there is
          // nothing reliable to compare against.
          continue
        }
        const missing = missingRequiredScopes(parseGrantedScopes(header))
        if (missing.length > 0) {
          if (isScopePromptDismissed(key, missing)) {
            log.debug(
              `Scope prompt for ${account.login} was dismissed for these ` +
                `scopes; not re-prompting at launch`
            )
            continue
          }
          this._showPopup({
            type: PopupType.InsufficientOAuthScopes,
            account,
            missingScopes: missing,
          })
          return
        }
        // Nothing is missing anymore; a stale "Not now" answer should not
        // suppress a future prompt if the app later requires new scopes.
        clearDismissedScopePrompt(key)
      } catch (e) {
        this.scopeAuditedAccounts.delete(key)
        log.debug(
          `Scope audit for ${account.login} failed; leaving it retryable`,
          e
        )
      }
    }
  }

  /**
   * Persist a "Not now" answer to the insufficient-scopes prompt so the
   * launch-time audit stops re-prompting for the same missing scopes. The
   * prompt returns only when the app starts requiring a scope the user has
   * not been asked about yet.
   */
  public _recordInsufficientScopesDismissal(
    account: Account,
    missingScopes: ReadonlyArray<string>
  ): void {
    recordDismissedScopePrompt(getAccountKey(account), missingScopes)
  }

  /**
   * Determine whether the worktree dropdown is currently shown in the toolbar.
   *
   * This mirrors the render condition in `App.renderWorktreeToolbarButton`: the
   * dropdown is shown when worktree support is enabled and either the selected
   * repository has at least one linked worktree (i.e. more than just the main
   * worktree) or the worktree foldout is currently open (which lets the user
   * create their first worktree from the toolbar).
   */
  private isWorktreeDropdownVisible(): boolean {
    if (!enableWorktreeSupport()) {
      return false
    }

    const repository = this.selectedRepository
    if (!(repository instanceof Repository)) {
      return false
    }

    return shouldShowWorktreeDropdown(
      this.repositoryStateCache.get(repository).worktrees.length,
      this.currentFoldout?.type === FoldoutType.Worktree,
      this.alwaysShowWorktreeList
    )
  }

  /**
   * Calculate the constraints of our resizable panes whenever the window
   * dimensions change.
   */
  private updateResizableConstraints() {
    const showWorktreeDropdown = this.isWorktreeDropdownVisible()

    // The combined width of the toolbar buttons (worktree, branch, push/pull).
    // Since the repository list toolbar button width is tied to the width of
    // the sidebar we can't let it push these buttons off screen.
    const toolbarButtonsMinWidth =
      defaultPushPullButtonWidth +
      defaultBranchDropdownWidth +
      (showWorktreeDropdown ? defaultWorktreeDropdownWidth : 0)
    const numButtons = 2 + (showWorktreeDropdown ? 1 : 0)

    // Start with all the available width
    let available = window.innerWidth

    // // The tutorial currently has a fixed-width sidebar which we have to account
    // // for so it makes sense to limit the width of the file list in order to
    // // give the tutorial enough space to show its content.
    const tutorialMinWidth =
      this.currentOnboardingTutorialStep === TutorialStep.NotApplicable
        ? 0
        : 650

    // Working our way from left to right (i.e. giving priority to the leftmost
    // pane when we need to constrain the width)
    //
    // 220 was determined as the minimum value since it is the smallest width
    // that will still fit the placeholder text in the branch selector textbox
    // of the history tab
    const maxSidebarWidth =
      available - Math.max(toolbarButtonsMinWidth, tutorialMinWidth)
    this.sidebarWidth = constrain(this.sidebarWidth, 220, maxSidebarWidth)

    // Now calculate the width we have left to distribute for the other panes
    available -= clamp(this.sidebarWidth)

    // This is a pretty silly width for a diff but it will fit ~9 chars per line
    // in unified mode after subtracting the width of the unified gutter and ~4
    // chars per side in split diff mode. No one would want to use it this way
    // but it doesn't break the layout and it allows users to temporarily
    // maximize the width of the file list to see long path names.
    const diffPaneMinWidth = 150
    const filesMax = available - diffPaneMinWidth

    this.commitSummaryWidth = constrain(this.commitSummaryWidth, 100, filesMax)
    this.stashedFilesWidth = constrain(this.stashedFilesWidth, 100, filesMax)

    // Allocate worktree first (highest priority), then branch, then
    // push-pull. The foldouts are laid out in this order, so the width
    // constraints should follow the same order. Each subsequent allocation
    // uses the clamped value of the previous to prevent the total from
    // exceeding the available space.
    const worktreeDropdownMax =
      available - defaultBranchDropdownWidth - defaultPushPullButtonWidth
    this.worktreeDropdownWidth = constrain(
      this.worktreeDropdownWidth,
      Math.min(available / numButtons - 10, 170),
      worktreeDropdownMax
    )

    const branchDropdownMax =
      available -
      (showWorktreeDropdown ? clamp(this.worktreeDropdownWidth) : 0) -
      defaultPushPullButtonWidth
    const minimumBranchDropdownWidth =
      defaultBranchDropdownWidth > available / numButtons
        ? available / numButtons - 10
        : defaultBranchDropdownWidth
    this.branchDropdownWidth = constrain(
      this.branchDropdownWidth,
      minimumBranchDropdownWidth,
      branchDropdownMax
    )

    const pushPullButtonMaxWidth =
      available -
      clamp(this.branchDropdownWidth) -
      (showWorktreeDropdown ? clamp(this.worktreeDropdownWidth) : 0)
    const minimumPushPullToolBarWidth =
      defaultPushPullButtonWidth > available / numButtons
        ? available / numButtons
        : defaultPushPullButtonWidth
    this.pushPullButtonWidth = constrain(
      this.pushPullButtonWidth,
      minimumPushPullToolBarWidth,
      pushPullButtonMaxWidth
    )
  }

  /**
   * Calculate the constraints of the resizable pane in the pull request dialog
   * whenever the window dimensions change.
   */
  private updatePullRequestResizableConstraints() {
    // TODO: Get width of PR dialog -> determine if we will have default width
    // for pr dialog. The goal is for it expand to fill some percent of
    // available window so it will change on window resize. We may have some max
    // value and min value of where to derive a default is we cannot obtain the
    // width for some reason (like initialization nad no pr dialog is open)
    // Thoughts -> ß
    // 1. Use dialog id to grab dialog if exists, else use default
    // 2. Pass dialog width up when and call this contrainst on dialog mounting
    //    to initialize and subscribe to window resize inside dialog to be able
    //    to pass up dialog width on window resize.

    // Get the width of the dialog
    const available = 850
    const dialogPadding = 20

    // This is a pretty silly width for a diff but it will fit ~9 chars per line
    // in unified mode after subtracting the width of the unified gutter and ~4
    // chars per side in split diff mode. No one would want to use it this way
    // but it doesn't break the layout and it allows users to temporarily
    // maximize the width of the file list to see long path names.
    const diffPaneMinWidth = 150
    const filesListMax = available - dialogPadding - diffPaneMinWidth

    this.pullRequestFileListWidth = constrain(
      this.pullRequestFileListWidth,
      100,
      filesListMax
    )
  }

  private updateSelectedExternalEditor(
    selectedEditor: string | null
  ): Promise<void> {
    this.selectedExternalEditor = selectedEditor
    this.externalEditorSelectionGeneration += 1

    // Make sure we keep the resolved (cached) editor
    // in sync when the user changes their editor choice.
    return this._resolveCurrentEditor()
  }

  private async lookupSelectedExternalEditor(): Promise<string | null> {
    const editors = (await getAvailableEditors()).map(found => found.editor)

    const value = localStorage.getItem(externalEditorKey)
    // ensure editor is still installed
    if (value && editors.includes(value)) {
      return value
    }

    if (editors.length) {
      return editors[0]
    }

    return null
  }

  /**
   * Update menu labels for the selected repository.
   *
   * If selected repository type is a `CloningRepository` or
   * `MissingRepository`, the menu labels will be updated but they will lack
   * the expected `IRepositoryState` and revert to the default values.
   */
  private updateMenuLabelsForSelectedRepository() {
    const { selectedState } = this.getState()

    if (
      selectedState !== null &&
      selectedState.type === SelectionType.Repository
    ) {
      this.updateMenuItemLabels(selectedState.state)
    } else {
      this.updateMenuItemLabels(null)
    }
  }

  /**
   * Update the menus in the main process using the provided repository state
   *
   * @param state the current repository state, or `null` if the repository is
   *              being cloned or is missing
   */
  private updateMenuItemLabels(state: IRepositoryState | null) {
    const {
      useCustomShell,
      selectedShell,
      selectedRepository,
      askForConfirmationOnRepositoryRemoval,
      askForConfirmationOnForcePush,
    } = this

    const editorOverride =
      selectedRepository instanceof Repository &&
      selectedRepository.customEditorOverride !== null
        ? selectedRepository.customEditorOverride
        : null
    const editorUsesCustom =
      editorOverride?.useCustomEditor ?? this.useCustomEditor
    const editorName = editorOverride
      ? editorOverride.selectedExternalEditor
      : this.selectedExternalEditor

    const labels: MenuLabelsEvent = {
      selectedShell: useCustomShell ? null : selectedShell,
      selectedExternalEditor: editorUsesCustom ? null : editorName,
      askForConfirmationOnRepositoryRemoval,
      askForConfirmationOnForcePush,
    }

    if (state === null) {
      updatePreferredAppMenuItemLabels(labels)
      return
    }

    const { changesState, branchesState, aheadBehind } = state
    const { currentPullRequest } = branchesState

    let contributionTargetDefaultBranch: string | undefined
    if (selectedRepository instanceof Repository) {
      contributionTargetDefaultBranch =
        findContributionTargetDefaultBranch(selectedRepository, branchesState)
          ?.name ?? undefined
    }

    // From the menu, we'll offer to force-push whenever it's possible, regardless
    // of whether or not the user performed any action we know would be followed
    // by a force-push.
    const isForcePushForCurrentRepository =
      getCurrentBranchForcePushState(branchesState, aheadBehind) !==
      ForcePushBranchState.NotAvailable

    const isStashedChangesVisible =
      changesState.selection.kind === ChangesSelectionKind.Stash

    // Multiple stashes are additive, so creating another never needs an
    // overwrite warning.
    const askForConfirmationWhenStashingAllChanges = false

    updatePreferredAppMenuItemLabels({
      ...labels,
      contributionTargetDefaultBranch,
      isForcePushForCurrentRepository,
      isStashedChangesVisible,
      hasCurrentPullRequest: currentPullRequest !== null,
      askForConfirmationWhenStashingAllChanges,
      isChangesFilterVisible: this.showChangesFilter,
      remoteWebHostName:
        selectedRepository instanceof Repository
          ? getDefaultRemoteWebPage(
              selectedRepository,
              state.remotes,
              state.remote?.name ?? null
            )?.hostName
          : undefined,
    })
  }

  private updateRepositorySelectionAfterRepositoriesChanged() {
    const selectedRepository = this.selectedRepository
    let newSelectedRepository: Repository | CloningRepository | null =
      this.selectedRepository
    if (selectedRepository) {
      const r = isSubmoduleRepository(selectedRepository)
        ? this.getCurrentSubmoduleParent(selectedRepository) === null
          ? null
          : selectedRepository
        : this.repositories.find(
            r =>
              r.constructor === selectedRepository.constructor &&
              r.id === selectedRepository.id
          ) || null

      newSelectedRepository = r
    }

    if (newSelectedRepository === null && this.repositories.length > 0) {
      const lastSelectedID = getNumber(LastSelectedRepositoryIDKey, 0)
      if (lastSelectedID > 0) {
        newSelectedRepository =
          this.repositories.find(r => r.id === lastSelectedID) || null
      }

      if (!newSelectedRepository) {
        newSelectedRepository = this.repositories[0]
      }
    }

    const repositoryChanged =
      (selectedRepository &&
        newSelectedRepository &&
        selectedRepository.hash !== newSelectedRepository.hash) ||
      (selectedRepository && !newSelectedRepository) ||
      (!selectedRepository && newSelectedRepository)
    if (repositoryChanged) {
      this._selectRepository(newSelectedRepository)
      this.emitUpdate()
    }
  }

  /**
   * A stat signature for the repository index. Any staging change bumps the
   * index file's size or modification time, so this closes the "an out-of-app
   * `git add` changed the index without touching a working-tree file" gap in
   * the inventory cache key. `null` when the index cannot be measured, which
   * yields its own distinct key section.
   */
  private async cheapLfsIndexSignature(
    repository: Repository
  ): Promise<string | null> {
    try {
      const stats = await lstat(Path.join(repository.resolvedGitDir, 'index'))
      return `${stats.size}:${stats.mtimeMs}`
    } catch {
      return null
    }
  }

  /**
   * Return the Cheap LFS pointer inventory for the status-projection path,
   * served from the `cheapLfsInventoryCache` memo when nothing that could change
   * the inventory has changed. The key captures HEAD, the index signature, and
   * every changed path's identity plus working-tree stat, so an unchanged
   * repository reuses the previous scan and a mutation always recomputes. A
   * very large change set skips the cache (the stat pass would cost more than
   * the memo saves and would miss on every refresh regardless).
   */
  private async listCheapLfsPointersForStatus(
    repository: Repository,
    status: IStatusResult
  ): Promise<ReadonlyArray<ICheapLfsManagedPointerEntry>> {
    const files = status.workingDirectory.files
    if (
      this.cheapLfsInventoryCache === undefined ||
      files.length > CheapLfsInventoryChangedPathCap
    ) {
      return listAllCheapLfsPointers(repository)
    }
    const changes = await Promise.all(
      files.map(async (file): Promise<ICheapLfsInventoryChangeSignal> => {
        try {
          const stats = await lstat(Path.join(repository.path, file.path))
          return {
            id: file.id,
            mtimeMs: stats.mtimeMs,
            sizeInBytes: stats.size,
          }
        } catch {
          return { id: file.id, mtimeMs: null, sizeInBytes: null }
        }
      })
    )
    const key = buildCheapLfsInventoryKey(
      status.currentTip,
      await this.cheapLfsIndexSignature(repository),
      changes
    )
    return this.cheapLfsInventoryCache.getOrCompute(repository.path, key, () =>
      listAllCheapLfsPointers(repository)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _loadStatus(
    repository: Repository,
    clearPartialState: boolean = false
  ): Promise<IStatusResult | null> {
    const gitStore = this.gitStoreCache.get(repository)
    let status = await gitStore.loadStatus()

    if (status === null || !this.isTemporaryRepositoryActive(repository)) {
      return null
    }

    if (!isSubmoduleRepository(repository)) {
      try {
        status = projectCheapLfsMaterializedStatus(
          status,
          await this.listCheapLfsPointersForStatus(repository, status)
        )
      } catch (error) {
        // Keep Git's real status visible when inventory cannot be proven. The
        // commit preflight repeats the inventory and fails before staging, so
        // a partial/corrupt pointer scan can never make restored raw bytes look
        // safe to commit.
        log.error('Cheap LFS status projection failed', error)
      }
    }

    this.repositoryStateCache.updateChangesState(repository, state =>
      updateChangedFiles(state, status, clearPartialState)
    )

    // The first real status result is now applied: an empty working directory
    // from here on genuinely means "no local changes", so the Changes view may
    // stop showing the explicit "computing" state.
    this.repositoryStateCache.updateChangesState(repository, () => ({
      hasLoadedStatus: true,
    }))

    this.repositoryStateCache.updateChangesState(repository, state => ({
      conflictState: updateConflictState(state, status, this.statsStore),
    }))

    this.updateMultiCommitOperationConflictsIfFound(repository)
    await this.initializeMultiCommitOperationIfConflictsFound(
      repository,
      status
    )

    if (!this.isTemporaryRepositoryActive(repository)) {
      return null
    }

    if (this.selectedRepository === repository) {
      this._triggerConflictsFlow(repository, status)
    }

    this.emitUpdate()

    // A commit can spend time hashing and uploading a large cheap-LFS file.
    // Status refreshes during those pre-Git phases must not repeatedly spawn a
    // full-file `git diff` against the original multi-gigabyte binary. Once the
    // real Git commit starts, refresh the diff normally so the post-commit
    // selection cannot retain stale content.
    const commitState = this.repositoryStateCache.get(repository)
    if (
      !commitState.isCommitting ||
      commitState.commitOperationPhase?.kind === 'git-commit'
    ) {
      this.updateChangesWorkingDirectoryDiff(repository)
    }

    return status
  }

  /**
   * This method is to initialize a multi commit operation state on app load
   * if conflicts are found but not multi commmit operation exists.
   */
  private async initializeMultiCommitOperationIfConflictsFound(
    repository: Repository,
    status: IStatusResult
  ) {
    const state = this.repositoryStateCache.get(repository)
    const {
      changesState: { conflictState },
      multiCommitOperationState,
      branchesState,
    } = state

    if (conflictState === null) {
      this.clearConflictsFlowVisuals(state)
      return
    }

    if (multiCommitOperationState !== null) {
      return
    }

    let operationDetail: MultiCommitOperationDetail
    let targetBranch: Branch | null = null
    let commits: ReadonlyArray<Commit | CommitOneLine> = []
    let originalBranchTip: string | null = ''
    let progress: IMultiCommitOperationProgress | undefined = undefined

    if (branchesState.tip.kind === TipState.Valid) {
      targetBranch = branchesState.tip.branch
      originalBranchTip = targetBranch.tip.sha
    }

    if (isMergeConflictState(conflictState)) {
      operationDetail = {
        kind: MultiCommitOperationKind.Merge,
        isSquash: status.squashMsgFound,
        sourceBranch: null,
      }
      originalBranchTip = targetBranch !== null ? targetBranch.tip.sha : null
    } else if (isRebaseConflictState(conflictState)) {
      const snapshot = await getRebaseSnapshot(repository)
      const rebaseState = await getRebaseInternalState(repository)
      if (snapshot === null || rebaseState === null) {
        return
      }

      originalBranchTip = rebaseState.originalBranchTip
      commits = snapshot.commits
      progress = snapshot.progress
      operationDetail = {
        kind: MultiCommitOperationKind.Rebase,
        sourceBranch: null,
        commits,
        currentTip: rebaseState.baseBranchTip,
      }

      const commit = await getCommit(repository, rebaseState.originalBranchTip)

      if (commit !== null) {
        targetBranch = new Branch(
          rebaseState.targetBranch,
          null,
          commit,
          BranchType.Local,
          `refs/heads/${rebaseState.targetBranch}`
        )
      }
    } else if (isCherryPickConflictState(conflictState)) {
      const snapshot = await getCherryPickSnapshot(repository)
      if (snapshot === null || !this.isTemporaryRepositoryActive(repository)) {
        return
      }

      originalBranchTip = null
      commits = snapshot.commits
      progress = snapshot.progress
      operationDetail = {
        kind: MultiCommitOperationKind.CherryPick,
        sourceBranch: null,
        branchCreated: false,
        commits,
      }

      this.repositoryStateCache.updateMultiCommitOperationUndoState(
        repository,
        () => ({
          undoSha: snapshot.targetBranchUndoSha,
          branchName: '',
        })
      )
    } else {
      assertNever(conflictState, `Unsupported conflict kind`)
    }

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    this._initializeMultiCommitOperation(
      repository,
      operationDetail,
      targetBranch,
      commits,
      originalBranchTip,
      false
    )

    if (progress === undefined) {
      return
    }

    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        progress: progress as IMultiCommitOperationProgress,
      })
    )
  }
  /**
   * Push changes from latest conflicts into current multi step operation step, if needed
   *  - i.e. - multiple instance of running in to conflicts
   */
  private updateMultiCommitOperationConflictsIfFound(repository: Repository) {
    const state = this.repositoryStateCache.get(repository)
    const { changesState, multiCommitOperationState } =
      this.repositoryStateCache.get(repository)
    const { conflictState } = changesState

    if (conflictState === null || multiCommitOperationState === null) {
      this.clearConflictsFlowVisuals(state)
      return
    }

    const { step, operationDetail } = multiCommitOperationState
    if (
      step.kind !== MultiCommitOperationStepKind.ShowConflicts &&
      step.kind !== MultiCommitOperationStepKind.ShowCopilotConflicts
    ) {
      return
    }

    const { manualResolutions } = conflictState

    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        step: {
          ...step,
          conflictState: { ...step.conflictState, manualResolutions },
        },
      })
    )

    if (isRebaseConflictState(conflictState)) {
      const { currentTip } = conflictState
      this.repositoryStateCache.updateMultiCommitOperationState(
        repository,
        () => ({ operationDetail: { ...operationDetail, currentTip } })
      )
    }
  }

  private async _triggerConflictsFlow(
    repository: Repository,
    status: IStatusResult
  ) {
    const state = this.repositoryStateCache.get(repository)
    const {
      changesState: { conflictState },
      multiCommitOperationState,
    } = state

    if (conflictState === null) {
      this.clearConflictsFlowVisuals(state)
      return
    }

    if (multiCommitOperationState === null) {
      return
    }

    const displayingBanner =
      this.currentBanner !== null &&
      this.currentBanner.type === BannerType.ConflictsFound

    if (
      displayingBanner ||
      isConflictsFlow(
        this.popupManager.areTherePopupsOfType(PopupType.MultiCommitOperation),
        multiCommitOperationState
      )
    ) {
      return
    }

    const { manualResolutions } = conflictState
    let ourBranch, theirBranch

    if (isMergeConflictState(conflictState)) {
      theirBranch = await this.getMergeConflictsTheirBranch(
        repository,
        status.squashMsgFound,
        multiCommitOperationState
      )
      ourBranch = conflictState.currentBranch
    } else if (isRebaseConflictState(conflictState)) {
      theirBranch = conflictState.targetBranch
      ourBranch = conflictState.baseBranch
    } else if (isCherryPickConflictState(conflictState)) {
      if (
        multiCommitOperationState !== null &&
        multiCommitOperationState.operationDetail.kind ===
          MultiCommitOperationKind.CherryPick &&
        multiCommitOperationState.operationDetail.sourceBranch !== null
      ) {
        theirBranch =
          multiCommitOperationState.operationDetail.sourceBranch.name
      }
      ourBranch = conflictState.targetBranchName
    } else {
      assertNever(conflictState, `Unsupported conflict kind`)
    }

    this.statsStore.increment('mergeConflictFromExplicitMergeCount')

    const mcoConflictState = {
      kind: 'multiCommitOperation' as const,
      manualResolutions,
      ourBranch,
      theirBranch,
    }

    const useCopilot = multiCommitOperationState.useCopilotConflictResolution
    const autoRoute =
      !useCopilot && this.shouldAutoRouteToCopilotConflictResolution(repository)

    if (autoRoute && this.isCopilotConflictDisclaimerFresh()) {
      // Global pref is on and disclaimer is fresh — go straight to Copilot.
      this._setMultiCommitOperationStepWithCopilotResolution(
        repository,
        {
          kind: MultiCommitOperationStepKind.ShowCopilotConflictsLoading,
          conflictState: mcoConflictState,
        },
        true
      )

      this._showPopup({
        type: PopupType.MultiCommitOperation,
        repository,
      })

      await this._startCopilotConflictResolution(repository)
    } else if (useCopilot) {
      this._setMultiCommitOperationStep(repository, {
        kind: MultiCommitOperationStepKind.ShowCopilotConflictsLoading,
        conflictState: mcoConflictState,
      })

      this._showPopup({
        type: PopupType.MultiCommitOperation,
        repository,
      })

      // Auto-route to Copilot: the user previously opted into Copilot
      // resolution during this operation, so skip the manual dialog.
      await this._startCopilotConflictResolution(repository)
    } else {
      this._setMultiCommitOperationStep(repository, {
        kind: MultiCommitOperationStepKind.ShowConflicts,
        conflictState: mcoConflictState,
      })

      this._showPopup({
        type: PopupType.MultiCommitOperation,
        repository,
      })

      if (autoRoute) {
        // Global pref is on but disclaimer is stale — show conflicts first
        // and then trigger the attempt which will show the disclaimer popup.
        await this._attemptCopilotConflictResolution(repository)
      }
    }
  }

  private async getMergeConflictsTheirBranch(
    repository: Repository,
    isSquash: boolean,
    multiCommitOperationState: IMultiCommitOperationState | null
  ): Promise<string | undefined> {
    let theirBranch: string | undefined
    if (
      multiCommitOperationState !== null &&
      multiCommitOperationState.operationDetail.kind ===
        MultiCommitOperationKind.Merge &&
      multiCommitOperationState.operationDetail.sourceBranch !== null
    ) {
      theirBranch = multiCommitOperationState.operationDetail.sourceBranch.name
    }

    if (theirBranch === undefined && !isSquash) {
      const possibleTheirsBranches = await getBranchesPointedAt(
        repository,
        'MERGE_HEAD'
      )

      // null means we encountered an error
      if (possibleTheirsBranches === null) {
        return
      }

      theirBranch =
        possibleTheirsBranches.length === 1
          ? possibleTheirsBranches[0]
          : undefined
    }
    return theirBranch
  }

  /**
   * Cleanup any related UI related to conflicts if still in use.
   */
  private clearConflictsFlowVisuals(state: IRepositoryState) {
    const { multiCommitOperationState } = state
    if (
      userIsStartingMultiCommitOperation(
        this.popupManager.currentPopup,
        multiCommitOperationState
      )
    ) {
      return
    }

    this._closePopup(PopupType.MultiCommitOperation)
    this._clearBanner(BannerType.ConflictsFound)
    this._clearBanner(BannerType.MergeConflictsFound)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _changeRepositorySection(
    repository: Repository,
    selectedSection: RepositorySectionTab,
    forceButtonFocus: boolean = false
  ): Promise<void> {
    switch (selectedSection) {
      case RepositorySectionTab.Changes:
      case RepositorySectionTab.History:
      case RepositorySectionTab.HistoryGraph:
      case RepositorySectionTab.Actions:
      case RepositorySectionTab.Releases:
      case RepositorySectionTab.CheapLfs:
      case RepositorySectionTab.Issues:
      case RepositorySectionTab.GitHubAPI:
      case RepositorySectionTab.Triage:
      case RepositorySectionTab.RepositoryTools:
      case RepositorySectionTab.Launchpad:
        break
      default:
        return assertNever(
          selectedSection,
          `Unknown section: ${selectedSection}`
        )
    }

    const changeSequence = ++this.repositorySectionChangeSequence
    this.repositoryStateCache.update(repository, state => {
      if (state.selectedSection !== selectedSection) {
        this.statsStore.increment('repositoryViewChangeCount')
      }
      return { selectedSection }
    })
    this.emitUpdate()

    const targetIsStillCurrent = () => {
      const selectedRepository = this.selectedRepository
      return (
        changeSequence === this.repositorySectionChangeSequence &&
        selectedRepository instanceof Repository &&
        selectedRepository.id === repository.id &&
        selectedRepository.path === repository.path &&
        this.repositoryStateCache.get(repository).selectedSection ===
          selectedSection
      )
    }

    // Git refreshes synchronously create child processes before their first
    // await. Starting that work in the click task delays presentation of the
    // newly selected section. Let the queued store update render and receive a
    // paint opportunity first; hidden windows cannot produce animation frames,
    // so they retain the immediate path.
    if (this.windowState !== 'hidden') {
      await afterRendererPaint()
    }
    if (
      !this.isTemporaryRepositoryActive(repository) ||
      !targetIsStillCurrent()
    ) {
      return
    }

    if (
      selectedSection === RepositorySectionTab.History ||
      selectedSection === RepositorySectionTab.HistoryGraph
    ) {
      await this.refreshHistorySection(repository)
    } else if (selectedSection === RepositorySectionTab.Changes) {
      await this.refreshChangesSection(repository, {
        includingStatus: true,
        clearPartialState: false,
      })
    }

    if (forceButtonFocus && targetIsStillCurrent()) {
      const repoSideBar = document.getElementById('repository-sidebar')
      const button = repoSideBar?.querySelector(
        '.tab-bar-item.selected'
      ) as HTMLButtonElement
      button?.focus()
    }
  }

  /**
   * Changes the selection in the changes view to the working directory and
   * optionally selects one or more files from the working directory.
   *
   *  @param files An array of files to select when showing the working directory.
   *               If undefined this method will preserve the previously selected
   *               files or pick the first changed file if no selection exists.
   *
   * Note: This shouldn't be called directly. See `Dispatcher`.
   */
  public async _selectWorkingDirectoryFiles(
    repository: Repository,
    files?: ReadonlyArray<WorkingDirectoryFileChange>
  ): Promise<void> {
    this.repositoryStateCache.updateChangesState(repository, state =>
      selectWorkingDirectoryFiles(state, files)
    )

    this.updateMenuLabelsForSelectedRepository()
    this.emitUpdate()
    this.updateChangesWorkingDirectoryDiff(repository)
  }

  /**
   * Loads or re-loads (refreshes) the diff for the currently selected file
   * in the working directory. This operation is a noop if there's no currently
   * selected file.
   */
  private async updateChangesWorkingDirectoryDiff(
    repository: Repository
  ): Promise<void> {
    const stateBeforeLoad = this.repositoryStateCache.get(repository)
    const changesStateBeforeLoad = stateBeforeLoad.changesState

    if (
      changesStateBeforeLoad.selection.kind !==
      ChangesSelectionKind.WorkingDirectory
    ) {
      return
    }

    const selectionBeforeLoad = changesStateBeforeLoad.selection
    const selectedFileIDsBeforeLoad = selectionBeforeLoad.selectedFileIDs

    // We only render diffs when a single file is selected.
    if (selectedFileIDsBeforeLoad.length !== 1) {
      if (selectionBeforeLoad.diff !== null) {
        this.repositoryStateCache.updateChangesState(repository, () => ({
          selection: {
            ...selectionBeforeLoad,
            diff: null,
          },
        }))
        this.emitUpdate()
      }
      return
    }

    const selectedFileIdBeforeLoad = selectedFileIDsBeforeLoad[0]
    const selectedFileBeforeLoad =
      changesStateBeforeLoad.workingDirectory.findFileWithID(
        selectedFileIdBeforeLoad
      )

    if (selectedFileBeforeLoad === null) {
      return
    }

    const diff = await getWorkingDirectoryDiff(
      repository,
      selectedFileBeforeLoad,
      this.hideWhitespaceInChangesDiff
    )

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    const stateAfterLoad = this.repositoryStateCache.get(repository)
    const changesState = stateAfterLoad.changesState

    // A different file (or files) could have been selected while we were
    // loading the diff in which case we no longer care about the diff we
    // just loaded.
    if (
      changesState.selection.kind !== ChangesSelectionKind.WorkingDirectory ||
      !arrayEquals(
        changesState.selection.selectedFileIDs,
        selectedFileIDsBeforeLoad
      )
    ) {
      return
    }

    const selectedFileID = changesState.selection.selectedFileIDs[0]

    if (selectedFileID !== selectedFileIdBeforeLoad) {
      return
    }

    const currentlySelectedFile =
      changesState.workingDirectory.findFileWithID(selectedFileID)
    if (currentlySelectedFile === null) {
      return
    }

    const selectableLines = new Set<number>()
    if (diff.kind === DiffType.Text || diff.kind === DiffType.LargeText) {
      // The diff might have changed dramatically since last we loaded it.
      // Ideally we would be more clever about validating that any partial
      // selection state is still valid by ensuring that selected lines still
      // exist but for now we'll settle on just updating the selectable lines
      // such that any previously selected line which now no longer exists or
      // has been turned into a context line isn't still selected.
      diff.hunks.forEach(h => {
        h.lines.forEach((line, index) => {
          if (line.isIncludeableLine()) {
            selectableLines.add(h.unifiedDiffStart + index)
          }
        })
      })
    }

    const newSelection =
      currentlySelectedFile.selection.withSelectableLines(selectableLines)
    const selectedFile = currentlySelectedFile.withSelection(newSelection)
    const updatedFiles = changesState.workingDirectory.files.map(f =>
      f.id === selectedFile.id ? selectedFile : f
    )
    const workingDirectory = WorkingDirectoryStatus.fromFiles(updatedFiles)

    const selection: ChangesWorkingDirectorySelection = {
      ...changesState.selection,
      diff,
    }

    this.repositoryStateCache.updateChangesState(repository, () => ({
      selection,
      workingDirectory,
    }))
    this.emitUpdate()
  }

  public _hideStashedChanges(repository: Repository) {
    const { changesState } = this.repositoryStateCache.get(repository)

    // makes this safe to call even when the stash ui is not visible
    if (changesState.selection.kind !== ChangesSelectionKind.Stash) {
      return
    }

    this.repositoryStateCache.updateChangesState(repository, state => {
      const files = state.workingDirectory.files
      const selectedFileIds = files
        .filter(f => f.selection.getSelectionType() !== DiffSelectionType.None)
        .map(f => f.id)

      return {
        selection: {
          kind: ChangesSelectionKind.WorkingDirectory,
          diff: null,
          selectedFileIDs: selectedFileIds,
        },
      }
    })
    this.emitUpdate()

    this.updateMenuLabelsForSelectedRepository()
  }

  /**
   * Changes the selection in the changes view to the stash entry view and
   * optionally selects a particular file from the current stash entry.
   *
   *  @param file  A file to select when showing the stash entry.
   *               If undefined this method will preserve the previously selected
   *               file or pick the first changed file if no selection exists.
   *  @param preserveSelectedSection Keep a non-Changes section active when an
   *                                 internal Git-store refresh replaces stash
   *                                 metadata for the existing selection.
   *
   * Note: This shouldn't be called directly. See `Dispatcher`.
   */
  public async _selectStashedFile(
    repository: Repository,
    stashEntry?: IStashEntry,
    file?: CommittedFileChange | null,
    preserveSelectedSection: boolean = false
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    let reviewedStashEntry = stashEntry
    if (
      reviewedStashEntry !== undefined &&
      reviewedStashEntry.files.kind === StashedChangesLoadStates.NotLoaded
    ) {
      reviewedStashEntry =
        (await this.gitStoreCache
          .get(repository)
          .loadFilesForStashEntry(reviewedStashEntry)) ?? reviewedStashEntry
    }

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    if (!preserveSelectedSection) {
      this.repositoryStateCache.update(repository, () => ({
        selectedSection: RepositorySectionTab.Changes,
      }))
    }
    this.repositoryStateCache.updateChangesState(repository, state => {
      let selectedStashedFile: CommittedFileChange | null = null
      const { selection } = state
      const targetStashEntry =
        reviewedStashEntry ?? this.getSelectedStashEntry(state)

      const currentlySelectedFile =
        selection.kind === ChangesSelectionKind.Stash
          ? selection.selectedStashedFile
          : null

      const currentFiles =
        targetStashEntry !== null &&
        targetStashEntry.files.kind === StashedChangesLoadStates.Loaded
          ? targetStashEntry.files.files
          : []

      if (file === undefined) {
        if (currentlySelectedFile !== null) {
          // Ensure the requested file exists in the stash entry and
          // that we can use reference equality to figure out which file
          // is selected in the list. If we can't find it we'll pick the
          // first file available or null if no files have been loaded.
          selectedStashedFile =
            currentFiles.find(x => x.id === currentlySelectedFile.id) ||
            currentFiles[0] ||
            null
        } else {
          // No current selection, let's just pick the first file available
          // or null if no files have been loaded.
          selectedStashedFile = currentFiles[0] || null
        }
      } else if (file !== null) {
        // Look up the selected file in the stash entry, it's possible that
        // the stash entry or file list has changed since the consumer called
        // us. The working directory selection handles this by using IDs rather
        // than references.
        selectedStashedFile = currentFiles.find(x => x.id === file.id) || null
      }

      return {
        selection: {
          kind: ChangesSelectionKind.Stash,
          selectedStashEntry: targetStashEntry,
          selectedStashedFile,
          selectedStashedFileDiff: null,
        },
      }
    })

    this.updateMenuLabelsForSelectedRepository()
    this.emitUpdate()
    this.updateChangesStashDiff(repository)

    if (!this.hasUserViewedStash) {
      // `hasUserViewedStash` is reset to false on every branch checkout
      // so we increment the metric before setting `hasUserViewedStash` to true
      // to make sure we only increment on the first view after checkout
      this.statsStore.increment('stashViewedAfterCheckoutCount')
      this.hasUserViewedStash = true
    }
  }

  private getSelectedStashEntry(state: IChangesState): IStashEntry | null {
    const selectedSha =
      state.selection.kind === ChangesSelectionKind.Stash
        ? state.selection.selectedStashEntry?.stashSha
        : undefined
    return (
      state.allStashEntries.find(entry => entry.stashSha === selectedSha) ??
      state.stashEntries[0] ??
      state.allStashEntries[0] ??
      null
    )
  }

  private async updateChangesStashDiff(repository: Repository) {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const stateBeforeLoad = this.repositoryStateCache.get(repository)
    const changesStateBeforeLoad = stateBeforeLoad.changesState
    const selectionBeforeLoad = changesStateBeforeLoad.selection

    if (selectionBeforeLoad.kind !== ChangesSelectionKind.Stash) {
      return
    }

    const stashEntry = selectionBeforeLoad.selectedStashEntry

    if (stashEntry === null) {
      return
    }

    let file = selectionBeforeLoad.selectedStashedFile

    if (file === null) {
      if (stashEntry.files.kind === StashedChangesLoadStates.Loaded) {
        if (stashEntry.files.files.length > 0) {
          file = stashEntry.files.files[0]
        }
      }
    }

    if (file === null) {
      this.repositoryStateCache.updateChangesState(repository, () => ({
        selection: {
          kind: ChangesSelectionKind.Stash,
          selectedStashEntry: stashEntry,
          selectedStashedFile: null,
          selectedStashedFileDiff: null,
        },
      }))
      this.emitUpdate()
      return
    }

    const diff = await getCommitDiff(repository, file, file.commitish)

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const stateAfterLoad = this.repositoryStateCache.get(repository)
    const changesStateAfterLoad = stateAfterLoad.changesState

    // Something has changed during our async getCommitDiff, bail
    if (
      changesStateAfterLoad.selection.kind !== ChangesSelectionKind.Stash ||
      changesStateAfterLoad.selection.selectedStashEntry?.stashSha !==
        stashEntry.stashSha ||
      changesStateAfterLoad.selection.selectedStashedFile?.id !==
        selectionBeforeLoad.selectedStashedFile?.id
    ) {
      return
    }

    this.repositoryStateCache.updateChangesState(repository, () => ({
      selection: {
        kind: ChangesSelectionKind.Stash,
        selectedStashEntry: stashEntry,
        selectedStashedFile: file,
        selectedStashedFileDiff: diff,
      },
    }))
    this.emitUpdate()
  }

  private resolveCommitPushBatchDestination(repository: Repository): {
    readonly localBranchRef: string
    readonly remote: IRemote
    readonly remoteBranchRef: string
  } {
    const state = this.repositoryStateCache.get(repository)
    const tip = state.branchesState.tip
    const defaultRemote = state.remote
    if (defaultRemote === null) {
      throw new CommitPushBatchError(
        'push-unavailable',
        'The automatic commit batch has no push remote.'
      )
    }

    const localBranchRef =
      tip.kind === TipState.Valid
        ? `refs/heads/${tip.branch.name}`
        : tip.kind === TipState.Unborn
        ? tip.ref
        : null
    if (localBranchRef === null) {
      throw new CommitPushBatchError(
        'push-unavailable',
        'The automatic commit batch is not on a local branch.'
      )
    }
    const remoteName =
      tip.kind === TipState.Valid
        ? tip.branch.upstreamRemoteName ?? defaultRemote.name
        : defaultRemote.name
    const remoteBranchName =
      tip.kind === TipState.Valid
        ? tip.branch.upstreamWithoutRemote ?? tip.branch.name
        : localBranchRef.slice('refs/heads/'.length)
    const remote =
      this.gitStoreCache
        .get(repository)
        .remotes.find(candidate => candidate.name === remoteName) ??
      (defaultRemote.name === remoteName ? defaultRemote : null)
    if (remote === null) {
      throw new CommitPushBatchError(
        'push-unavailable',
        'The automatic commit batch push remote changed.'
      )
    }
    return {
      localBranchRef,
      remote,
      remoteBranchRef: `refs/heads/${remoteBranchName}`,
    }
  }

  private async captureCommitPushBatchTarget(
    repository: Repository,
    isBackgroundTask: boolean
  ): Promise<ICommitPushBatchTarget> {
    const destination = this.resolveCommitPushBatchDestination(repository)
    const session = createLocalCommitBatchingGitSession(repository, {
      remote: destination.remote,
      remoteBranchRef: destination.remoteBranchRef,
      accountKey: getRepositoryCredentialAccountKey(this.accounts, repository),
      isBackgroundTask,
    })
    const expectedRemoteSha = await session.operations.readRemoteTip({
      remoteName: destination.remote.name,
      remoteBranchRef: destination.remoteBranchRef,
    })
    return {
      remoteName: destination.remote.name,
      remoteUrlSha256: hashCommitPushRemoteUrl(destination.remote.url),
      remoteBranchRef: destination.remoteBranchRef,
      expectedRemoteSha,
    }
  }

  private requireCommitPushBatchDestination(
    repository: Repository,
    intent: ICommitPushBatchIntent
  ): { readonly remote: IRemote; readonly remoteBranchRef: string } {
    const destination = this.resolveCommitPushBatchDestination(repository)
    if (
      destination.localBranchRef !== intent.branchRef ||
      destination.remote.name !== intent.target.remoteName ||
      destination.remoteBranchRef !== intent.target.remoteBranchRef ||
      hashCommitPushRemoteUrl(destination.remote.url) !==
        intent.target.remoteUrlSha256
    ) {
      throw new CommitPushBatchError(
        'stale-commit',
        'The branch or exact remote target changed while an automatic commit batch was pending.'
      )
    }
    return {
      remote: destination.remote,
      remoteBranchRef: destination.remoteBranchRef,
    }
  }

  /** Push only the immutable checkpoint protected by a durable batch intent. */
  private async pushExactPendingCommitPushBatch(
    repository: Repository,
    pending: IPendingCommitPushBatch,
    accountKey: string | undefined,
    hookOptions?: PushOptions
  ): Promise<{ readonly remote: IRemote; readonly remoteBranchRef: string }> {
    const destination = this.requireCommitPushBatchDestination(
      repository,
      pending.intent
    )
    const session = createLocalCommitBatchingGitSession(repository, {
      remote: destination.remote,
      remoteBranchRef: destination.remoteBranchRef,
      accountKey,
      isBackgroundTask: hookOptions?.isBackgroundTask,
      hookOptions,
      skipPushHooks: hookOptions?.isBackgroundTask === true,
    })
    const observedBefore = await session.operations.readRemoteTip({
      remoteName: destination.remote.name,
      remoteBranchRef: destination.remoteBranchRef,
    })
    if (observedBefore !== pending.commitSha) {
      const recordedExpectation = pending.intent.target.expectedRemoteSha
      const remoteMoved = observedBefore !== recordedExpectation
      if (remoteMoved && observedBefore === null) {
        // The remote branch disappeared while the checkpoint waited. Pushing
        // would silently recreate it, so this window stays fail-closed.
        throw new CommitPushBatchError(
          'stale-commit',
          'The exact remote branch changed before the pending automatic commit could be pushed.'
        )
      }
      // A CLI push may already have carried the checkpoint to the remote,
      // either alone or inside a newer commit. When the observed tip provably
      // contains the checkpoint there is nothing left to push, and the batch
      // simply proves and clears below.
      const alreadyPublished =
        remoteMoved &&
        (await session.operations.isCheckpointPublished({
          remoteName: destination.remote.name,
          remoteBranchRef: destination.remoteBranchRef,
          commitSha: pending.commitSha,
        }))
      if (!alreadyPublished) {
        // When the remote moved beneath the waiting checkpoint, push against
        // the tip observed just now instead of refusing outright. The push
        // operation re-verifies both the compare-and-swap expectation and
        // that the expectation is an ancestor of the checkpoint, so a pure
        // fast-forward (the state a merge in the app routinely leaves behind)
        // pushes exactly like `git push` would, while a genuinely diverged
        // remote is still rejected without force.
        const result = await session.operations.push({
          remoteName: destination.remote.name,
          localBranchRef: pending.intent.branchRef,
          remoteBranchRef: destination.remoteBranchRef,
          expectedRemoteSha: remoteMoved ? observedBefore : recordedExpectation,
          headSha: pending.commitSha,
          force: false,
        })
        if (result !== 'pushed') {
          throw new CommitPushBatchError(
            remoteMoved ? 'stale-commit' : 'push-failed',
            remoteMoved
              ? 'The exact remote branch changed before the pending automatic commit could be pushed.'
              : 'The exact pending automatic commit could not be pushed.'
          )
        }
      }
    }
    const observedAfter = await session.operations.readRemoteTip({
      remoteName: destination.remote.name,
      remoteBranchRef: destination.remoteBranchRef,
    })
    if (
      observedAfter !== pending.commitSha &&
      !(await session.operations.isCheckpointPublished({
        remoteName: destination.remote.name,
        remoteBranchRef: destination.remoteBranchRef,
        commitSha: pending.commitSha,
      }))
    ) {
      throw new CommitPushBatchError(
        'push-failed',
        'The exact pending automatic commit was not proven at the remote tip.'
      )
    }
    return destination
  }

  /** Resolve the crash/pending window before a manual mutable-ref push. */
  private async resolvePendingCommitPushBeforeManualPush(
    repository: Repository,
    accountKey: string | undefined,
    operationOptions: PushOptions
  ): Promise<boolean> {
    let pending = await readPendingCommitPushBatchState(repository)
    if (pending === null) {
      await recoverCommitPushBatchIntent(repository)
      pending = await readPendingCommitPushBatchState(repository)
    }
    if (pending === null) {
      return false
    }
    if (
      operationOptions.branch !== undefined ||
      operationOptions.forceWithLease === true
    ) {
      throw new CommitPushBatchError(
        'push-unavailable',
        'Finish the exact pending automatic commit push before using a custom branch or force-with-lease push.'
      )
    }
    await this.pushExactPendingCommitPushBatch(
      repository,
      pending,
      accountKey,
      operationOptions
    )
    await this.proveAndClearPendingCommitPushBatch(repository, pending)
    return true
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  private async proveAndClearPendingCommitPushBatch(
    repository: Repository,
    pending: IPendingCommitPushBatch,
    isBackgroundTask: boolean = false
  ): Promise<void> {
    const destination = this.requireCommitPushBatchDestination(
      repository,
      pending.intent
    )
    const session = createLocalCommitBatchingGitSession(repository, {
      remote: destination.remote,
      remoteBranchRef: destination.remoteBranchRef,
      accountKey: getRepositoryCredentialAccountKey(this.accounts, repository),
      isBackgroundTask,
    })
    const observed = await session.operations.readRemoteTip({
      remoteName: destination.remote.name,
      remoteBranchRef: destination.remoteBranchRef,
    })
    if (
      observed !== pending.commitSha &&
      !(await session.operations.isCheckpointPublished({
        remoteName: destination.remote.name,
        remoteBranchRef: destination.remoteBranchRef,
        commitSha: pending.commitSha,
      }))
    ) {
      throw new CommitPushBatchError(
        'push-failed',
        'The exact automatic commit batch was not proven at the remote tip.'
      )
    }
    await clearPendingCommitPushBatch(
      repository,
      pending.commitSha,
      pending.intent.objectId
    )
  }

  /** Finish a previously committed batch before any later commit can start. */
  private async resumePendingCommitPushBatch(
    repository: Repository,
    isBackgroundTask: boolean = false
  ): Promise<void> {
    // Recover the earlier crash window first. This can only promote an exact,
    // stored one-commit transition to the pending-push checkpoint; stale or
    // unproven commits fail closed before any network operation.
    await recoverCommitPushBatchIntent(repository)
    const pending = await readPendingCommitPushBatchState(repository)
    if (pending === null) {
      return
    }
    const headSha = await captureCommitPushBatchBase(repository)
    if (headSha !== pending.commitSha) {
      // The local branch moved past the checkpoint — the state a CLI commit
      // or CLI push leaves behind. When the checkpoint provably reached the
      // destination branch anyway, the batch is satisfied and clears; only a
      // checkpoint that never landed anywhere keeps the fail-closed stop.
      const destination = this.requireCommitPushBatchDestination(
        repository,
        pending.intent
      )
      const session = createLocalCommitBatchingGitSession(repository, {
        remote: destination.remote,
        remoteBranchRef: destination.remoteBranchRef,
        accountKey: getRepositoryCredentialAccountKey(
          this.accounts,
          repository
        ),
        isBackgroundTask,
      })
      const published = await session.operations.isCheckpointPublished({
        remoteName: destination.remote.name,
        remoteBranchRef: destination.remoteBranchRef,
        commitSha: pending.commitSha,
      })
      if (!published) {
        throw new CommitPushBatchError(
          'stale-commit',
          'The branch changed while an automatic commit batch was waiting to be pushed.'
        )
      }
      await this.proveAndClearPendingCommitPushBatch(
        repository,
        pending,
        isBackgroundTask
      )
      await this._refreshRepository(repository)
      return
    }
    await this._refreshRepository(repository)
    const destination = this.requireCommitPushBatchDestination(
      repository,
      pending.intent
    )
    const session = createLocalCommitBatchingGitSession(repository, {
      remote: destination.remote,
      remoteBranchRef: destination.remoteBranchRef,
      accountKey: getRepositoryCredentialAccountKey(this.accounts, repository),
      isBackgroundTask,
    })
    const observed = await session.operations.readRemoteTip({
      remoteName: destination.remote.name,
      remoteBranchRef: destination.remoteBranchRef,
    })
    if (observed === pending.commitSha) {
      await this.proveAndClearPendingCommitPushBatch(
        repository,
        pending,
        isBackgroundTask
      )
      await this._refreshRepository(repository)
      return
    }
    if (observed !== pending.intent.target.expectedRemoteSha) {
      // The remote moved while the batch waited — the state a merge in the
      // app routinely leaves behind. The exact-push path re-reads the tip and
      // pushes when the checkpoint fast-forwards from it, and still fails
      // closed on a genuinely diverged or deleted remote branch.
      await this.pushExactPendingCommitPushBatch(
        repository,
        pending,
        getRepositoryCredentialAccountKey(this.accounts, repository)
      )
    } else if (
      !(await this.performScheduledPush(repository, null, isBackgroundTask))
    ) {
      throw new CommitPushBatchError(
        'push-failed',
        'The pending automatic commit batch could not be pushed.'
      )
    }
    await this.proveAndClearPendingCommitPushBatch(
      repository,
      pending,
      isBackgroundTask
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _commitIncludedChanges(
    repository: Repository,
    context: ICommitContext,
    // Forces the large-file auto-pin even when the per-repo preference is off,
    // used by the oversized-files warning's "Pin to release" action; the
    // Releases-availability gate still applies.
    forceAutoPinLargeFiles: boolean = false,
    // Commit-and-push callers keep the push inside the batch sequencer so a
    // later commit is impossible until the preceding push is proven.
    pushAfterCommit: boolean = false,
    // Scheduled automation remains fenced until each irreversible commit.
    canStartCommit: () => boolean = () => true,
    // Automated commit/push sequences must never summon credential UI.
    isBackgroundTask: boolean = false
  ): Promise<boolean> {
    await this.assertTemporaryRepositoryIsSafe(repository)
    if (!this.isTemporaryRepositoryActive(repository) || !canStartCommit()) {
      return false
    }
    if (this.blockCommitDuringCheapLfsMaterialize(repository)) {
      return false
    }
    if (pushAfterCommit) {
      repository = await this.repositoryWithCanonicalRemoteForNetwork(
        repository,
        isBackgroundTask
      )
    }
    await this.resumePendingCommitPushBatch(repository, isBackgroundTask)
    if (!this.isTemporaryRepositoryActive(repository) || !canStartCommit()) {
      return false
    }
    const state = this.repositoryStateCache.get(repository)
    const files = state.changesState.workingDirectory.files
    // A temporary submodule workspace is an independent Git repository, but it
    // deliberately inherits some display preferences from its parent model.
    // Those inherited defaults must never opt the child into parent-owned
    // Cheap LFS workflow, pointer-key, clone-helper, pin, or publish work.
    const canUseCheapLfs = !isSubmoduleRepository(repository)
    let selectedFiles = files.filter(file => {
      return file.selection.getSelectionType() !== DiffSelectionType.None
    })
    const originalSelectedFiles = selectedFiles

    const gitStore = this.gitStoreCache.get(repository)

    let refreshAfterAutoPinFailure = false
    const autoIncludedCheapLfsManagedPaths = new Set<string>()
    // Owned by this method from the moment the pin outcome arrives: every exit
    // path below runs through the `finally` that discards them.
    let retainedCheapLfsPins: ReadonlyArray<ICheapLfsRetainedPin> = []
    const commitPhase = async () => {
      // Auto-pin any selected file too large to push to a GitHub Release before
      // committing, so the tree holds a committable pointer instead of an
      // unpushable binary. Failed or partially selected large files stay out of
      // the commit while unrelated safe selections can continue.
      let pinned: ICheapLfsCommitPinOutcome['pinned']
      let pinFailures: ReadonlyArray<ICheapLfsAutoPinFailure>
      let cheapLfsCommitPaths: ReadonlyArray<string>
      let annotatablePins: ReadonlyArray<ICheapLfsAnnotatablePin> = []
      let alreadyStoredCheapLfsPaths: ReadonlyArray<string> = []
      const preferences =
        repository.buildRunPreferences ?? defaultBuildRunPreferences
      try {
        const pinResult = canUseCheapLfs
          ? await this.autoPinLargeFilesBeforeCommit(
              repository,
              selectedFiles,
              forceAutoPinLargeFiles,
              isBackgroundTask
            )
          : {
              pinned: [],
              failures: [],
              commitPaths: [],
              alreadyStoredPaths: [],
            }
        pinned = pinResult.pinned
        pinFailures = pinResult.failures
        cheapLfsCommitPaths = pinResult.commitPaths
        annotatablePins = pinResult.annotatablePins ?? []
        retainedCheapLfsPins = pinResult.retainedPins ?? []
        alreadyStoredCheapLfsPaths = pinResult.alreadyStoredPaths ?? []
        // The Release compressor is driven by a repository-owned workflow. An
        // automatic pin must install that caller before the status refresh and
        // include any uncommitted managed file in this same commit; otherwise a
        // caller generated earlier by Settings or clone repair can be omitted
        // even though cloud compression is enabled. GHCR uses registry layers
        // directly and has no Release caller.
        if (pinned.length > 0) {
          if (getCheapLfsStorageProvider(preferences) === 'release') {
            try {
              const workflow = await ensureCheapLfsCloudCompressionWorkflow(
                repository,
                preferences
              )
              if (cheapLfsCloudCompressionUsesInRepoWorkflow(workflow.policy)) {
                autoIncludedCheapLfsManagedPaths.add(
                  CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH
                )
              }
            } catch (workflowError) {
              // Raw published prerelease assets remain valid storage. Surface
              // the optional compression setup failure without discarding an
              // already verified pointer or blocking the safe subset commit.
              this.emitError(
                workflowError instanceof Error
                  ? workflowError
                  : new Error(String(workflowError))
              )
            }
          }
        }
      } catch (error) {
        const wasUserCanceled =
          error instanceof CheapLfsPasswordPromptCanceledError ||
          ((error as Error)?.name === 'AbortError' &&
            this.cheapLfsCommitCancelRequests.delete(repository.id))
        if (!this.isTemporaryRepositoryActive(repository)) {
          return false
        }
        if (!wasUserCanceled) {
          this.emitError(
            error instanceof Error ? error : new Error(String(error))
          )
        }
        // A prior file in this batch might already have been replaced by its
        // pointer. Defer the refresh until `withIsCommitting` clears the
        // cheap-LFS phase; refreshing here would intentionally suppress the
        // selected-file diff and leave the original large-file diff visible.
        refreshAfterAutoPinFailure = true
        return false
      }

      if (!canStartCommit()) {
        // Pointer replacement may already have changed the working tree. Wait
        // until the committing phase clears before rebuilding its visible diff.
        refreshAfterAutoPinFailure = true
        return false
      }

      if (
        pinned.length > 0 ||
        pinFailures.length > 0 ||
        alreadyStoredCheapLfsPaths.length > 0 ||
        autoIncludedCheapLfsManagedPaths.size > 0
      ) {
        // Re-read status so the just-written pointer content — not the original
        // binary — is staged for each success, and every failed raw file can be
        // removed from the explicit commit selection.
        await this._loadStatus(repository)
        if (!this.isTemporaryRepositoryActive(repository)) {
          return false
        }
        const requiredCheapLfsPaths = new Set(cheapLfsCommitPaths)
        const failedPaths = new Set(
          pinFailures.map(failure => failure.relativePath)
        )
        // A path proven to already hold exactly the pointer HEAD carries is
        // dropped from the selection outright: nothing about it changed, and
        // staging its raw bytes would overwrite that same commit's pointer.
        for (const path of alreadyStoredCheapLfsPaths) {
          failedPaths.add(path)
          requiredCheapLfsPaths.delete(path)
        }
        const originalSelectedPaths = new Set(selectedFiles.map(f => f.path))
        for (const managedPath of autoIncludedCheapLfsManagedPaths) {
          originalSelectedPaths.add(managedPath)
          requiredCheapLfsPaths.add(managedPath)
        }
        const refreshedFiles =
          this.repositoryStateCache.get(repository).changesState
            .workingDirectory.files
        selectedFiles = selectCheapLfsCommitFilesAfterPin(
          refreshedFiles,
          originalSelectedPaths,
          requiredCheapLfsPaths,
          failedPaths
        )
        this.postCheapLfsPinNotification(repository, pinned)
        this.postCheapLfsAlreadyStoredNotification(
          repository,
          alreadyStoredCheapLfsPaths
        )
        const ordinaryPinFailures = pinFailures.filter(
          failure =>
            failure.reasonKey !== 'cheapLfs.unattendedEncryption.reason'
        )
        this.postCheapLfsPinFailureNotification(repository, ordinaryPinFailures)

        // A failed large-file pin must never be converted into an allow-empty
        // commit. Leave it selected in Changes for a later retry instead.
        if (pinFailures.length > 0 && selectedFiles.length === 0) {
          if (
            isBackgroundTask &&
            pinFailures.some(
              failure =>
                failure.reasonKey === 'cheapLfs.unattendedEncryption.reason'
            )
          ) {
            // The file-aware notice was already posted before any provider or
            // Git mutation. Mark the no-safe-file outcome as handled so the
            // scheduler cannot add a second generic failure notification.
            throw new CheapLfsUnattendedPinSkippedAllError()
          }
          return false
        }
      }

      if (selectedFiles.some(file => file.isDeleted())) {
        // A clone from another platform may expose a selected deletion whose
        // path Windows cannot safely materialize. Refresh immediately before
        // key proof so only a current deletion may bypass pointer-byte
        // classification; a recreated or otherwise stale path is reclassified
        // fail-closed below.
        const selectedPaths = new Set(selectedFiles.map(file => file.path))
        const refreshedStatus = await this._loadStatus(repository)
        if (
          refreshedStatus === null ||
          !this.isTemporaryRepositoryActive(repository)
        ) {
          return false
        }
        selectedFiles = this.repositoryStateCache
          .get(repository)
          .changesState.workingDirectory.files.filter(
            file =>
              selectedPaths.has(file.path) &&
              file.selection.getSelectionType() !== DiffSelectionType.None
          )
        if (selectedFiles.length === 0) {
          return false
        }
      }

      let cheapLfsCommitKeyRequirement: ICheapLfsRequiredCommitFile | null
      try {
        const isPrivate = repository.gitHubRepository?.isPrivate
        cheapLfsCommitKeyRequirement = canUseCheapLfs
          ? await resolveCheapLfsCommitKeyRequirement(
              repository.path,
              selectedFiles.map(file => ({
                relativePath: file.path,
                deleted: file.isDeleted(),
              })),
              isPrivate === true
                ? 'verified-private'
                : isPrivate === false
                ? 'verified-public'
                : 'unknown'
            )
          : null
      } catch (error) {
        if (!(error instanceof CheapLfsCommitKeyError)) {
          throw error
        }
        this.emitError(error)
        const unsafePointerPaths = new Set(error.pointerPaths)
        const keyFailures = selectedFiles
          .filter(file => unsafePointerPaths.has(file.path))
          .map(
            (file): ICheapLfsAutoPinFailure => ({
              relativePath: file.path,
              sizeInBytes:
                pinned.find(candidate => candidate.relativePath === file.path)
                  ?.sizeInBytes ?? 0,
              message: error.message,
            })
          )
        selectedFiles = selectedFiles.filter(
          file => !unsafePointerPaths.has(file.path)
        )
        this.postCheapLfsPinFailureNotification(repository, keyFailures)
        if (selectedFiles.length === 0) {
          return false
        }
        cheapLfsCommitKeyRequirement = null
      }

      // Keep the default-on, repository-owned clone helper synchronized with
      // the exact pointer set this commit will expose. HEAD is authoritative
      // for every unselected path: hydrated or locally deleted payloads must
      // not silently disappear from a later helper inventory.
      if (canUseCheapLfs && preferences.cheapLfsCloneHelperEnabled !== false) {
        try {
          const committedPointerPaths = new Set<string>()
          for (const file of selectedFiles) {
            for (const path of cheapLfsTrackedPathsForCommit([file.path])) {
              committedPointerPaths.add(path)
            }
            if (file.status.kind === AppFileStatusKind.Renamed) {
              for (const path of cheapLfsTrackedPathsForCommit([
                file.status.oldPath,
              ])) {
                committedPointerPaths.add(path)
              }
            }
          }
          const selectedWorktreePointers = await listAllCheapLfsPointers(
            repository,
            undefined,
            [...committedPointerPaths]
          )
          const selectedPointerPaths = new Set(
            selectedWorktreePointers
              .filter(entry => entry.workingTreeState === 'pointer')
              .map(entry => entry.relativePath)
          )
          // Pointer text is one atomic record. A line-level selection could
          // otherwise commit a blob different from both the old and new
          // pointer while the generated inventory described the whole file.
          selectedFiles = selectedFiles.map(file =>
            selectedPointerPaths.has(file.path)
              ? file.withIncludeAll(true)
              : file
          )
          const helperPointers = mergeCheapLfsPointersForProspectiveCommit(
            await listAllCheapLfsPointersAtHead(repository),
            selectedWorktreePointers,
            committedPointerPaths
          )
          const helper = await ensureCheapLfsCloneHelperBundle({
            repositoryPath: repository.path,
            enabled: true,
            entries: helperPointers,
          })
          if (helper.status === 'conflict') {
            this.postPersistentErrorNotice(
              t('cheapLfs.cloneHelper.conflictTitle'),
              t('cheapLfs.cloneHelper.conflictBody', {
                paths: helper.conflicts.join(', '),
              }),
              `cheap-lfs-clone-helper-conflict:${repository.id}`,
              repository.id
            )
          } else if (
            helper.status === 'created' ||
            helper.status === 'updated'
          ) {
            const helperPaths = new Set([...helper.created, ...helper.updated])
            const refreshedStatus = await this._loadStatus(repository)
            if (
              refreshedStatus === null ||
              !this.isTemporaryRepositoryActive(repository)
            ) {
              return false
            }
            const selectedByPath = new Map(
              selectedFiles.map(file => [file.path, file] as const)
            )
            for (const file of this.repositoryStateCache.get(repository)
              .changesState.workingDirectory.files) {
              if (helperPaths.has(file.path)) {
                selectedByPath.set(file.path, file.withIncludeAll(true))
                helperPaths.delete(file.path)
              }
            }
            if (helperPaths.size > 0) {
              throw new Error(
                `Cheap LFS clone helper files were not available to commit: ${[
                  ...helperPaths,
                ].join(', ')}`
              )
            }
            selectedFiles = [...selectedByPath.values()]
          }
        } catch (helperError) {
          log.error(
            'Automatic Cheap LFS clone-helper setup failed',
            helperError
          )
          this.postPersistentErrorNotice(
            t('cheapLfs.cloneHelper.failureTitle'),
            t('cheapLfs.cloneHelper.failureBody'),
            `cheap-lfs-clone-helper-failure:${repository.id}`,
            repository.id
          )
        }
      }

      this.repositoryStateCache.update(repository, () => ({
        commitOperationPhase: {
          kind: 'git-commit',
          cheapLfsPointerCount: pinned.length,
        },
      }))
      this.emitUpdate()

      const measuredFiles = await measureWorkingTreeBatchFiles(
        repository.path,
        selectedFiles.map(file => ({
          item: file,
          path: file.path,
          deleted: file.isDeleted(),
          ...(file.status.kind === AppFileStatusKind.Renamed
            ? { proofPaths: [file.path, file.status.oldPath] }
            : {}),
        }))
      )
      const firstBatchFiles =
        cheapLfsCommitKeyRequirement?.changesTree === true
          ? await measureWorkingTreeBatchFiles(repository.path, [
              {
                item: cheapLfsCommitKeyRequirement,
                path: cheapLfsCommitKeyRequirement.relativePath,
                deleted: false,
              },
            ])
          : []
      let batches = splitCommitPushBatchesWithFirstBatchFiles(
        measuredFiles,
        firstBatchFiles.map(file => ({
          path: file.path,
          sizeInBytes: file.sizeInBytes,
        }))
      )
      if (batches.length === 0 && state.allowEmptyCommit) {
        batches = [
          {
            items: [],
            paths: [],
            sizeInBytes: 0,
          },
        ]
      }
      if (batches.length === 0) {
        return false
      }

      const currentState = this.repositoryStateCache.get(repository)
      assertAutomaticCommitPushBatchSafety(batches.length, {
        amend: context.amend === true,
        hasConflict: currentState.changesState.conflictState !== null,
        hasMultiCommitOperation:
          currentState.multiCommitOperationState !== null,
        canPush:
          currentState.remote !== null &&
          (currentState.branchesState.tip.kind === TipState.Valid ||
            currentState.branchesState.tip.kind === TipState.Unborn),
      })

      const message = await formatCommitMessage(repository, context)
      const requiresPush = pushAfterCommit || batches.length > 1
      let lastCommitSha: string | undefined

      // Flush every older local-only tip before creating a durable pending
      // batch. Otherwise a partial legacy push could advance the remote away
      // from the pending intent's exact expected tip and make retry ambiguous.
      // Individually oversized legacy commits are still rewritten only from a
      // state the legacy safety layer accepts; a rejection happens before HEAD
      // is advanced by this new commit flow.
      if (
        requiresPush &&
        currentState.branchesState.tip.kind === TipState.Valid
      ) {
        if (currentState.isPushPullFetchInProgress) {
          throw new CommitPushBatchError(
            'push-unavailable',
            'Another network operation is already in progress.'
          )
        }
        const destination = this.resolveCommitPushBatchDestination(repository)
        const accountKey = getRepositoryCredentialAccountKey(
          this.accounts,
          repository
        )
        let legacyFlushStarted = false
        await this.withPushPullFetch(repository, async () => {
          legacyFlushStarted = true
          await this.handleLegacyLocalCommitPushBatching(
            repository,
            destination.remote,
            accountKey,
            { onHookFailure: async () => 'abort', isBackgroundTask },
            true,
            true
          )
        })
        if (!legacyFlushStarted) {
          throw new CommitPushBatchError(
            'push-unavailable',
            'Another network operation started before older local commits could be flushed.'
          )
        }
        await this._refreshRepository(repository)
      }

      const commitBatch = async (
        batch: ICommitPushBatch<WorkingDirectoryFileChange>
      ): Promise<boolean> => {
        if (!canStartCommit()) {
          await this._refreshRepository(repository)
          return false
        }
        const batchPaths = new Set(batch.paths)
        const requiredCommitFiles =
          cheapLfsCommitKeyRequirement === null
            ? []
            : [
                cheapLfsCommitKeyRequirement,
                ...cheapLfsCommitKeyRequirement.boundPointerFiles.filter(file =>
                  batchPaths.has(file.relativePath)
                ),
              ]
        const performCommitOperation = async () => {
          let aborted = false
          return this.withTemporaryRepositoryMutationGuard(
            repository,
            async () => {
              const expectedParentSha: string | null | undefined = requiresPush
                ? await captureCommitPushBatchBase(repository)
                : undefined
              const pushTarget =
                expectedParentSha === undefined
                  ? undefined
                  : await this.captureCommitPushBatchTarget(
                      repository,
                      isBackgroundTask
                    )
              let intent: ICommitPushBatchIntent | null = null
              let result: string | undefined
              try {
                result = await createCommit(repository, message, batch.items, {
                  amend: context.amend,
                  onHookProgress: this.onHookProgress(repository),
                  onHookFailure: isBackgroundTask
                    ? async () => {
                        aborted = true
                        return 'abort'
                      }
                    : this.onHookFailure(() => (aborted = true)),
                  onTerminalOutputAvailable: subscribeToCommitOutput => {
                    if (!this.isTemporaryRepositoryActive(repository)) {
                      return
                    }
                    this.repositoryStateCache.update(repository, state => ({
                      ...state,
                      subscribeToCommitOutput,
                    }))
                  },
                  noVerify: isBackgroundTask || state.skipCommitHooks,
                  signOff: state.signOffCommits,
                  allowEmpty: state.allowEmptyCommit,
                  isBackgroundTask,
                  onCommitIndexPrepared:
                    expectedParentSha === undefined || pushTarget === undefined
                      ? undefined
                      : async () => {
                          intent = await beginCommitPushBatchIntent(
                            repository,
                            expectedParentSha,
                            batch.paths,
                            pushTarget,
                            requiredCommitFiles
                          )
                        },
                  onRecoveredPostCommitFailure: () =>
                    this.postCommitMaintenanceWarning(repository),
                  requiredFiles:
                    requiredCommitFiles.length === 0
                      ? undefined
                      : requiredCommitFiles,
                  // A multi-batch commit suppresses background auto-gc /
                  // auto-maintenance so a long repack cannot fire between
                  // batches; a single repack runs once after the sequence.
                  disableAutoMaintenance: batches.length > 1,
                })
              } catch (error) {
                if (intent !== null) {
                  // This succeeds only when both the branch and HEAD still
                  // equal the stored pre-commit identities. A transition is
                  // retained for recovery instead of being misclassified.
                  await clearCommitPushBatchIntentAfterNoCommit(
                    repository,
                    intent
                  )
                }
                if (aborted) {
                  return undefined
                }
                throw error
              }
              if (result === undefined) {
                if (intent !== null) {
                  await clearCommitPushBatchIntentAfterNoCommit(
                    repository,
                    intent
                  )
                }
                return undefined
              }

              if (intent !== null) {
                const recovery = await recoverCommitPushBatchIntent(repository)
                if (recovery.kind !== 'recovered-commit') {
                  throw new CommitPushBatchError(
                    'stale-commit',
                    'The created automatic commit did not match its durable pre-commit intent.'
                  )
                }
              }
              return result
            }
          )
        }
        const commitResult = isBackgroundTask
          ? await performCommitOperation().catch(error => {
              const detail =
                error instanceof Error
                  ? error.message
                  : 'The unattended commit failed.'
              log.error(
                'An unattended commit failed without opening UI.',
                error
              )
              this.postNotification({
                kind: 'app-error',
                title: 'Scheduled commit failed',
                body: detail.slice(0, 600),
                repositoryId: repository.id,
                action: {
                  kind: 'open-repository',
                  repositoryId: repository.id,
                },
              })
              return undefined
            })
          : await gitStore.performFailableOperation(performCommitOperation, {
              gitContext: { kind: 'commit' },
              repository,
            })

        if (commitResult === undefined) {
          // Hooks or a rejected post-commit proof may have changed the index or
          // even advanced HEAD. Always refresh before returning a failure.
          await this._refreshRepository(repository)
          return false
        }
        lastCommitSha = commitResult
        await this._recordCommitStats(
          gitStore,
          repository,
          state,
          context,
          batch.items,
          context.amend === true
        )

        // Push resolution reads the cached current branch tip. Refresh after
        // every successful commit that belongs to a commit-and-push sequence.
        if (requiresPush) {
          await this._refreshRepository(repository)
        }
        return true
      }

      if (requiresPush) {
        await executeCommitPushBatches(batches, {
          commit: commitBatch,
          push: async () => {
            const pending = await readPendingCommitPushBatchState(repository)
            if (pending === null) {
              throw new CommitPushBatchError(
                'stale-commit',
                'The automatic commit batch lost its pending push checkpoint.'
              )
            }
            const pushed = await this.performScheduledPush(
              repository,
              null,
              isBackgroundTask,
              true
            )
            if (!pushed) {
              return false
            }
            await this.proveAndClearPendingCommitPushBatch(
              repository,
              pending,
              isBackgroundTask
            )
            return true
          },
          onProgress: (phase, _batch, index) => {
            if (pushAfterCommit) {
              this.setOneClickCommitPushPhase(
                repository,
                phase === 'committing' ? 'committing' : 'pushing'
              )
            }
            // Surface detailed per-batch progress (which batch, files/bytes
            // already committed) so a large change set shows real motion
            // instead of a generic, seemingly stuck "committing files" state.
            if (!this.isTemporaryRepositoryActive(repository)) {
              return
            }
            this.repositoryStateCache.update(repository, () => ({
              commitOperationPhase: {
                kind: 'git-commit',
                cheapLfsPointerCount: pinned.length,
                batchProgress: computeCommitBatchProgress(
                  batches,
                  phase,
                  index
                ),
              },
            }))
            this.emitUpdate()
          },
        })
        // Every batch was committed and pushed with auto-gc/auto-maintenance
        // suppressed. Run a SINGLE controlled repack now, once, to reclaim the
        // loose objects those batches created — instead of the many mid-batch
        // auto-repacks that would otherwise stall a large change set.
        if (batches.length > 1) {
          this.repositoryStateCache.update(repository, () => ({
            commitOperationPhase: {
              kind: 'maintenance' as const,
              operation: 'repacking' as const,
            },
          }))
          this.emitUpdate()
          try {
            await this.repackAfterBatchedCommit(repository)
          } finally {
            this.repositoryStateCache.update(repository, () => ({
              commitOperationPhase: null,
            }))
            this.emitUpdate()
          }
        }
      } else if (!(await commitBatch(batches[0]))) {
        return false
      }

      if (!this.isTemporaryRepositoryActive(repository)) {
        return false
      }
      if (lastCommitSha !== undefined) {
        // The pins ran before this commit existed, so their release assets were
        // uploaded with a pending commit id. Fill it in now that the commit is
        // real. This is metadata only: it never throws, never blocks the commit
        // flow, and the committed pointer remains the authoritative record of
        // which asset each revision of the file resolves to.
        if (annotatablePins.length > 0) {
          const annotatedCommitSha = lastCommitSha
          const annotatedPins = annotatablePins
          this.annotateCheapLfsPinsInBackground(
            repository,
            annotatedPins,
            annotatedCommitSha
          )
        }
        if (!this.isTemporaryRepositoryActive(repository)) {
          return false
        }
        this.repositoryStateCache.update(repository, () => {
          return {
            commitToAmend: null,
            allowEmptyCommit: false,
          }
        })

        // Clear the commit message in the git store so that if the user
        // switched away from the Changes tab while the commit was in progress,
        // the persisted message (saved on unmount) doesn't reappear when they
        // return to the Changes tab.
        await gitStore.setCommitMessage(DefaultCommitMessage)
        if (!this.isTemporaryRepositoryActive(repository)) {
          return false
        }

        // The pointers are committed, so the payloads this commit uploaded can
        // go straight back on disk. Must precede the refresh below: it is what
        // turns these paths from 'pointer' into 'materialized' and therefore
        // what keeps the next detect point from downloading them again (#55).
        await this.restorePinnedCheapLfsPayloads(
          repository,
          retainedCheapLfsPins
        )
        if (!this.isTemporaryRepositoryActive(repository)) {
          return false
        }

        await this.refreshChangesSection(repository, {
          includingStatus: true,
          clearPartialState: true,
        })
        if (!this.isTemporaryRepositoryActive(repository)) {
          return false
        }

        if (pinFailures.length > 0) {
          const failedSelections = new Map(
            originalSelectedFiles
              .filter(file =>
                pinFailures.some(failure => failure.relativePath === file.path)
              )
              .map(file => [file.path, file.selection] as const)
          )
          this.repositoryStateCache.updateChangesState(repository, state => ({
            workingDirectory: WorkingDirectoryStatus.fromFiles(
              state.workingDirectory.files.map(file => {
                const selection = failedSelections.get(file.path)
                return selection === undefined
                  ? file
                  : file.withSelection(selection)
              })
            ),
          }))
          this.emitUpdate()
        }

        // Do not await for refreshing the repository, otherwise this will block
        // the commit button unnecessarily for a long time in big repos.
        this._refreshRepositoryAfterCommit(
          repository,
          lastCommitSha,
          state.commitToAmend
        )
      } else {
        // The commit failed, but we should still refresh to ensure we
        // accurately reflect the repository state post failure. See
        // https://github.com/desktop/desktop/issues/21229
        this._refreshRepository(repository)
      }

      return lastCommitSha !== undefined
    }

    let result: boolean
    try {
      result = await this.withIsCommitting(repository, commitPhase)
    } finally {
      // Restored or not, the retained copies are this commit's to dispose of.
      // A restore consumed the payload and leaves only its temp directory, so
      // this call is exactly the right cleanup in both cases.
      await this.discardRetainedCheapLfsPins(retainedCheapLfsPins)
    }

    if (
      refreshAfterAutoPinFailure &&
      this.isTemporaryRepositoryActive(repository)
    ) {
      await this._refreshRepository(repository)
    }

    return result
  }

  /**
   * Fill in the introducing commit on one commit's pinned release assets,
   * without blocking the commit flow and without ever overlapping the previous
   * pass on the same repository.
   *
   * Annotation is metadata: it must not delay the UI, so it is not awaited. But
   * an un-awaited pass can still be running when the next commit's pins start,
   * and both passes relabel assets in the same release buckets — each one
   * invalidating the reviews the other took. Passes therefore queue behind one
   * another per repository, so a slow one only ever delays the next one (#56).
   */
  private annotateCheapLfsPinsInBackground(
    repository: Repository,
    pins: ReadonlyArray<ICheapLfsAnnotatablePin>,
    commitSha: string
  ): void {
    const target = String(repository.id)
    const claim = claimInFlight(this.cheapLfsAnnotations, target)
    this.cheapLfsAnnotations = claim.state
    const previous = claim.accepted
      ? Promise.resolve()
      : this.cheapLfsAnnotationChain.get(target) ?? Promise.resolve()
    const pass = previous
      .then(async () => {
        await annotateCheapLfsPinnedAssets(
          this.githubReleasesStore,
          repository,
          pins,
          commitSha
        )
      })
      .catch(() => undefined)
      .finally(() => {
        if (this.cheapLfsAnnotationChain.get(target) === pass) {
          this.cheapLfsAnnotationChain.delete(target)
          this.cheapLfsAnnotations = releaseInFlight(
            this.cheapLfsAnnotations,
            target
          )
        }
      })
    this.cheapLfsAnnotationChain.set(target, pass)
  }

  private async _refreshRepositoryAfterCommit(
    repository: Repository,
    newCommitSha: string,
    amendedCommit: Commit | null
  ) {
    await this._refreshRepository(repository)
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    const amendedCommitSha = amendedCommit?.sha

    if (amendedCommitSha !== undefined && newCommitSha !== amendedCommitSha) {
      const newState = this.repositoryStateCache.get(repository)
      const newTip = newState.branchesState.tip
      if (newTip.kind === TipState.Valid) {
        this._addBranchToForcePushList(repository, newTip, amendedCommitSha)
      }
    }
  }

  private async _recordCommitStats(
    gitStore: GitStore,
    repository: Repository,
    repositoryState: IRepositoryState,
    context: ICommitContext,
    selectedFiles: readonly WorkingDirectoryFileChange[],
    isAmend: boolean
  ) {
    this.statsStore.recordCommit()

    const includedPartialSelections = selectedFiles.some(
      file => file.selection.getSelectionType() === DiffSelectionType.Partial
    )
    if (includedPartialSelections) {
      this.statsStore.increment('partialCommits')
    }

    if (context.messageGeneratedByCopilot === true) {
      this.statsStore.increment('generateCommitMessageUsedVerbatimCount')
    }

    if (isAmend) {
      this.statsStore.recordAmendCommitSuccessful(selectedFiles.length > 0)
    }

    const { trailers } = context
    if (trailers !== undefined && trailers.some(isCoAuthoredByTrailer)) {
      this.statsStore.increment('coAuthoredCommits')
    }

    const account = getAccountForRepository(this.accounts, repository)
    if (repository.gitHubRepository !== null) {
      if (account !== null) {
        if (isDotComAccount(account)) {
          this.statsStore.increment('dotcomCommits')
        } else {
          this.statsStore.increment('enterpriseCommits')
        }

        const { commitAuthor } = repositoryState
        if (commitAuthor !== null) {
          if (!isAttributableEmailFor(account, commitAuthor.email)) {
            this.statsStore.increment('unattributedCommits')
          }
        }
      }

      const branchProtectionsFound =
        await this.repositoriesStore.hasBranchProtectionsConfigured(
          repository.gitHubRepository
        )

      if (branchProtectionsFound) {
        this.statsStore.increment('commitsToRepositoryWithBranchProtections')
      }

      const branchName = findRemoteBranchName(
        gitStore.tip,
        gitStore.currentRemote,
        repository.gitHubRepository
      )

      if (branchName !== null) {
        const { changesState } = this.repositoryStateCache.get(repository)
        if (changesState.currentBranchProtected) {
          this.statsStore.increment('commitsToProtectedBranch')
        }
      }

      if (
        repository.gitHubRepository !== null &&
        !hasWritePermission(repository.gitHubRepository)
      ) {
        this.statsStore.increment('commitsToRepositoryWithoutWriteAccess')
        this.statsStore.recordRepositoryCommitedInWithoutWriteAccess(
          repository.gitHubRepository.dbID
        )
      }
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _changeFileIncluded(
    repository: Repository,
    file:
      | WorkingDirectoryFileChange
      | ReadonlyArray<WorkingDirectoryFileChange>,
    include: boolean
  ): Promise<void> {
    const files = Array.isArray(file) ? file : [file]
    const modifiedIds = new Set<string>(files.map(f => f.id))

    this.repositoryStateCache.updateChangesState(repository, state => {
      const workingDirectory = WorkingDirectoryStatus.fromFiles(
        state.workingDirectory.files.map(f =>
          modifiedIds.has(f.id) ? f.withIncludeAll(include) : f
        )
      )

      return { workingDirectory }
    })

    this.emitUpdate()
    return Promise.resolve()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _changeFileLineSelection(
    repository: Repository,
    file: WorkingDirectoryFileChange,
    diffSelection: DiffSelection
  ): Promise<void> {
    this.updateWorkingDirectoryFileSelection(repository, file, diffSelection)
    return Promise.resolve()
  }

  /**
   * Updates the selection for the given file in the working directory state and
   * emits an update event.
   */
  private updateWorkingDirectoryFileSelection(
    repository: Repository,
    file: WorkingDirectoryFileChange,
    selection: DiffSelection
  ) {
    this.repositoryStateCache.updateChangesState(repository, state => {
      const newFiles = state.workingDirectory.files.map(f =>
        f.id === file.id ? f.withSelection(selection) : f
      )

      const workingDirectory = WorkingDirectoryStatus.fromFiles(newFiles)

      return { workingDirectory }
    })

    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _changeIncludeAllFiles(
    repository: Repository,
    includeAll: boolean
  ): Promise<void> {
    this.repositoryStateCache.updateChangesState(repository, state => {
      const workingDirectory =
        state.workingDirectory.withIncludeAllFiles(includeAll)
      return { workingDirectory }
    })

    this.emitUpdate()

    return Promise.resolve()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _refreshOrRecoverRepository(
    repository: Repository
  ): Promise<void> {
    // if repository is missing, try checking if it has been restored
    if (repository.missing) {
      const updatedRepository = await this.recoverMissingRepository(repository)
      if (!updatedRepository.missing) {
        // repository has been restored, attempt to refresh it now.
        return this._refreshRepository(updatedRepository)
      }
    } else {
      return this._refreshRepository(repository)
    }
  }

  private async recoverMissingRepository(
    repository: Repository
  ): Promise<Repository> {
    if (!repository.missing) {
      return repository
    }

    const type = await getRepositoryType(repository.path)

    const foundRepository =
      type.kind === 'regular' && (await this._loadStatus(repository)) !== null

    if (foundRepository) {
      let recovered = await this._updateRepositoryMissing(repository, false)
      if (type.kind === 'regular' && recovered.gitDir !== type.gitDir) {
        recovered = await this.repositoriesStore.updateRepositoryGitDir(
          recovered,
          type.gitDir
        )
      }
      return recovered
    }

    const recoveredWorktree = await this.recoverMissingWorktree(repository)
    if (recoveredWorktree !== null) {
      return recoveredWorktree
    }

    return repository
  }

  /** Resolve the main worktree from the existing path, without guessing. */
  private findMainWorktreePath(path: string): Promise<string | undefined> {
    return listWorktrees(path)
      .then(worktrees => worktrees.find(wt => wt.type === 'main')?.path)
      .catch(e => {
        log.error(`Could not list worktrees in '${path}'`, e)
        return undefined
      })
  }

  private async recoverMissingWorktree(
    repository: Repository
  ): Promise<Repository | null> {
    const mainWorktreePath = await resolveMainWorktreePath(repository).catch(
      e => {
        log.error('Could not resolve the main worktree path', e)
        return null
      }
    )

    if (mainWorktreePath === null) {
      return null
    }

    const type = await getRepositoryType(mainWorktreePath).catch(e => {
      log.error('Could not determine main worktree repository type', e)
      return { kind: 'missing' } as RepositoryType
    })

    if (type.kind !== 'regular') {
      return null
    }

    const result = await this.repositoriesStore.switchWorktree(
      repository,
      type.topLevelWorkingDirectory,
      false,
      type.gitDir,
      type.topLevelWorkingDirectory
    )

    if (!result.existingRepository) {
      // The main worktree can still enumerate its own records even when the
      // removed linked worktree's administrative metadata is gone.
      const mainWorktree = await listWorktrees(type.topLevelWorkingDirectory)
        .then(worktrees => worktrees.find(wt => wt.type === 'main'))
        .catch(e => {
          log.error('Could not list worktrees from the main worktree', e)
          return undefined
        })

      if (mainWorktree !== undefined) {
        this.repositoryStateCache.seedFromWorktree(
          result.repository,
          repository,
          mainWorktree
        )
      }
    }

    return result.repository
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _refreshRepository(repository: Repository): Promise<void> {
    if (repository.missing) {
      return
    }

    try {
      await this.assertTemporaryRepositoryIsSafe(repository)
    } catch (error) {
      this.emitError(error instanceof Error ? error : new Error(String(error)))
      return
    }

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    // if the repository path doesn't exist on disk,
    // set the flag and don't try anything Git-related
    const exists = await pathExists(repository.path)
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    if (!exists) {
      if (isSubmoduleRepository(repository)) {
        this.gitStoreCache.remove(repository)
        if (this.selectedRepository === repository) {
          await this._returnToParentRepository(repository).catch(error =>
            this.emitError(error)
          )
        }
        return
      }

      const recoveredWorktree = await this.recoverMissingWorktree(repository)

      if (recoveredWorktree !== null) {
        if (
          this.selectedRepository instanceof Repository &&
          this.selectedRepository.id === repository.id
        ) {
          await this._selectRepository(recoveredWorktree)
        } else {
          await this._refreshRepository(recoveredWorktree)
        }

        return
      }

      this._updateRepositoryMissing(repository, true)
      return
    }

    // Populate worktree metadata for legacy records while the repository is
    // readable. Each write is independent so a failed path probe cannot erase
    // a previously persisted git directory.
    if (
      repository.gitDir === undefined ||
      repository.mainWorktreePath === undefined
    ) {
      const repositoryBeforeGitDirUpdate = repository
      const type = await getRepositoryType(repository.path)
      if (!this.isTemporaryRepositoryActive(repositoryBeforeGitDirUpdate)) {
        return
      }
      if (type.kind === 'regular') {
        if (repository.gitDir === undefined) {
          repository = await this.repositoriesStore.updateRepositoryGitDir(
            repository,
            type.gitDir
          )
        }
        if (repository.mainWorktreePath === undefined) {
          const mainWorktreePath = await this.findMainWorktreePath(
            repository.path
          )
          if (mainWorktreePath !== undefined) {
            repository =
              await this.repositoriesStore.updateRepositoryMainWorktreePath(
                repository,
                mainWorktreePath
              )
          }
        }
        if (!this.isTemporaryRepositoryActive(repositoryBeforeGitDirUpdate)) {
          return
        }
      }
    }

    const state = this.repositoryStateCache.get(repository)
    const gitStore = this.gitStoreCache.get(repository)

    // Fire-and-forget: classify the repository's scale so that large ones start
    // carrying gc/maintenance suppression on their app-issued Git operations.
    // The cheap probe is cached and coalesced, so calling it on every refresh
    // is safe; it never blocks the refresh itself.
    evaluateLargeRepository(repository).catch(error =>
      log.debug(`Could not evaluate large-repository mode: ${error}`)
    )

    // if we cannot get a valid status it's a good indicator that the repository
    // is in a bad state - let's mark it as missing here and give up on the
    // further work
    const status = await this._loadStatus(repository)
    if (status === null) {
      if (isSubmoduleRepository(repository)) {
        this.gitStoreCache.remove(repository)
        if (this.selectedRepository === repository) {
          await this._returnToParentRepository(repository).catch(error =>
            this.emitError(error)
          )
        }
        return
      }

      await this._updateRepositoryMissing(repository, true)
      return
    }

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    // loadBranches needs the default remote to determine the default branch
    await gitStore.loadRemotes()
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    await gitStore.loadBranches()
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    this.updateSidebarIndicator(
      repository,
      status,
      gitStore.defaultBranch?.name
    )

    const section = state.selectedSection
    let refreshSectionPromise: Promise<void>

    if (
      section === RepositorySectionTab.History ||
      section === RepositorySectionTab.HistoryGraph
    ) {
      refreshSectionPromise = this.refreshHistorySection(repository)
    } else if (section === RepositorySectionTab.Changes) {
      refreshSectionPromise = this.refreshChangesSection(repository, {
        includingStatus: false,
        clearPartialState: false,
      })
    } else if (
      section === RepositorySectionTab.Actions ||
      section === RepositorySectionTab.Releases ||
      section === RepositorySectionTab.CheapLfs ||
      section === RepositorySectionTab.Issues ||
      section === RepositorySectionTab.GitHubAPI ||
      section === RepositorySectionTab.Triage ||
      section === RepositorySectionTab.RepositoryTools ||
      section === RepositorySectionTab.Launchpad
    ) {
      refreshSectionPromise = Promise.resolve()
    } else {
      return assertNever(section, `Unknown section: ${section}`)
    }

    await Promise.all([
      gitStore.updateLastFetched(),
      gitStore.loadStashEntries(),
      this._refreshAuthor(repository),
      this._refreshWorktrees(repository),
      refreshSectionPromise,
    ])

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    await gitStore.refreshTags()

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    // this promise is fire-and-forget, so no need to await it
    if (!isSubmoduleRepository(repository)) {
      this.updateStashEntryCountMetric(
        repository,
        gitStore.desktopStashEntryCount,
        gitStore.stashEntryCount
      )
    }
    this.updateCurrentPullRequest(repository)

    const latestState = this.repositoryStateCache.get(repository)
    this.updateMenuItemLabels(latestState)

    this._initializeCompare(repository)

    if (!isSubmoduleRepository(repository)) {
      this.updateCurrentTutorialStep(repository)
    }
  }

  private async updateStashEntryCountMetric(
    repository: Repository,
    desktopStashEntryCount: number,
    stashEntryCount: number
  ) {
    const lastStashEntryCheck =
      await this.repositoriesStore.getLastStashCheckDate(repository)
    const threshold = offsetFromNow(-24, 'hours')
    // `lastStashEntryCheck` being equal to `null` means
    // we've never checked for the given repo
    if (lastStashEntryCheck == null || threshold > lastStashEntryCheck) {
      await this.repositoriesStore.updateLastStashCheckDate(repository)
      const numEntriesCreatedOutsideDesktop =
        stashEntryCount - desktopStashEntryCount
      this.statsStore.addStashEntriesCreatedOutsideDesktop(
        numEntriesCreatedOutsideDesktop
      )
    }
  }

  /**
   * Update the repository sidebar indicator for the repository
   */
  private async updateSidebarIndicator(
    repository: Repository,
    status: IStatusResult | null,
    defaultBranchName: string | null = repository.defaultBranch
  ): Promise<void> {
    const lookup = this.localRepositoryStateLookup

    if (repository.missing) {
      lookup.delete(repository.id)
      return
    }

    if (status === null) {
      lookup.delete(repository.id)
      return
    }

    lookup.set(repository.id, {
      aheadBehind: status.branchAheadBehind || null,
      upstreamState: upstreamStateFromStatus(status),
      changedFilesCount: status.workingDirectory.files.length,
      branchName: status.currentBranch ?? null,
      defaultBranchName,
    })
    saveIndicatorCache(lookup)
  }
  /**
   * Refresh indicator in repository list for a specific repository
   */
  private refreshIndicatorForRepository = async (repository: Repository) => {
    const lookup = this.localRepositoryStateLookup

    if (repository.missing) {
      lookup.delete(repository.id)
      return
    }

    const exists = await pathExists(repository.path)
    if (!exists) {
      lookup.delete(repository.id)
      return
    }

    const gitStore = this.gitStoreCache.get(repository)
    const status = await gitStore.loadStatus()
    if (status === null) {
      lookup.delete(repository.id)
      return
    }

    await gitStore.loadRemotes()
    await gitStore.loadBranches()
    this.updateSidebarIndicator(
      repository,
      status,
      gitStore.defaultBranch?.name
    )
    this.emitUpdate()

    const lastPush = await inferLastPushForRepository(
      this.accounts,
      gitStore,
      repository
    )

    if (await this.shouldBackgroundFetch(repository, lastPush)) {
      const aheadBehind = await this.fetchForRepositoryIndicator(repository)

      const existing = lookup.get(repository.id)
      lookup.set(repository.id, {
        aheadBehind: aheadBehind,
        // The fetch refreshes the counts, not the shape of HEAD, so the
        // upstream state stays whatever the status read established. Without a
        // previous entry we genuinely do not know it, and 'unknown' says so
        // rather than inventing a tracking branch.
        upstreamState: existing?.upstreamState ?? 'unknown',
        // We don't need to update changedFilesCount here since it was already
        // set when calling `updateSidebarIndicator()` with the status object.
        changedFilesCount: existing?.changedFilesCount ?? 0,
        branchName: existing?.branchName ?? null,
        defaultBranchName:
          existing?.defaultBranchName ?? repository.defaultBranch,
      })
      this.emitUpdate()
    }
  }

  private getRepositoriesForIndicatorRefresh = () => {
    // The currently selected repository will get refreshed by both the
    // BackgroundFetcher and the refreshRepository call from the
    // focus event. No point in having the RepositoryIndicatorUpdater do
    // it as well.
    //
    // Note that this method should never leak the actual repositories
    // instance since that's a mutable array. We should always return
    // a copy.
    return this.repositories.filter(x => x !== this.selectedRepository)
  }

  /**
   * A slimmed down version of performFetch which is only used when fetching
   * the repository in order to compute the repository indicator status.
   *
   * As opposed to `performFetch` this method will not perform a full refresh
   * of the repository after fetching, nor will it refresh issues, branch
   * protection information etc. It's intention is to only do the bare minimum
   * amount of work required to calculate an up-to-date ahead/behind status
   * of the current branch to its upstream tracking branch.
   */
  private fetchForRepositoryIndicator(repo: Repository) {
    return this.withCanonicalRemoteForNetwork(
      repo,
      true,
      async repo => {
        const isBackgroundTask = true
        const gitStore = this.gitStoreCache.get(repo)
        const accountKey = getRepositoryCredentialAccountKey(
          this.accounts,
          repo
        )

        await withRepositoryIndicatorProgressCleanup(
          () =>
            this.withPushPullFetch(repo, () =>
              gitStore.fetch(
                isBackgroundTask,
                progress => this.updatePushPullFetchProgress(repo, progress),
                accountKey
              )
            ),
          () => this.updatePushPullFetchProgress(repo, null)
        )

        return gitStore.aheadBehind
      },
      true
    )
  }

  public _setRepositoryIndicatorsEnabled(repositoryIndicatorsEnabled: boolean) {
    if (this.repositoryIndicatorsEnabled === repositoryIndicatorsEnabled) {
      return
    }

    setBoolean(repositoryIndicatorsEnabledKey, repositoryIndicatorsEnabled)
    this.repositoryIndicatorsEnabled = repositoryIndicatorsEnabled
    if (repositoryIndicatorsEnabled) {
      this.repositoryIndicatorUpdater.start()
    } else {
      this.repositoryIndicatorUpdater.stop()
    }

    this.emitUpdate()
  }

  public _setShowRecentRepositories(showRecentRepositories: boolean) {
    if (this.showRecentRepositories === showRecentRepositories) {
      return
    }

    setBoolean(showRecentRepositoriesKey, showRecentRepositories)
    this.showRecentRepositories = showRecentRepositories
    this.emitUpdate()
  }

  public _setShowBranchNameInRepoList(
    setting: ShowBranchNameInRepoListSetting
  ) {
    if (this.showBranchNameInRepoList === setting) {
      return
    }

    localStorage.setItem(showBranchNameInRepoListKey, setting)
    this.showBranchNameInRepoList = setting
    this.emitUpdate()
  }

  public _setCommitSpellcheckEnabled(commitSpellcheckEnabled: boolean) {
    if (this.commitSpellcheckEnabled === commitSpellcheckEnabled) {
      return
    }

    setBoolean(commitSpellcheckEnabledKey, commitSpellcheckEnabled)
    this.commitSpellcheckEnabled = commitSpellcheckEnabled

    this.emitUpdate()
  }

  public _setUseWindowsOpenSSH(useWindowsOpenSSH: boolean) {
    setBoolean(UseWindowsOpenSSHKey, useWindowsOpenSSH)
    this.useWindowsOpenSSH = useWindowsOpenSSH

    this.emitUpdate()
  }

  public _setVerboseLogging(verboseLogging: boolean) {
    setBoolean(verboseLoggingKey, verboseLogging)
    this.verboseLogging = verboseLogging
    this.applyVerboseLogging()

    this.emitUpdate()
  }

  /** Sync the shim tee and the main-process file transport with the setting. */
  private applyVerboseLogging() {
    setLogSinkVerbose(this.verboseLogging)
    sendVerboseLoggingEnabled(this.verboseLogging)
  }

  public _setShowCommitLengthWarning(showCommitLengthWarning: boolean) {
    setBoolean(showCommitLengthWarningKey, showCommitLengthWarning)
    this.showCommitLengthWarning = showCommitLengthWarning
    this.emitUpdate()
  }

  public _setNotificationsEnabled(notificationsEnabled: boolean) {
    this.notificationsStore.setNotificationsEnabled(notificationsEnabled)
    this.emitUpdate()
  }

  public _setErrorPresentationStyle(style: ErrorPresentationStyle): void {
    if (this.errorPresentationStyle === style) {
      return
    }

    setErrorPresentationStyle(style)
    this.errorPresentationStyle = style
    this.emitUpdate()
  }

  public _dismissErrorNotice(id: string): void {
    const next = dismissErrorNotice(this.errorNotices, id)
    if (next === this.errorNotices) {
      return
    }

    this.errorNotices = next
    this.emitUpdate()
  }

  /**
   * Surface a fail-closed canonical-remote preflight as an actionable warning,
   * not an unexplained renderer failure. No remote URL is copied into either
   * the transient notice or persisted history.
   */
  public _showCanonicalRemoteWarning(
    error: CanonicalRemoteVerificationError
  ): void {
    const repository =
      (this.selectedRepository instanceof Repository &&
      this.selectedRepository.id === error.repositoryId
        ? this.selectedRepository
        : this.repositories.find(
            candidate => candidate.id === error.repositoryId
          )) ?? null

    if (repository === null) {
      this.emitError(
        new Error(
          'Desktop Material could not find the repository whose remote needs attention.'
        )
      )
      return
    }

    const title = t('remoteVerification.warningTitle')
    const message = t('remoteVerification.warningBody')
    this.errorNotices = enqueueErrorNotice(this.errorNotices, {
      title,
      message,
      severity: 'warning',
      dedupeKey: `canonical-remote-warning:${repository.id}`,
      action: {
        kind: 'edit-repository-remotes',
        repositoryId: repository.id,
        label: t('remoteVerification.changeUrl'),
      },
    }).notices
    this.postNotification({
      kind: 'info',
      title,
      body: message,
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
    this.emitUpdate()
  }

  /** Remove a verified stale index lock for one idle repository. */
  public async _removeRepositoryLock(
    repositoryId: number,
    noticeId: string,
    confirmed: boolean = false
  ): Promise<void> {
    if (!confirmed) {
      this.emitError(
        new Error(
          'Confirm that all Git and IDE processes are stopped before removing the repository lock.'
        )
      )
      return
    }
    if (this.repositoryLockRemovalInFlight.has(repositoryId)) {
      return
    }
    const repository =
      (this.selectedRepository instanceof Repository &&
      this.selectedRepository.id === repositoryId
        ? this.selectedRepository
        : this.repositories.find(candidate => candidate.id === repositoryId)) ??
      null
    if (repository === null) {
      this.emitError(
        new Error('The repository for this lock no longer exists.')
      )
      return
    }

    const state = this.repositoryStateCache.get(repository)
    if (
      state.isCommitting ||
      state.isGeneratingCommitMessage ||
      state.isPushPullFetchInProgress ||
      state.checkoutProgress !== null ||
      state.multiCommitOperationState !== null ||
      state.oneClickCommitPushPhase !== null ||
      state.revertProgress !== null ||
      (state.mergeAllState?.phase !== undefined &&
        state.mergeAllState.phase !== 'complete' &&
        state.mergeAllState.phase !== 'cancelled')
    ) {
      this.emitError(
        new Error(
          'Desktop is still running a Git operation for this repository. Wait for it to finish before removing the lock.'
        )
      )
      return
    }

    this.repositoryLockRemovalInFlight.add(repositoryId)
    try {
      const removedPath = await removeStaleRepositoryLock(repository)
      this._dismissErrorNotice(noticeId)
      await this._refreshRepository(repository)
      this.postNotification({
        kind: 'info',
        title:
          removedPath === null
            ? 'Repository lock already gone'
            : 'Repository lock removed',
        body:
          removedPath === null
            ? `${repository.name} no longer has an index lock.`
            : `Removed the stale index lock from ${repository.name}.`,
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
    } catch (error) {
      this.emitError(error instanceof Error ? error : new Error(String(error)))
    } finally {
      this.repositoryLockRemovalInFlight.delete(repositoryId)
    }
  }

  /**
   * Build the notice action for a recognized, safe, one-click Git auto-fix, or
   * `undefined` when the error is unrecognized or its fix is not one-click
   * applicable from the notice context. Stale-index-lock is intentionally
   * excluded here because it has its own confirmation-gated recovery path. Pure
   * classification lives in `git/auto-fix`; this only maps a recognized fix to a
   * localized, non-destructive one-click action.
   */
  private buildGitAutoFixAction(
    error: unknown,
    repositoryId: number
  ): IErrorNoticeAction | undefined {
    const errorText =
      error instanceof GitError
        ? `${coerceToString(error.result.stderr)}\n${coerceToString(
            error.result.stdout
          )}\n${error.message}`
        : error instanceof Error
        ? error.message
        : String(error ?? '')

    const { recognized, fix } = classifyGitOperationError({ errorText })
    if (
      !recognized ||
      !fix.oneClick ||
      fix.destructive ||
      fix.kind === 'stale-index-lock'
    ) {
      return undefined
    }

    return {
      kind: 'apply-git-auto-fix',
      repositoryId,
      fixKind: fix.kind,
      label: t(fix.actionLabelKey),
    }
  }

  /**
   * Apply a recognized, safe, one-click Git auto-fix surfaced on an error
   * notice, then report the outcome as a non-blocking notification. Only
   * non-destructive fixes reach this path (see `buildGitAutoFixAction`).
   * Never throws.
   */
  public async _applyGitAutoFix(
    repositoryId: number,
    fixKind: AutoFixKind,
    noticeId: string
  ): Promise<void> {
    const guardKey = `${repositoryId}:${noticeId}`
    if (this.gitAutoFixInFlight.has(guardKey)) {
      return
    }

    const repository =
      (this.selectedRepository instanceof Repository &&
      this.selectedRepository.id === repositoryId
        ? this.selectedRepository
        : this.repositories.find(candidate => candidate.id === repositoryId)) ??
      null
    if (repository === null) {
      this.postNotification({
        kind: 'app-error',
        title: t('gitAutoFix.rescueBranch.failureTitle'),
        body: t('gitAutoFix.rescueBranch.failureBody', {
          error: t('gitAutoFix.unknown.title'),
        }),
      })
      return
    }

    this.gitAutoFixInFlight.add(guardKey)
    try {
      switch (fixKind) {
        case 'detached-head-rescue-branch':
          await this.applyRescueBranchFix(repository, noticeId)
          break
        // Config-only retries and remote-credential retries require the original
        // captured operation and are applied at the call sites (commit/push), so
        // they are never surfaced as a one-click action here.
        case 'stale-index-lock':
        case 'auto-gc-retry':
        case 'push-non-fast-forward':
        case 'push-forbidden-github-cli':
        case 'unknown':
        default:
          break
      }
    } finally {
      this.gitAutoFixInFlight.delete(guardKey)
    }
  }

  /**
   * Save a detached-HEAD commit by creating (and checking out) a fresh rescue
   * branch at HEAD. Adds a ref only — it removes and rewrites nothing.
   */
  private async applyRescueBranchFix(
    repository: Repository,
    noticeId: string
  ): Promise<void> {
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .replace(/-\d{3}Z$/, 'Z')
    const branchName = `rescue/detached-head-${stamp}`
    try {
      const branch = await this._createBranch(repository, branchName, 'HEAD')
      if (branch === undefined) {
        this.postNotification({
          kind: 'app-error',
          title: t('gitAutoFix.rescueBranch.failureTitle'),
          body: t('gitAutoFix.rescueBranch.failureBody', {
            error: branchName,
          }),
        })
        return
      }
      this._dismissErrorNotice(noticeId)
      this.postNotification({
        kind: 'info',
        title: t('gitAutoFix.rescueBranch.successTitle'),
        body: t('gitAutoFix.rescueBranch.successBody', {
          branch: branch.name,
        }),
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
    } catch (error) {
      this.postNotification({
        kind: 'app-error',
        title: t('gitAutoFix.rescueBranch.failureTitle'),
        body: t('gitAutoFix.rescueBranch.failureBody', {
          error: error instanceof Error ? error.message : String(error),
        }),
      })
    }
  }

  /**
   * Refresh all the data for the Changes section.
   *
   * This will be called automatically when appropriate.
   */
  private async refreshChangesSection(
    repository: Repository,
    options: {
      includingStatus: boolean
      clearPartialState: boolean
    }
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    if (options.includingStatus) {
      await this._loadStatus(repository, options.clearPartialState)
      if (!this.isTemporaryRepositoryActive(repository)) {
        return
      }
    }

    const gitStore = this.gitStoreCache.get(repository)
    const state = this.repositoryStateCache.get(repository)

    if (state.branchesState.tip.kind === TipState.Valid) {
      const currentBranch = state.branchesState.tip.branch
      await gitStore.loadLocalCommits(currentBranch)
    } else if (state.branchesState.tip.kind === TipState.Unborn) {
      await gitStore.loadLocalCommits(null)
    }
  }

  /**
   * Refresh all the data for the History section.
   *
   * This will be called automatically when appropriate.
   */
  private async refreshHistorySection(repository: Repository): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    const state = this.repositoryStateCache.get(repository)
    const tip = state.branchesState.tip

    if (tip.kind === TipState.Valid) {
      await gitStore.loadLocalCommits(tip.branch)
    }

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    return this.updateOrSelectFirstCommit(
      repository,
      state.compareState.commitSHAs
    )
  }

  public async _refreshAuthor(repository: Repository): Promise<void> {
    // Git identity can change while the Changes view is unmounted. Clear every
    // repository's short-lived origin snapshot so a later remount cannot show
    // a stale global/local scope after a global setting change.
    invalidateCommitAuthorOrigins()

    const gitStore = this.gitStoreCache.get(repository)
    const commitAuthor =
      (await gitStore.performFailableOperation(() =>
        getAuthorIdentity(repository)
      )) || null

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    this.repositoryStateCache.update(repository, () => ({
      commitAuthor,
    }))
    this.emitUpdate()
  }

  private async _refreshWorktrees(repository: Repository): Promise<void> {
    try {
      const worktrees = await listWorktrees(repository)
      if (!this.isTemporaryRepositoryActive(repository)) {
        return
      }
      this.repositoryStateCache.update(repository, () => ({ worktrees }))
      this.statsStore.recordWorktreeCount(worktrees.length)

      // The presence of linked worktrees determines whether the worktree
      // dropdown is shown, which changes how the toolbar width is allocated.
      this.updateResizableConstraints()

      this.emitUpdate()
    } catch (e) {
      log.error('Failed to refresh worktrees', e)
    }
  }

  public _updateCommitOptions(
    repository: Repository,
    commitOptions: Partial<CommitOptions>
  ): void {
    this.repositoryStateCache.update(repository, state => ({
      skipCommitHooks: state.skipCommitHooks,
      signOffCommits: state.signOffCommits,
      allowEmptyCommit: state.allowEmptyCommit,
      ...commitOptions,
    }))
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _showPopup(popup: Popup): Promise<void> {
    // Always close the app menu when showing a pop up. This is only
    // applicable on Windows where we draw a custom app menu.
    this._closeFoldout(FoldoutType.AppMenu)

    this.popupManager.addPopup(popup)
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _closePopup(popupType?: PopupType) {
    const currentPopup = this.popupManager.currentPopup
    if (currentPopup === null) {
      return
    }

    if (popupType === undefined) {
      this.popupManager.removePopup(currentPopup)
    } else {
      if (currentPopup.type !== popupType) {
        return
      }

      if (currentPopup.type === PopupType.CloneRepository) {
        this._completeOpenInDesktop(() => Promise.resolve(null))
      }

      this.popupManager.removePopupByType(popupType)
    }

    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _closePopupById(popupId: number) {
    if (this.popupManager.currentPopup === null) {
      return
    }

    this.popupManager.removePopupById(popupId)
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _bringPopupToFront(popupId: number) {
    if (this.popupManager.currentPopup?.id === popupId) {
      return
    }

    this.popupManager.bringToFront(popupId)
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _showFoldout(foldout: Foldout): Promise<void> {
    this.currentFoldout = foldout

    // Showing the worktree foldout makes the worktree dropdown visible even
    // when there are no linked worktrees, so the toolbar width allocation has
    // to be recalculated to reserve space for it.
    if (foldout.type === FoldoutType.Worktree) {
      this.updateResizableConstraints()
    }

    this.emitUpdate()

    // If the user is opening the repository list and we haven't yet
    // started to refresh the repository indicators let's do so.
    if (
      foldout.type === FoldoutType.Repository &&
      this.repositoryIndicatorsEnabled
    ) {
      // N.B: RepositoryIndicatorUpdater.prototype.start is
      // idempotent.
      this.repositoryIndicatorUpdater.start()
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _closeCurrentFoldout(): Promise<void> {
    if (this.currentFoldout == null) {
      return
    }

    const wasWorktreeFoldout = this.currentFoldout.type === FoldoutType.Worktree

    this.currentFoldout = null

    if (wasWorktreeFoldout) {
      this.updateResizableConstraints()
    }

    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _closeFoldout(foldout: FoldoutType): Promise<void> {
    if (this.currentFoldout == null) {
      return
    }

    if (foldout !== undefined && this.currentFoldout.type !== foldout) {
      return
    }

    const wasWorktreeFoldout = this.currentFoldout.type === FoldoutType.Worktree

    this.currentFoldout = null

    if (wasWorktreeFoldout) {
      this.updateResizableConstraints()
    }

    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _createBranch(
    repository: Repository,
    name: string,
    startPoint: string | null,
    noTrackOption: boolean = false,
    checkoutBranch: boolean = true,
    /**
     * Whether the checkout that follows should initialize and update
     * submodules. Declining leaves the submodule directories unpopulated
     * instead of cloning them, which is the point for a repository whose
     * submodules are large or slow to fetch.
     */
    updateSubmodules: boolean = true
  ): Promise<Branch | undefined> {
    const gitStore = this.gitStoreCache.get(repository)
    const branch = await this.withTemporaryRepositoryMutationGuard(
      repository,
      () => gitStore.createBranch(name, startPoint, noTrackOption)
    )

    if (branch !== undefined && checkoutBranch) {
      await this._checkoutBranch(
        repository,
        branch,
        undefined,
        updateSubmodules
      )
    }

    return branch
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _createTag(repository: Repository, name: string, sha: string) {
    const gitStore = this.gitStoreCache.get(repository)
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      gitStore.createTag(name, sha)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _deleteTag(repository: Repository, name: string) {
    const gitStore = this.gitStoreCache.get(repository)
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      gitStore.deleteTag(name)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _getTagLifecycleInventory(
    repository: Repository,
    includeRemote: boolean
  ): Promise<ITagLifecycleInventory> {
    return this.gitStoreCache
      .get(repository)
      .getTagLifecycleInventory(includeRemote)
  }

  private withTagLifecycleMutationGuard<T>(
    repository: Repository,
    mutation: () => Promise<T>
  ): Promise<T> {
    if (isSubmoduleRepository(repository)) {
      throw new Error(
        t('submodule.temporaryToolsReadOnly', {
          parent: repository.parentRepository.name,
        })
      )
    }
    return this.withTemporaryRepositoryMutationGuard(repository, mutation)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _createLifecycleTag(
    repository: Repository,
    options: ICreateTagLifecycleOptions
  ): Promise<boolean> {
    const gitStore = this.gitStoreCache.get(repository)
    return this.withTagLifecycleMutationGuard(repository, () =>
      gitStore.createLifecycleTag(options)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _moveLifecycleTag(
    repository: Repository,
    options: IMoveTagLifecycleOptions
  ): Promise<boolean> {
    const gitStore = this.gitStoreCache.get(repository)
    return this.withTagLifecycleMutationGuard(repository, () =>
      gitStore.moveLifecycleTag(options)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _deleteReviewedLifecycleTag(
    repository: Repository,
    review: ITagRefReview
  ): Promise<boolean> {
    const gitStore = this.gitStoreCache.get(repository)
    return this.withTagLifecycleMutationGuard(repository, () =>
      gitStore.deleteReviewedLifecycleTag(review)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _pushLifecycleTags(
    repository: Repository,
    reviews: ReadonlyArray<ITagPushReview>,
    progressCallback?: (progress: IPushProgress) => void
  ): Promise<boolean> {
    const gitStore = this.gitStoreCache.get(repository)
    return this.withTagLifecycleMutationGuard(repository, async () => {
      try {
        // A 500-refspec tag push is a real network transfer; drive the same
        // toolbar progress button every other push/fetch path uses, and hand
        // the same readings to the tag panel's own bar.
        return await gitStore.pushLifecycleTags(reviews, progress => {
          this.updatePushPullFetchProgress(repository, progress)
          progressCallback?.(progress)
        })
      } finally {
        this.updatePushPullFetchProgress(repository, null)
      }
    })
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _fetchLifecycleTags(
    repository: Repository,
    prune: boolean,
    reviewedLocalTags: ReadonlyArray<ITagRefReview>,
    progressCallback?: (progress: IFetchProgress) => void
  ): Promise<boolean> {
    const gitStore = this.gitStoreCache.get(repository)
    return this.withTagLifecycleMutationGuard(repository, async () => {
      try {
        return await gitStore.fetchLifecycleTags(
          prune,
          reviewedLocalTags,
          progress => {
            this.updatePushPullFetchProgress(repository, progress)
            progressCallback?.(progress)
          }
        )
      } finally {
        this.updatePushPullFetchProgress(repository, null)
      }
    })
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _deleteRemoteLifecycleTag(
    repository: Repository,
    review: IRemoteTagDeletionReview
  ): Promise<boolean> {
    const gitStore = this.gitStoreCache.get(repository)
    return this.withTagLifecycleMutationGuard(repository, () =>
      gitStore.deleteRemoteLifecycleTag(review)
    )
  }

  private updateCheckoutProgress(
    repository: Repository,
    checkoutProgress: ICheckoutProgress | null
  ) {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    this.repositoryStateCache.update(repository, () => ({
      checkoutProgress,
    }))

    if (
      this.selectedRepository instanceof Repository &&
      this.selectedRepository.id === repository.id
    ) {
      this.emitUpdate()
    }
  }

  /**
   * Checkout the given branch, using given stashing strategy or the default.
   *
   * When `explicitStrategy` is undefined we'll use the default strategy
   * configurable by the user in preferences. Without an explicit strategy
   * this method will take care of presenting the user with any necessary
   * confirmation dialogs and choices depending on the state of their
   * repository.
   *
   * When provided with an explicit strategy other than `AskForConfirmation`
   * we assume the user has been informed of any risks of overwritten stashes
   * and such. In other words the only consumers who should pass an explicit
   * strategy are dialogs and other confirmation constructs where the user
   * has made an explicit choice about how to proceed.
   *
   * Note: This shouldn't be called directly. See `Dispatcher`.
   */
  public async _checkoutBranch(
    repository: Repository,
    branch: Branch,
    explicitStrategy?: UncommittedChangesStrategy,
    updateSubmodules: boolean = true
  ): Promise<Repository> {
    const repositoryState = this.repositoryStateCache.get(repository)
    const { changesState, branchesState } = repositoryState
    const { currentBranchProtected } = changesState
    const { tip } = branchesState
    const hasChanges = changesState.workingDirectory.files.length > 0

    // No point in checking out the currently checked out branch.
    if (tip.kind === TipState.Valid && tip.branch.name === branch.name) {
      return repository
    }

    // If the branch is checked out in another worktree, switch to that worktree
    // instead of checking out the branch in the current worktree.
    const wt = repositoryState.worktrees.find(wt => wt.branch === branch.ref)

    if (wt) {
      return this._switchWorktree(repository, wt)
    }

    let strategy = explicitStrategy ?? this.uncommittedChangesStrategy

    // Always move changes to new branch if we're on a detached head, unborn
    // branch, or a protected branch.
    if (tip.kind !== TipState.Valid || currentBranchProtected) {
      strategy = UncommittedChangesStrategy.MoveToNewBranch
    }

    if (strategy === UncommittedChangesStrategy.AskForConfirmation) {
      if (hasChanges) {
        const type = PopupType.StashAndSwitchBranch
        this._showPopup({ type, branchToCheckout: branch, repository })
        return repository
      }
    }

    return this.withRefreshedGitHubRepository(repository, repository => {
      // We always want to end with refreshing the repository regardless of
      // whether the checkout succeeded or not in order to present the most
      // up-to-date information to the user.
      return this.checkoutImplementation(
        repository,
        branch,
        strategy,
        updateSubmodules
      )
        .then(() => this.onSuccessfulCheckout(repository, branch))
        .catch(async e => {
          this.emitError(new CheckoutError(e, repository, branch))
        })
        .then(() => this.refreshAfterCheckout(repository, branch.name))
        .finally(() => this.updateCheckoutProgress(repository, null))
    })
  }

  /** Invoke the best checkout implementation for the selected strategy */
  private checkoutImplementation(
    repository: Repository,
    branch: Branch,
    strategy: UncommittedChangesStrategy,
    updateSubmodules: boolean = true
  ) {
    const { currentRemote } = this.gitStoreCache.get(repository)

    if (strategy === UncommittedChangesStrategy.StashOnCurrentBranch) {
      return this.checkoutAndLeaveChanges(repository, branch, currentRemote)
    } else if (strategy === UncommittedChangesStrategy.MoveToNewBranch) {
      return this.checkoutAndBringChanges(repository, branch, currentRemote)
    } else {
      return this.checkoutIgnoringChanges(
        repository,
        branch,
        currentRemote,
        updateSubmodules
      )
    }
  }

  /** Checkout the given branch without taking local changes into account */
  private async checkoutIgnoringChanges(
    repository: Repository,
    branch: Branch,
    currentRemote: IRemote | null,
    updateSubmodules: boolean = true
  ) {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      checkoutBranch(
        repository,
        branch,
        currentRemote,
        progress => {
          this.updateCheckoutProgress(repository, progress)
        },
        false,
        updateSubmodules
      )
    )
  }

  /**
   * Checkout the given branch and leave any local changes on the current branch
   *
   * Existing stashes are preserved as older entries.
   */
  private async checkoutAndLeaveChanges(
    repository: Repository,
    branch: Branch,
    currentRemote: IRemote | null
  ) {
    const repositoryState = this.repositoryStateCache.get(repository)
    const { workingDirectory } = repositoryState.changesState
    const { tip } = repositoryState.branchesState

    if (tip.kind === TipState.Valid && workingDirectory.files.length > 0) {
      await this.createStashEntryForBranch(repository, tip.branch)
      this.statsStore.increment('stashCreatedOnCurrentBranchCount')
    }

    return this.checkoutIgnoringChanges(repository, branch, currentRemote)
  }

  /**
   * Checkout the given branch and move any local changes along.
   *
   * Will attempt to simply check out the branch and if that fails due to
   * local changes risking being overwritten it'll create a transient stash
   * entry, switch branches, and pop said stash entry.
   *
   * Note that the transient stash entry will not overwrite any current stash
   * entry for the target branch.
   */
  private async checkoutAndBringChanges(
    repository: Repository,
    branch: Branch,
    currentRemote: IRemote | null
  ) {
    try {
      await this.checkoutIgnoringChanges(repository, branch, currentRemote)
    } catch (checkoutError) {
      if (!isLocalChangesOverwrittenError(checkoutError)) {
        throw checkoutError
      }

      const stash = (await this.createStashEntry(repository, branch))
        ? await getLastDesktopStashEntryForBranch(repository, branch)
        : null

      // Failing to stash the changes when we know that there are changes
      // preventing a checkout is very likely due to assume-unchanged or
      // skip-worktree. So instead of showing a "could not create stash" error
      // we'll show the checkout error to the user and let them figure it out.
      if (stash === null) {
        throw checkoutError
      }

      await this.checkoutIgnoringChanges(repository, branch, currentRemote)
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        popStashEntry(repository, stash.stashSha)
      )

      this.statsStore.increment('changesTakenToNewBranchCount')
    }
  }

  private async onSuccessfulCheckout(repository: Repository, branch: Branch) {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const repositoryState = this.repositoryStateCache.get(repository)
    const { stashEntries } = repositoryState.changesState
    const { defaultBranch } = repositoryState.branchesState

    this.clearBranchProtectionState(repository)

    // Make sure changes or suggested next step are visible after branch checkout
    await this._selectWorkingDirectoryFiles(repository)
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    this._initializeCompare(repository, { kind: HistoryTabMode.History })

    if (defaultBranch !== null && branch.name !== defaultBranch.name) {
      this.statsStore.recordNonDefaultBranchCheckout()
    }

    if (stashEntries.length > 0 && !this.hasUserViewedStash) {
      this.statsStore.increment('stashNotViewedAfterCheckoutCount')
    }

    this.hasUserViewedStash = false
  }

  /**
   * @param commitish A branch name or a commit hash
   */
  private async refreshAfterCheckout(
    repository: Repository,
    commitish: string
  ) {
    this.updateCheckoutProgress(repository, {
      kind: 'checkout',
      title: `Refreshing ${__DARWIN__ ? 'Repository' : 'repository'}`,
      description: 'Checking out',
      value: 1,
      target: commitish,
    })

    await this._refreshRepository(repository)
    return repository
  }

  /**
   * Checkout the given commit, ignoring any local changes.
   *
   * Note: This shouldn't be called directly. See `Dispatcher`.
   */
  public async _checkoutCommit(
    repository: Repository,
    commit: CommitOneLine
  ): Promise<Repository> {
    const repositoryState = this.repositoryStateCache.get(repository)
    const { branchesState } = repositoryState
    const { tip } = branchesState
    const { currentRemote } = this.gitStoreCache.get(repository)

    // No point in checking out the currently checked out commit.
    if (
      (tip.kind === TipState.Valid && tip.branch.tip.sha === commit.sha) ||
      (tip.kind === TipState.Detached && tip.currentSha === commit.sha)
    ) {
      return repository
    }

    return this.withRefreshedGitHubRepository(repository, repository => {
      // We always want to end with refreshing the repository regardless of
      // whether the checkout succeeded or not in order to present the most
      // up-to-date information to the user.
      return this.checkoutCommitDefaultBehaviour(
        repository,
        commit,
        currentRemote
      )
        .catch(e => this.emitError(new Error(e)))
        .then(() =>
          this.refreshAfterCheckout(repository, shortenSHA(commit.sha))
        )
        .finally(() => this.updateCheckoutProgress(repository, null))
    })
  }

  private async checkoutCommitDefaultBehaviour(
    repository: Repository,
    commit: CommitOneLine,
    currentRemote: IRemote | null
  ) {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      checkoutCommit(repository, commit, currentRemote, progress => {
        this.updateCheckoutProgress(repository, progress)
      })
    )
  }

  /**
   * Creates a stash associated to the current checked out branch.
   * Each invocation appends a new entry instead of overwriting an older stash.
   */
  public async _createStashForCurrentBranch(
    repository: Repository
  ): Promise<boolean> {
    const repositoryState = this.repositoryStateCache.get(repository)
    const tip = repositoryState.branchesState.tip
    const currentBranch = tip.kind === TipState.Valid ? tip.branch : null

    if (currentBranch === null) {
      return false
    }

    if (await this.createStashEntryForBranch(repository, currentBranch)) {
      this.statsStore.increment('stashCreatedOnCurrentBranchCount')
      await this._refreshRepository(repository)
      return true
    }

    return false
  }

  /** Create a reviewed named stash from all changes or an exact selected set. */
  public async _createManagedStash(
    repository: Repository,
    request: ICreateManagedStashRequest,
    signal?: AbortSignal
  ): Promise<boolean> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return false
    }
    let state = this.repositoryStateCache.get(repository)
    const tip = state.branchesState.tip
    if (tip.kind !== TipState.Valid) {
      throw new StashManagerError(
        'stale-entry',
        'Check out a local branch before creating a managed stash.'
      )
    }

    let selectedPaths: ReadonlyArray<string> | null = null
    if (request.scope === 'selected') {
      if (request.selectedPaths.length === 0) {
        throw new StashManagerError(
          'invalid-input',
          'Select at least one changed file, or choose all changes.'
        )
      }

      // A path-scoped stash would otherwise include unrelated staged changes.
      // Match the existing selected-stash behavior, then re-read status and
      // verify every reviewed path at the mutation boundary.
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        unstageAll(repository)
      )
      await this._loadStatus(repository)
      if (!this.isTemporaryRepositoryActive(repository)) {
        return false
      }
      state = this.repositoryStateCache.get(repository)
      if (
        state.branchesState.tip.kind !== TipState.Valid ||
        state.branchesState.tip.branch.name !== tip.branch.name
      ) {
        throw new StashManagerError(
          'stale-entry',
          'The checked-out branch changed during review. Nothing was stashed.'
        )
      }
      const currentFiles = new Map(
        state.changesState.workingDirectory.files.map(file => [file.path, file])
      )
      if (request.selectedPaths.some(path => !currentFiles.has(path))) {
        throw new StashManagerError(
          'stale-entry',
          'The selected changes changed during review. Refresh and choose them again.'
        )
      }
      selectedPaths = request.selectedPaths.filter(
        path =>
          request.includeUntracked ||
          currentFiles.get(path)?.status.kind !== AppFileStatusKind.Untracked
      )
      if (selectedPaths.length === 0) {
        throw new StashManagerError(
          'invalid-input',
          'The selection contains only untracked files. Enable Include untracked or choose tracked changes.'
        )
      }
    }

    try {
      const created = await this.withTemporaryRepositoryMutationGuard(
        repository,
        () =>
          createNamedDesktopStashEntry(
            repository,
            tip.branch,
            request.displayName,
            selectedPaths,
            request.includeUntracked,
            signal
          )
      )
      if (created) {
        this.statsStore.increment('stashCreatedOnCurrentBranchCount')
      }
      return created
    } finally {
      await this._refreshRepository(repository)
    }
  }

  /** Apply a reviewed stash while retaining its recovery entry. */
  public async _applyStashKeepingEntry(
    repository: Repository,
    stashEntry: IStashEntry,
    signal?: AbortSignal
  ): Promise<void> {
    try {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        applyDesktopStashEntry(repository, stashEntry.stashSha, signal)
      )
    } finally {
      await this._refreshRepository(repository)
    }
  }

  /** Rename and/or move the branch association for a reviewed stash. */
  public async _updateManagedStash(
    repository: Repository,
    stashEntry: IStashEntry,
    request: IUpdateManagedStashRequest,
    signal?: AbortSignal
  ): Promise<void> {
    try {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        updateDesktopStashEntry(
          repository,
          stashEntry.stashSha,
          request.branchName,
          request.displayName,
          signal
        )
      )
    } finally {
      if (this.isTemporaryRepositoryActive(repository)) {
        await this.gitStoreCache.get(repository).loadStashEntries()
      }
    }
  }

  /** Create and check out a validated local branch from a reviewed stash. */
  public async _createBranchFromManagedStash(
    repository: Repository,
    stashEntry: IStashEntry,
    branchName: string,
    signal?: AbortSignal
  ): Promise<void> {
    try {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        createBranchFromDesktopStash(
          repository,
          stashEntry.stashSha,
          branchName,
          signal
        )
      )
    } finally {
      await this._refreshRepository(repository)
    }
  }

  /** Clear only the exact Desktop-managed entries reviewed in the UI. */
  public async _clearReviewedManagedStashes(
    repository: Repository,
    stashShas: ReadonlyArray<string>,
    signal?: AbortSignal
  ): Promise<number> {
    try {
      return await this.withTemporaryRepositoryMutationGuard(repository, () =>
        clearReviewedDesktopStashes(repository, stashShas, signal)
      )
    } finally {
      if (this.isTemporaryRepositoryActive(repository)) {
        await this.gitStoreCache.get(repository).loadStashEntries()
      }
    }
  }

  /**
   * refetches the associated GitHub remote repository, if possible
   *
   * if refetching fails, will return the given `repository` with
   * the same info it was passed in with
   *
   * @param repository
   * @returns repository model (hopefully with fresh `gitHubRepository` info)
   */
  private async repositoryWithRefreshedGitHubRepository(
    repository: Repository,
    persistResolvedAccount = true,
    refreshBranchProtections = true,
    requireCanonicalRemote = false
  ): Promise<Repository> {
    if (isSubmoduleRepository(repository)) {
      return repository
    }

    const repoStore = this.repositoriesStore
    const match = await this.matchGitHubRepository(repository)

    // TODO: We currently never clear GitHub repository associations (see
    // https://github.com/desktop/desktop/issues/1144). So we can bail early at
    // this point.
    if (!match) {
      return repository
    }

    const { account, apiRepository: apiRepo, remote: matchedRemote } = match
    const { endpoint } = account

    if (apiRepo === null) {
      if (requireCanonicalRemote) {
        throw new CanonicalRemoteVerificationError(
          repository.id,
          'provider-unverified'
        )
      }
      // If the request fails, we want to preserve the existing GitHub
      // repository info. But if we didn't have a GitHub repository already or
      // the endpoint changed, the skeleton repository is better than nothing.
      if (endpoint !== repository.gitHubRepository?.endpoint) {
        const ghRepo = await repoStore.upsertGitHubRepositoryFromMatch(match)
        return repoStore.setGitHubRepository(repository, ghRepo)
      }

      return repository
    }

    const gitStore = this.gitStoreCache.get(repository)
    const remoteUpdate = await updateRemoteUrl(gitStore, matchedRemote, apiRepo)
    if (remoteUpdate !== 'updated' && remoteUpdate !== 'unchanged') {
      log.warn(
        `Could not prove the canonical URL for transferred repository remote '${matchedRemote.name}' (${remoteUpdate}). The next provider refresh will retry.`
      )
      if (requireCanonicalRemote) {
        throw new CanonicalRemoteVerificationError(
          repository.id,
          'unsafe-remote-update'
        )
      }
    }

    const accountBoundRepository =
      persistResolvedAccount && repository.accountKey === null
        ? await this.persistRepositoryAccountBinding(
            repository,
            getAccountKey(account)
          )
        : repository
    const ghRepo = await repoStore.upsertGitHubRepository(endpoint, apiRepo)
    const freshRepo = await repoStore.setGitHubRepository(
      accountBoundRepository,
      ghRepo
    )

    if (refreshBranchProtections) {
      await this.refreshBranchProtectionState(freshRepo)
    }
    return freshRepo
  }

  /**
   * When enabled, make the selected repository's owning account the active
   * identity so the visible account indicator (positional `accounts[0]`) and
   * any unbound endpoint-fallback actions follow the repo owner. Bound actions
   * already resolve per-repo via `getAccountForRepository`, so this only moves
   * the positional "active" identity — it never changes tokens or re-auths, and
   * it never writes `repository.accountKey` (auto-binding stays a
   * settings/triage responsibility).
   *
   * The reorder is deliberately fire-and-forget (no `await`): `_selectRepository`
   * is re-entrant, and `promoteAccount`'s async `save()` only emits an update —
   * it never recurses back into repository selection. Because
   * `getRepositoryOwnerAccountToPromote` returns `null` when the owner is
   * already active, a promotion (and the API refresh it triggers via the
   * accounts `onDidUpdate` handler) only fires when the active identity actually
   * changes, not on every selection.
   */
  private maybePromoteAccountForRepository(
    repository: Repository | CloningRepository | null
  ) {
    if (
      repository === null ||
      !(repository instanceof Repository) ||
      !isRepositoryWithGitHubRepository(repository)
    ) {
      return
    }

    const owner = getRepositoryOwnerAccountToPromote(
      this.accounts,
      repository,
      this.autoSwitchAccountToRepositoryOwner
    )

    if (owner === null) {
      return
    }

    // Reorder via the AccountsStore directly (a pure array reorder + save; no
    // token re-fetch). AccountsStore keeps the promoted account at
    // `accounts[0]` even when it is an Enterprise account.
    this.accountsStore.promoteAccount(owner)
  }

  /**
   * Refreshes the GitHub repository information for the currently selected
   * repository when the active account changes. This ensures that permission
   * information is updated after signing in/out.
   */
  private async refreshSelectedRepositoryAfterAccountChange() {
    const repository = this.selectedRepository

    if (repository === null || repository instanceof CloningRepository) {
      return
    }

    if (!isRepositoryWithGitHubRepository(repository)) {
      return
    }

    await this.repositoryWithRefreshedGitHubRepository(repository)
  }

  private async updateBranchProtectionsFromAPI(repository: Repository) {
    if (repository.gitHubRepository === null) {
      return
    }

    const { owner, name } = repository.gitHubRepository

    const account = getAccountForRepository(this.accounts, repository)

    if (account === null) {
      return
    }

    // The refresh is background work and may overlap when repository
    // selection is re-entered. Each repository gets a monotonically increasing
    // generation so only the newest response may update persisted state.
    if (this.protectedBranchRefreshGenerations === undefined) {
      this.protectedBranchRefreshGenerations = new Map<number, number>()
    }
    const generation =
      (this.protectedBranchRefreshGenerations.get(repository.id) ?? 0) + 1
    this.protectedBranchRefreshGenerations.set(repository.id, generation)

    const api = API.fromAccount(account)

    const branches = await api.fetchProtectedBranches(owner.login, name)
    if (branches === null) {
      return
    }

    if (
      this.protectedBranchRefreshGenerations.get(repository.id) !== generation
    ) {
      return
    }

    await this.repositoriesStore.updateBranchProtections(
      repository.gitHubRepository,
      branches
    )
  }

  private async matchGitHubRepository(
    repository: Repository
  ): Promise<
    (IResolvedGitHubRepositoryMatch & { readonly remote: IRemote }) | null
  > {
    const gitStore = this.gitStoreCache.get(repository)

    if (!gitStore.defaultRemote) {
      await gitStore.loadRemotes()
    }

    const remote = gitStore.defaultRemote
    if (remote === null) {
      return null
    }

    const match = await resolveGitHubRepositoryMatch(
      this.accounts,
      remote.url,
      repository.accountKey,
      (account, owner, name) =>
        API.fromAccount(account).fetchRepository(owner, name)
    )

    return match === null ? null : { ...match, remote }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _pushError(error: Error): Promise<void> {
    const presentation = getAppErrorPresentation(error)

    if (shouldPresentErrorAsNotice(error, this.errorPresentationStyle)) {
      const underlying =
        error instanceof ErrorWithMetadata ? error.underlyingError : error
      const repository =
        error instanceof ErrorWithMetadata &&
        error.metadata.repository instanceof Repository
          ? error.metadata.repository
          : null
      const lockAction =
        underlying instanceof GitError &&
        underlying.result.gitError === DugiteError.LockFileAlreadyExists &&
        repository !== null &&
        gitErrorReferencesRepositoryIndexLock(underlying, repository)
          ? {
              kind: 'remove-repository-lock' as const,
              repositoryId: repository.id,
            }
          : undefined
      // When no dedicated recovery already applies, offer a recognized, safe,
      // one-click Git auto-fix (see git/auto-fix). Destructive fixes and
      // force-pushes are never surfaced as a one-click action.
      const autoFixAction =
        lockAction === undefined && repository !== null
          ? this.buildGitAutoFixAction(underlying, repository.id)
          : undefined
      const retryOperation =
        repository === null || !(error instanceof ErrorWithMetadata)
          ? null
          : retryableRemoteOperation(
              error.metadata.retryAction?.type,
              underlying instanceof GitError
                ? String(underlying.result.stderr ?? '')
                : null
            )
      const retryNoticeAction: IErrorNoticeAction | undefined =
        repository === null || retryOperation === null
          ? undefined
          : {
              kind: 'retry-remote-operation',
              repositoryId: repository.id,
              operation: retryOperation,
              label: 'Try again',
            }
      const action: IErrorNoticeAction | undefined =
        lockAction ?? autoFixAction ?? retryNoticeAction
      this.errorNotices = enqueueErrorNotice(this.errorNotices, {
        title: presentation.title,
        message: presentation.message,
        details: presentation.details,
        ...(lockAction === undefined
          ? {}
          : { dedupeKey: `repository-index-lock:${lockAction.repositoryId}` }),
        ...(action === undefined ? {} : { action }),
      }).notices
    } else {
      this.popupManager.addErrorPopup(error)
    }

    this.postNotification({
      kind: 'app-error',
      title: presentation.title,
      body: presentation.message,
    })
    this.emitUpdate()

    return Promise.resolve()
  }

  /**
   * Show an error that must stay non-blocking even when legacy error dialogs
   * are enabled. It is both visible in the notice stack and retained in the
   * notification centre.
   */
  public _showPersistentErrorNotice(
    title: string,
    message: string,
    dedupeKey: string
  ): void {
    this.postPersistentErrorNotice(title, message, dedupeKey)
  }

  /**
   * Record an in-app notification. Public entry point for the dispatcher and for
   * other orchestrators (clone-batch, auto-commit, merge-all, auto-pull) that
   * post their summaries to the notification centre. Never throws.
   */
  public postNotification(input: INotificationInput): void {
    const referencedRepositoryId =
      input.repositoryId ??
      (input.action?.kind === 'open-repository'
        ? input.action.repositoryId
        : undefined)
    if (referencedRepositoryId !== undefined && referencedRepositoryId < 0) {
      const selected = this.selectedRepository
      const parent =
        isSubmoduleRepository(selected) &&
        selected.id === referencedRepositoryId
          ? this.getCurrentSubmoduleParent(selected)
          : null
      input = {
        kind: input.kind,
        title: input.title,
        body: input.body,
        ...(input.accountKey !== undefined
          ? { accountKey: input.accountKey }
          : {}),
        ...(parent !== null
          ? {
              repositoryId: parent.id,
              action: {
                kind: 'open-repository' as const,
                repositoryId: parent.id,
              },
            }
          : {}),
      }
    }
    this.notificationCentreStore
      .post(input)
      .catch(err => log.error('Failed to record notification', err))
  }

  public _setGlobalAutomationSettings(
    settings: IAutomationSettingsState['global']
  ): void {
    this.automationSettings = { ...this.automationSettings, global: settings }
    saveAutomationSettings(this.automationSettings)
    this.emitUpdate()
    this.restartAutomationScheduler()
  }

  public _setAccountAutomationOverrides(
    accountKey: string,
    overrides: IAutomationSettingsOverrides
  ): void {
    this.automationSettings = {
      ...this.automationSettings,
      accounts: {
        ...this.automationSettings.accounts,
        [accountKey]: overrides,
      },
    }
    saveAutomationSettings(this.automationSettings)
    this.emitUpdate()
    this.restartAutomationScheduler()
  }

  public _setAutomationSettings(settings: IAutomationSettingsState): void {
    this.automationSettings = settings
    saveAutomationSettings(settings)
    this.emitUpdate()
    this.restartAutomationScheduler()
  }

  public _setRepositoryAutomationOverrides(
    repositoryId: number,
    overrides: IAutomationSettingsOverrides
  ): void {
    if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) {
      return
    }
    saveRepositoryAutomationOverrides(repositoryId, overrides)
    this.emitUpdate()
    if (
      this.selectedRepository instanceof Repository &&
      this.selectedRepository.id === repositoryId
    ) {
      this.restartAutomationScheduler()
    }
  }

  private setOneClickCommitPushPhase(
    repository: Repository,
    phase: OneClickCommitPushPhase
  ): void {
    this.repositoryStateCache.update(repository, () => ({
      oneClickCommitPushPhase: phase,
    }))
    this.emitUpdate()
  }

  private getAutomationGuardState(
    repository: Repository,
    mergeHeadSet: boolean = false
  ): IAutomationGuardState {
    const state = this.repositoryStateCache.get(repository)
    const { tip } = state.branchesState
    const message = state.changesState.commitMessage
    return {
      tipIsValid: tip.kind === TipState.Valid,
      hasChanges: state.changesState.workingDirectory.files.length > 0,
      hasConflict: state.changesState.conflictState !== null,
      hasMultiCommitOperation: state.multiCommitOperationState !== null,
      isCommitting: state.isCommitting,
      isGeneratingCommitMessage: state.isGeneratingCommitMessage,
      isPushPullFetchInProgress: state.isPushPullFetchInProgress,
      isCheckingOut: state.checkoutProgress !== null,
      hasDraftCommitMessage:
        message.summary.trim().length > 0 ||
        (message.description?.trim().length ?? 0) > 0,
      hasUpstream:
        tip.kind === TipState.Valid && tip.branch.upstreamRemoteName !== null,
      mergeHeadSet,
    }
  }

  public async _oneClickCommitAndPush(repository: Repository): Promise<void> {
    const guard = canAutoCommitPush(this.getAutomationGuardState(repository))
    if (!guard.safe) {
      this.postNotification({
        kind: 'info',
        title: 'Commit and push skipped',
        body: guard.reason,
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
      return
    }

    const files =
      this.repositoryStateCache.get(repository).changesState.workingDirectory
        .files
    let context: ICommitContext = buildFallbackCommitMessage(files, new Date())

    try {
      this.setOneClickCommitPushPhase(repository, 'generating')
      context =
        (await this.generateAutomationCommitMessage(repository, files)) ??
        context

      await this._changeIncludeAllFiles(repository, true)
      this.setOneClickCommitPushPhase(repository, 'committing')
      const committed = await this._commitIncludedChanges(
        repository,
        context,
        false,
        true
      )
      if (!committed) {
        throw new Error('The commit did not complete.')
      }
      this.postNotification({
        kind: 'auto-commit',
        title: 'Committed and pushed',
        body: context.summary,
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      log.error('One-click commit and push failed', error)
      this.postNotification({
        kind: 'auto-commit',
        title: 'Commit and push failed',
        body: message,
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
    } finally {
      this.setOneClickCommitPushPhase(repository, null)
    }
  }

  private async generateAutomationCommitMessage(
    repository: Repository,
    files: ReadonlyArray<WorkingDirectoryFileChange>
  ): Promise<ICommitContext | null> {
    const account = getAccountForCommitMessageGeneration(
      this.accounts,
      repository
    )
    const disclaimerFresh =
      this.commitMessageGenerationDisclaimerLastSeen !== null &&
      offsetFromNow(-30, 'days') <=
        this.commitMessageGenerationDisclaimerLastSeen
    if (!account || !disclaimerFresh) {
      return null
    }

    let context: ICommitContext | null = null
    await this.withIsGeneratingCommitMessage(repository, async signal => {
      try {
        const diff = await getFilesDiffText(repository, files)
        if (!diff) {
          return false
        }
        const response = enableCopilotSdkCommitMessageGeneration(account)
          ? await this.copilotStore.generateCommitMessage(
              account,
              diff,
              repository.path,
              await this.resolveCopilotModelRequest(
                this.getSelectedCopilotModels(account)[
                  'commit-message-generation'
                ] ?? null
              ),
              this.repositoryStateCache
                .get(repository)
                .changesState.currentRepoRulesInfo?.commitMessagePatterns.getRules() ??
                [],
              signal
            )
          : await API.fromAccount(account).getDiffChangesCommitMessage(diff)
        context = {
          summary: response.title,
          description: response.description,
          messageGeneratedByCopilot: true,
        }
        this.statsStore.increment('generateCommitMessageCount')
        return true
      } catch (error) {
        log.warn(
          'Automation commit-message generation failed; using fallback',
          error
        )
        return false
      }
    })
    return context
  }

  private updateMergeAllState(
    repository: Repository,
    update: Partial<IMergeAllState>
  ): void {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const current = this.repositoryStateCache.get(repository).mergeAllState
    if (current === null) {
      return
    }
    this.repositoryStateCache.update(repository, () => ({
      mergeAllState: { ...current, ...update },
    }))
    this.emitUpdate()
  }

  public _cancelMergeAll(repository: Repository): void {
    this.mergeAllControllers.get(repository.id)?.abort()
  }

  public async _mergeAllIntoDefaultBranch(
    repository: Repository,
    mode: MergeAllMode,
    options: IMergeAllOptions = DefaultMergeAllOptions
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    if (this.mergeAllControllers.has(repository.id)) {
      return
    }

    const controller = new AbortController()
    this.mergeAllControllers.set(repository.id, controller)
    this.stopAutomationScheduler()
    this.repositoryStateCache.update(repository, () => ({
      mergeAllState: {
        phase: 'preparing',
        mode,
        currentBranch: null,
        copilotProgress: null,
        results: [],
        pushed: false,
      },
    }))
    this.emitUpdate()

    try {
      await this.performMergeAll(repository, mode, options, controller.signal)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (this.isTemporaryRepositoryActive(repository)) {
        const current = this.repositoryStateCache.get(repository).mergeAllState
        this.updateMergeAllState(repository, {
          phase: controller.signal.aborted ? 'cancelled' : 'complete',
          currentBranch: null,
          results: [
            ...(current?.results ?? []),
            {
              branch: 'Merge all',
              status: controller.signal.aborted ? 'skipped' : 'failed',
              detail: controller.signal.aborted ? 'Cancelled.' : message,
            },
          ],
        })
      }
      log.error(
        'Merge-all operation stopped',
        error instanceof Error ? error : new Error(message)
      )
    } finally {
      if (this.mergeAllControllers.get(repository.id) === controller) {
        this.mergeAllControllers.delete(repository.id)
      }
      if (this.isTemporaryRepositoryActive(repository)) {
        const state = this.repositoryStateCache.get(repository).mergeAllState
        const results = state?.results ?? []
        this.postNotification({
          kind: 'merge-all',
          title: `Merge all ${
            state?.phase === 'cancelled' ? 'cancelled' : 'complete'
          }`,
          body: `${results.filter(r => r.status === 'merged').length} merged, ${
            results.filter(r => r.status === 'up-to-date').length
          } up to date, ${
            results.filter(r => r.status === 'skipped').length
          } skipped, ${
            results.filter(r => r.status === 'failed').length
          } failed.`,
          repositoryId: repository.id,
          action: { kind: 'open-repository', repositoryId: repository.id },
        })
        if (this.selectedRepository === repository) {
          this.restartAutomationScheduler()
        }
      }
    }
  }

  private async performMergeAll(
    repository: Repository,
    mode: MergeAllMode,
    options: IMergeAllOptions,
    signal: AbortSignal
  ): Promise<void> {
    await this._refreshRepository(repository)
    if (signal.aborted || !this.isTemporaryRepositoryActive(repository)) {
      throw new Error('Merge all cancelled.')
    }
    const initial = this.repositoryStateCache.get(repository)
    const defaultBranch = initial.branchesState.defaultBranch
    if (defaultBranch === null) {
      throw new Error('No default branch is configured.')
    }
    if (
      initial.changesState.workingDirectory.files.length > 0 ||
      initial.changesState.conflictState !== null ||
      initial.multiCommitOperationState !== null ||
      initial.isPushPullFetchInProgress ||
      initial.isCommitting ||
      initial.isGeneratingCommitMessage ||
      initial.oneClickCommitPushPhase !== null ||
      initial.checkoutProgress !== null
    ) {
      throw new Error('The repository must be clean and idle before merging.')
    }

    let worktrees = await listWorktrees(repository)
    const defaultBranchOwner = worktrees.find(
      worktree =>
        worktree.path !== repository.path &&
        worktree.branch === defaultBranch.ref
    )
    if (defaultBranchOwner !== undefined) {
      if (defaultBranchOwner.isLocked || defaultBranchOwner.isPrunable) {
        throw new Error(
          'The default branch worktree is locked or unavailable and was retained.'
        )
      }
      const ownerStatus = await git(
        ['status', '--porcelain'],
        defaultBranchOwner.path,
        'mergeAllDefaultWorktreeStatus'
      )
      if (ownerStatus.stdout.trim().length > 0) {
        if (!options.forceCleanup) {
          throw new Error(
            'The default checkout has uncommitted changes. Select force cleanup to preserve and publish them first.'
          )
        }
        const checkpointFailure = await this.checkpointDirtyMergeAllWorktree(
          repository,
          { branch: defaultBranch, worktree: defaultBranchOwner },
          signal
        )
        if (checkpointFailure !== null) {
          throw new Error(checkpointFailure)
        }
      }
      await git(
        ['checkout', '--detach', defaultBranchOwner.head],
        defaultBranchOwner.path,
        'mergeAllReleaseDefaultWorktree'
      )
    }

    if (
      initial.branchesState.tip.kind !== TipState.Valid ||
      initial.branchesState.tip.branch.name !== defaultBranch.name
    ) {
      try {
        await this._checkoutBranch(repository, defaultBranch)
      } catch (error) {
        if (defaultBranchOwner !== undefined) {
          await git(
            ['checkout', defaultBranch.name],
            defaultBranchOwner.path,
            'mergeAllRestoreDefaultWorktree'
          )
        }
        throw error
      }
      await this._refreshRepository(repository)
      if (defaultBranchOwner?.type === 'linked') {
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          removeWorktree(repository.path, defaultBranchOwner.path, false)
        )
        await this._refreshWorktrees(repository)
        worktrees = await listWorktrees(repository)
      }
    }

    if (signal.aborted || !this.isTemporaryRepositoryActive(repository)) {
      throw new Error('Merge all cancelled.')
    }
    const refreshed = this.repositoryStateCache.get(repository)
    if (
      refreshed.branchesState.tip.kind !== TipState.Valid ||
      refreshed.branchesState.tip.branch.name !== defaultBranch.name
    ) {
      throw new Error('Could not check out the default branch.')
    }
    let candidates: ReadonlyArray<IMergeAllCandidate>
    let results: ReadonlyArray<IMergeAllResult> = []
    if (mode === 'branches') {
      candidates = selectBranchCandidates(
        refreshed.branchesState.allBranches,
        defaultBranch.name,
        new Set(
          worktrees.map(worktree => worktree.branch).filter(Boolean) as string[]
        )
      )
    } else {
      const selection = selectWorktreeCandidates(
        worktrees,
        refreshed.branchesState.allBranches,
        defaultBranch.ref
      )
      candidates = selection.candidates
      results = [
        ...(defaultBranchOwner === undefined
          ? []
          : [
              {
                branch: defaultBranch.name,
                path: defaultBranchOwner.path,
                status: 'up-to-date' as const,
                detail:
                  defaultBranchOwner.type === 'linked'
                    ? 'Default branch ownership moved here automatically; the redundant linked worktree was removed after its clean commit was preserved.'
                    : 'Default branch ownership moved here automatically; the primary worktree was retained at the same commit with detached HEAD.',
              },
            ]),
        ...selection.skipped,
      ]
    }
    this.updateMergeAllState(repository, { results })

    let mergedAny = false
    for (const candidate of candidates) {
      if (signal.aborted || !this.isTemporaryRepositoryActive(repository)) {
        throw new Error('Merge all cancelled.')
      }
      this.updateMergeAllState(repository, {
        phase: 'merging',
        currentBranch: candidate.branch.name,
        copilotProgress: null,
      })

      const outcome = await this.mergeAllCandidate(
        repository,
        candidate,
        options,
        signal
      )
      if (signal.aborted || !this.isTemporaryRepositoryActive(repository)) {
        throw new Error('Merge all cancelled.')
      }
      mergedAny ||= outcome.status === 'merged'
      results = [...results, outcome]
      this.updateMergeAllState(repository, { results })
    }

    if (
      (mergedAny || options.forceCleanup) &&
      !signal.aborted &&
      this.isTemporaryRepositoryActive(repository)
    ) {
      this.updateMergeAllState(repository, {
        phase: 'pushing',
        currentBranch: null,
      })
      await this._push(repository)
      this.updateMergeAllState(repository, { pushed: true })
    }

    if (options.forceCleanup && !signal.aborted) {
      for (const candidate of candidates) {
        const resultIndex = results.findIndex(
          result =>
            result.branch === candidate.branch.name &&
            (result.status === 'merged' || result.status === 'up-to-date')
        )
        if (resultIndex === -1) {
          continue
        }
        const cleaned = await this.cleanupMergeAllCandidate(
          repository,
          candidate,
          results[resultIndex]
        )
        results = results.map((result, index) =>
          index === resultIndex ? cleaned : result
        )
        this.updateMergeAllState(repository, { results })
      }
    }

    this.updateMergeAllState(repository, {
      phase: signal.aborted ? 'cancelled' : 'complete',
      currentBranch: null,
      copilotProgress: null,
    })
    await this._refreshRepository(repository)
  }

  private async mergeAllCandidate(
    repository: Repository,
    candidate: IMergeAllCandidate,
    options: IMergeAllOptions,
    signal: AbortSignal
  ): Promise<IMergeAllResult> {
    const base = {
      branch: candidate.branch.name,
      ...(candidate.worktree ? { path: candidate.worktree.path } : {}),
    }
    let completedStatus: 'merged' | 'up-to-date' | null = null
    try {
      if (candidate.worktree !== undefined) {
        const status = await git(
          ['status', '--porcelain'],
          candidate.worktree.path,
          'mergeAllWorktreeStatus'
        )
        if (status.stdout.trim().length > 0) {
          if (!options.checkpointDirtyWorktrees && !options.forceCleanup) {
            return {
              ...base,
              status: 'skipped',
              detail: 'Worktree has uncommitted changes.',
            }
          }
          const checkpointFailure = await this.checkpointDirtyMergeAllWorktree(
            repository,
            candidate,
            signal
          )
          if (checkpointFailure !== null) {
            return {
              ...base,
              status: 'skipped',
              detail: checkpointFailure,
            }
          }
        }
      }

      const gitStore = this.gitStoreCache.get(repository)
      const mergeResult = await this.withTemporaryRepositoryMutationGuard(
        repository,
        () => gitStore.merge(candidate.branch)
      )
      let status: IMergeAllResult['status']
      if (mergeResult === MergeResult.Success) {
        status = 'merged'
      } else if (mergeResult === MergeResult.AlreadyUpToDate) {
        status = 'up-to-date'
      } else if (await isMergeHeadSet(repository)) {
        await this._refreshRepository(repository)
        this.updateMergeAllState(repository, {
          phase: 'resolving',
          currentBranch: candidate.branch.name,
        })
        const resolution = await this._resolveConflictsWithCopilot(
          repository,
          progress =>
            this.updateMergeAllState(repository, {
              copilotProgress:
                progress.reasoningSnippet ??
                `Resolved ${progress.filesResolved} of ${progress.filesTotal} files`,
            }),
          signal
        )
        if (resolution === null || signal.aborted) {
          await this._refreshRepository(repository)
          return {
            ...base,
            status: 'skipped',
            detail: signal.aborted
              ? 'Cancelled during conflict resolution.'
              : 'Copilot could not resolve the conflicts.',
          }
        }
        const applicationResult =
          await this.withTemporaryRepositoryMutationGuard(repository, () =>
            this.applyCopilotResolutionsToDisk(
              repository,
              resolution.resolutions,
              new Map<string, ManualConflictResolution>()
            )
          )
        if (
          applicationResult.skipped.length > 0 ||
          applicationResult.staged.length !== resolution.resolutions.length
        ) {
          await this._refreshRepository(repository)
          return {
            ...base,
            status: 'skipped',
            detail: `Copilot resolved ${applicationResult.staged.length} of ${resolution.resolutions.length} files; merge remains in progress because not every resolution was verified staged. Manual work was preserved.`,
          }
        }
        const conflictState = this.repositoryStateCache.get(repository)
        const commit = await this._finishConflictedMerge(
          repository,
          conflictState.changesState.workingDirectory,
          new Map<string, ManualConflictResolution>()
        )
        if (commit === undefined || (await isMergeHeadSet(repository))) {
          await this._refreshRepository(repository)
          return {
            ...base,
            status: 'skipped',
            detail: 'The resolved merge could not be committed.',
          }
        }
        status = 'merged'
      } else {
        return {
          ...base,
          status: 'skipped',
          detail: 'Git could not merge this branch.',
        }
      }
      completedStatus = status

      if (options.forceCleanup) {
        return {
          ...base,
          status,
          detail:
            status === 'merged'
              ? 'Merged; cleanup is waiting for the default branch push.'
              : 'Already up to date; cleanup is waiting for default branch push proof.',
        }
      }

      if (signal.aborted || !this.isTemporaryRepositoryActive(repository)) {
        throw new Error('Merge all cancelled before cleanup.')
      }

      this.updateMergeAllState(repository, {
        phase: 'cleaning',
        currentBranch: candidate.branch.name,
      })
      if (candidate.worktree !== undefined) {
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          removeWorktree(repository.path, candidate.worktree!.path, false)
        )
        await this._refreshWorktrees(repository)
      }
      const [deletion] = await this._deleteReviewedBranches(repository, [
        {
          name: candidate.branch.name,
          expectedSha: candidate.branch.tip.sha,
        },
      ])
      if (deletion?.status !== 'deleted') {
        return {
          ...base,
          status,
          detail: `Merge completed, but cleanup was not applied: ${
            deletion?.detail ?? 'The exact branch tip could not be verified.'
          }`,
        }
      }
      return {
        ...base,
        status,
        detail:
          status === 'merged'
            ? 'Merged, cleaned up, and deleted.'
            : 'Already up to date; cleaned up and deleted.',
      }
    } catch (error) {
      if (await isMergeHeadSet(repository)) {
        // If aborting itself fails, stop the entire run rather than carrying a
        // poisoned merge state into the next candidate.
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          abortMerge(repository)
        )
        await this._refreshRepository(repository)
      }
      if (completedStatus !== null) {
        return {
          ...base,
          status: completedStatus,
          detail: `Merge completed, but cleanup failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        }
      }
      return {
        ...base,
        status: 'failed',
        detail: error instanceof Error ? error.message : String(error),
      }
    }
  }

  private async cleanupMergeAllCandidate(
    repository: Repository,
    candidate: IMergeAllCandidate,
    result: IMergeAllResult
  ): Promise<IMergeAllResult> {
    const base = {
      branch: candidate.branch.name,
      ...(candidate.worktree ? { path: candidate.worktree.path } : {}),
      status: result.status,
    }
    try {
      this.updateMergeAllState(repository, {
        phase: 'cleaning',
        currentBranch: candidate.branch.name,
      })
      if (candidate.worktree !== undefined) {
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          removeWorktree(repository.path, candidate.worktree!.path, false)
        )
        await this._refreshWorktrees(repository)
      }
      const [deletion] = await this._deleteReviewedBranches(repository, [
        {
          name: candidate.branch.name,
          expectedSha: candidate.branch.tip.sha,
        },
      ])
      if (deletion?.status !== 'deleted') {
        return {
          ...base,
          detail: `The default branch was pushed, but cleanup was not applied: ${
            deletion?.detail ?? 'The exact branch tip could not be verified.'
          }`,
        }
      }
      return {
        ...base,
        detail:
          result.status === 'merged'
            ? 'Merged, pushed, proved, cleaned up, and deleted.'
            : 'Already up to date; pushed, proved, cleaned up, and deleted.',
      }
    } catch (error) {
      return {
        ...base,
        detail: `The default branch was pushed, but cleanup failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      }
    }
  }

  /**
   * Make an explicit, ordinary Git checkpoint in a linked worktree before the
   * batch merge owns and removes it. We fetch first, fast-forward only when
   * the remote is ahead, then publish the checkpoint. A divergent remote is
   * left untouched instead of manufacturing a merge or rewriting history.
   */
  private async checkpointDirtyMergeAllWorktree(
    repository: Repository,
    candidate: IMergeAllCandidate,
    signal: AbortSignal
  ): Promise<string | null> {
    const worktree = candidate.worktree
    if (worktree === undefined) {
      return null
    }
    if (signal.aborted || !this.isTemporaryRepositoryActive(repository)) {
      throw new Error('Merge all cancelled.')
    }

    let checkpointFailure: string | null = null
    await this.withCanonicalRemoteForNetwork(repository, false, async live => {
      await this.withPushPullFetch(live, async () => {
        try {
          const remoteName = candidate.branch.upstreamRemoteName
          const remoteBranch = candidate.branch.upstreamWithoutRemote
          if (remoteName === null || remoteBranch === null) {
            checkpointFailure =
              'The dirty worktree has no tracked remote branch, so it was not changed.'
            return
          }
          const remote = (await getRemotes(live)).find(
            candidateRemote => candidateRemote.name === remoteName
          )
          if (remote === undefined) {
            checkpointFailure = `The tracked remote ${remoteName} is unavailable, so the worktree was not changed.`
            return
          }
          const accountKey = getRepositoryCredentialAccountKey(
            this.accounts,
            live
          )
          const networkOptions = {
            env: await envForRemoteOperation(remote.url),
            credentialAccountKey: accountKey,
          }

          this.updateMergeAllState(live, {
            phase: 'pulling',
            currentBranch: candidate.branch.name,
          })
          await git(
            ['fetch', remoteName],
            worktree.path,
            'mergeAllFetchWorktree',
            networkOptions
          )
          const aheadBehind = await git(
            [
              'rev-list',
              '--left-right',
              '--count',
              `${candidate.branch.name}...${candidate.branch.upstream}`,
            ],
            worktree.path,
            'mergeAllWorktreeAheadBehind'
          )
          const [aheadText, behindText] = aheadBehind.stdout.trim().split(/\s+/)
          const ahead = Number(aheadText)
          const behind = Number(behindText)
          if (!Number.isFinite(ahead) || !Number.isFinite(behind)) {
            checkpointFailure =
              'Git did not return a valid remote comparison for the worktree.'
            return
          }
          if (ahead > 0 && behind > 0) {
            checkpointFailure =
              'The worktree and its remote have diverged; it was not changed.'
            return
          }
          if (behind > 0) {
            await git(
              ['pull', '--ff-only', remoteName, remoteBranch],
              worktree.path,
              'mergeAllPullIncomingWorktree',
              networkOptions
            )
          }
          if (signal.aborted || !this.isTemporaryRepositoryActive(live)) {
            throw new Error('Merge all cancelled.')
          }

          this.updateMergeAllState(live, {
            phase: 'committing',
            currentBranch: candidate.branch.name,
          })
          await git(
            ['add', '--all'],
            worktree.path,
            'mergeAllCheckpointWorktreeChanges'
          )
          const commit = await git(
            ['commit', '-m', 'Checkpoint pending work before merge'],
            worktree.path,
            'mergeAllCheckpointWorktreeCommit',
            { successExitCodes: new Set([0, 1]) }
          )
          if (commit.exitCode !== 0) {
            checkpointFailure = 'The worktree changes could not be committed.'
            return
          }
          if (signal.aborted || !this.isTemporaryRepositoryActive(live)) {
            throw new Error('Merge all cancelled.')
          }

          this.updateMergeAllState(live, {
            phase: 'pushing',
            currentBranch: candidate.branch.name,
          })
          await git(
            ['push', remoteName, `${candidate.branch.name}:${remoteBranch}`],
            worktree.path,
            'mergeAllPushWorktreeCheckpoint',
            networkOptions
          )
          if (signal.aborted || !this.isTemporaryRepositoryActive(live)) {
            throw new Error('Merge all cancelled.')
          }
        } catch (error) {
          if (signal.aborted) {
            throw error
          }
          checkpointFailure = `The worktree checkpoint/sync/push failed: ${
            error instanceof Error ? error.message : String(error)
          }`
        }
      })
    })
    return checkpointFailure
  }

  /** Open or close the notification centre side sheet. */
  public _setNotificationCentreOpen(open: boolean): void {
    this.notificationCentreStore.setOpen(open)
  }

  /** Mark a single notification read. */
  public _markNotificationRead(id: string): Promise<void> {
    return this.notificationCentreStore.markRead(id)
  }

  /** Mark a single notification unread. */
  public _markNotificationUnread(id: string): Promise<void> {
    return this.notificationCentreStore.markUnread(id)
  }

  /** Delete a single notification. */
  public _deleteNotification(id: string): Promise<void> {
    return this.notificationCentreStore.delete(id)
  }

  /** Set the read state of an explicit notification selection atomically. */
  public _setNotificationsRead(
    ids: ReadonlyArray<string>,
    read: boolean
  ): Promise<void> {
    return this.notificationCentreStore.setReadMany(ids, read)
  }

  /** Delete an explicit notification selection atomically. */
  public _deleteNotifications(ids: ReadonlyArray<string>): Promise<void> {
    return this.notificationCentreStore.deleteMany(ids)
  }

  /** Mark every notification read. */
  public _markAllNotificationsRead(): Promise<void> {
    return this.notificationCentreStore.markAllRead()
  }

  /** Remove every notification. */
  public _clearAllNotifications(): Promise<void> {
    return this.notificationCentreStore.clearAll()
  }

  /** Load a page of notification history commits. */
  public getNotificationHistory(
    skip?: number,
    limit?: number
  ): Promise<IProfileHistoryPage> {
    return this.notificationCentreStore.getHistory(skip, limit)
  }

  /** Load the paths changed by a notification-history commit. */
  public getNotificationHistoryFiles(
    sha: string
  ): Promise<ReadonlyArray<string>> {
    return this.notificationCentreStore.getHistoryFiles(sha)
  }

  /** Load a unified notification-history diff, optionally narrowed to a file. */
  public getNotificationHistoryDiff(
    sha: string,
    file?: string
  ): Promise<string> {
    return this.notificationCentreStore.getHistoryDiff(sha, file)
  }

  /** Undo the latest notification change and re-read the log from disk. */
  public undoLastNotificationChange(): Promise<void> {
    return this.notificationCentreStore.undoLastChange()
  }

  /** Redo the latest notification undo and re-read the log from disk. */
  public redoLastNotificationChange(): Promise<void> {
    return this.notificationCentreStore.redoLastChange()
  }

  /** Restore the notification log to a prior commit and re-read from disk. */
  public restoreNotificationsTo(sha: string): Promise<void> {
    return this.notificationCentreStore.restoreTo(sha)
  }

  // --- Notification automations ----------------------------------------------

  /**
   * The current automation rules. Every rule loads disarmed (enabled: false);
   * arming is a deliberate per-session `_setNotificationAutomationRuleEnabled`
   * call (see NotificationAutomationStore for the untrusted-on-load rationale).
   */
  public getNotificationAutomationRules(): Promise<
    ReadonlyArray<INotificationAutomationRule>
  > {
    return this.notificationAutomationStore.getRules()
  }

  /** Create or replace an automation rule. */
  public _saveNotificationAutomationRule(
    rule: INotificationAutomationRule
  ): Promise<void> {
    return this.notificationAutomationStore.saveRule(rule)
  }

  /** Remove an automation rule. */
  public _removeNotificationAutomationRule(id: string): Promise<void> {
    return this.notificationAutomationStore.removeRule(id)
  }

  /** Arm or disarm an automation rule for the current session. */
  public _setNotificationAutomationRuleEnabled(
    id: string,
    enabled: boolean
  ): Promise<void> {
    return this.notificationAutomationStore.setRuleEnabled(id, enabled)
  }

  /** Load a page of automation-history commits. */
  public getNotificationAutomationHistory(
    skip?: number,
    limit?: number
  ): Promise<IProfileHistoryPage> {
    return this.notificationAutomationStore.getHistory(skip, limit)
  }

  /** Undo the latest automation change and re-read the rules from disk. */
  public undoLastNotificationAutomationChange(): Promise<void> {
    return this.notificationAutomationStore.undoLastChange()
  }

  /** Redo the latest automation undo and re-read the rules from disk. */
  public redoLastNotificationAutomationChange(): Promise<void> {
    return this.notificationAutomationStore.redoLastChange()
  }

  /** Restore the automation rules to a prior commit and re-read from disk. */
  public restoreNotificationAutomationsTo(sha: string): Promise<void> {
    return this.notificationAutomationStore.restoreTo(sha)
  }

  /**
   * Evaluate the armed rules against a freshly inserted notification and run the
   * matching actions in the main process. Never throws into the post path
   * (mirrors the automation scheduler discipline): every failure is logged and,
   * where possible, surfaced as a receipt notification.
   *
   * The loop guard lives in {@link evaluateNotificationAutomations}, which
   * returns nothing for an automation receipt, so a run can never trigger on the
   * `info` notification a previous run posted.
   */
  private runNotificationAutomations(entry: INotificationEntry): void {
    this.notificationAutomationStore
      .getRules()
      .then(async rules => {
        const matches = evaluateNotificationAutomations(rules, entry)
        for (const rule of matches) {
          // Re-check the armed flag at fire time; rules can be disarmed between
          // load and dispatch.
          if (!rule.enabled) {
            continue
          }
          await this.runNotificationAutomation(rule, entry)
        }
      })
      .catch(err =>
        log.error('Failed to evaluate notification automations', err)
      )
  }

  private async runNotificationAutomation(
    rule: INotificationAutomationRule,
    entry: INotificationEntry
  ): Promise<void> {
    try {
      if (rule.action.type === 'webhook') {
        const result = await runNotificationAutomationWebhook({ rule, entry })
        this.postAutomationReceipt(
          rule,
          result.ok
            ? `Webhook responded ${result.status ?? ''}`.trim()
            : `Webhook failed: ${result.reason ?? `status ${result.status}`}`
        )
      } else {
        const result = await runNotificationAutomationCommand({ rule, entry })
        this.postAutomationReceipt(
          rule,
          result.ok
            ? `Command exited ${result.code ?? 0}`
            : `Command failed: ${result.reason ?? `exit ${result.code}`}`
        )
      }
    } catch (err) {
      log.error(`Notification automation "${rule.name}" failed to run`, err)
      this.postAutomationReceipt(
        rule,
        `Could not run: ${err instanceof Error ? err.message : String(err)}`
      )
    }
  }

  /**
   * Record what an automation did as an `info` notification. The
   * {@link NotificationAutomationReceiptPrefix} title marks it as a receipt so
   * the evaluator skips it and never fires an automation on it.
   */
  private postAutomationReceipt(
    rule: INotificationAutomationRule,
    body: string
  ): void {
    this.postNotification({
      kind: 'info',
      title: `${NotificationAutomationReceiptPrefix}${rule.name}`,
      body,
    })
  }

  /** Load a page of log-history commits. */
  public getLogHistory(
    skip?: number,
    limit?: number
  ): Promise<IProfileHistoryPage> {
    return this.logStore.getHistory(skip, limit)
  }

  /** Load the paths changed by a log-history commit. */
  public getLogHistoryFiles(sha: string): Promise<ReadonlyArray<string>> {
    return this.logStore.getHistoryFiles(sha)
  }

  /** Load a unified log-history diff, optionally narrowed to a file. */
  public getLogHistoryDiff(sha: string, file?: string): Promise<string> {
    return this.logStore.getHistoryDiff(sha, file)
  }

  /** Undo the latest log change and re-read the log from disk. */
  public undoLastLogChange(): Promise<void> {
    return this.logStore.undoLastChange()
  }

  /** Redo the latest log undo and re-read the log from disk. */
  public redoLastLogChange(): Promise<void> {
    return this.logStore.redoLastChange()
  }

  /** Restore the log file to a prior commit and re-read from disk. */
  public restoreLogsTo(sha: string): Promise<void> {
    return this.logStore.restoreTo(sha)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _changeRepositoryAlias(
    repository: Repository,
    newAlias: string | null
  ): Promise<void> {
    return this.repositoriesStore.updateRepositoryAlias(repository, newAlias)
  }

  public async _changeRepositoryGroupName(
    repository: Repository,
    newGroupName: string | null
  ): Promise<void> {
    return this.repositoriesStore.updateRepositoryGroupName(
      [repository],
      newGroupName
    )
  }

  public async _updateRepositoryDefaultBranch(
    repository: Repository,
    defaultBranch: string | null
  ): Promise<void> {
    const updated = await this.repositoriesStore.updateRepositoryDefaultBranch(
      repository,
      defaultBranch
    )
    await this._refreshRepository(updated)
  }

  public async _updateRepositoryEditorOverride(
    repository: Repository,
    editorOverride: import('../../models/editor-override').EditorOverride | null
  ): Promise<void> {
    await this.repositoriesStore.updateRepositoryEditorOverride(
      repository,
      editorOverride
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _renameBranch(
    repository: Repository,
    branch: Branch,
    newName: string
  ): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    await gitStore.performFailableOperation(async () => {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        renameBranch(repository, branch, newName)
      )

      const stashEntries = gitStore.desktopStashEntries.get(branch.name) ?? []

      for (const stashEntry of stashEntries) {
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          moveStashEntry(repository, stashEntry, newName)
        )
      }
    })

    return this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _deleteBranch(
    repository: Repository,
    branch: Branch,
    includeUpstream?: boolean,
    toCheckout?: Branch | null,
    expectedSha?: string
  ): Promise<boolean> {
    return this.withRefreshedGitHubRepository(repository, async repository => {
      const gitStore = this.gitStoreCache.get(repository)

      // If solely a remote branch, there is no need to checkout a branch.
      if (branch.type === BranchType.Remote) {
        const { remoteName, tip, nameWithoutRemote } = branch
        if (remoteName === null) {
          // This is based on the branches ref. It should not be null for a
          // remote branch
          throw new Error(
            `Could not determine remote name from: ${branch.ref}.`
          )
        }

        const remote =
          gitStore.remotes.find(r => r.name === remoteName) ??
          (await getRemoteURL(repository, remoteName)
            .then(url => (url ? { name: remoteName, url } : undefined))
            .catch(e => log.debug(`Could not get remote URL`, e)))

        if (remote === undefined) {
          throw new Error(`Could not determine remote url from: ${branch.ref}.`)
        }

        const deleted = await gitStore.performFailableOperation(() =>
          this.withTemporaryRepositoryMutationGuard(repository, () =>
            deleteRemoteBranch(
              repository,
              remote,
              nameWithoutRemote,
              expectedSha
            )
          )
        )

        if (deleted !== true) {
          return false
        }

        // We log the remote branch's sha so that the user can recover it.
        log.info(
          `Deleted branch ${branch.upstreamWithoutRemote} (was ${tip.sha})`
        )

        await this._refreshRepository(repository)
        return true
      }

      if (expectedSha !== undefined) {
        await this._refreshRepository(repository)
        const refreshedState = this.repositoryStateCache.get(repository)
        const refreshedTip = refreshedState.branchesState.tip
        if (
          (refreshedTip.kind === TipState.Valid &&
            refreshedTip.branch.name === branch.name) ||
          refreshedState.branchesState.defaultBranch?.name === branch.name
        ) {
          this.postNotification({
            kind: 'app-error',
            title: 'Branch kept',
            body: `The reviewed branch ${branch.name} is current or default and was not deleted.`,
            repositoryId: repository.id,
          })
          return false
        }
      }

      // If a local branch, user may have the branch to delete checked out and
      // we need to switch to a different branch (default or recent).
      const branchToCheckout =
        toCheckout ?? this.getBranchToCheckoutAfterDelete(branch, repository)

      if (branchToCheckout !== null) {
        const checkedOut = await gitStore.performFailableOperation(() =>
          this.withTemporaryRepositoryMutationGuard(repository, () =>
            checkoutBranch(repository, branchToCheckout, gitStore.currentRemote)
          )
        )
        if (checkedOut !== true) {
          return false
        }
      }

      const deleted = await gitStore.performFailableOperation(() => {
        return this.withTemporaryRepositoryMutationGuard(repository, () =>
          this.deleteLocalBranchAndUpstreamBranch(
            repository,
            branch,
            includeUpstream,
            expectedSha
          )
        )
      })
      if (deleted !== true) {
        return false
      }

      await this._refreshRepository(repository)
      return true
    })
  }

  /** Delete only exact reviewed local branch tips, never current/default. */
  public async _deleteReviewedBranches(
    repository: Repository,
    reviewedBranches: ReadonlyArray<IReviewedBranchDeletion>,
    onBranchDeleted?: (
      completed: number,
      total: number,
      result: IReviewedBranchDeletionResult
    ) => void
  ): Promise<ReadonlyArray<IReviewedBranchDeletionResult>> {
    await this._refreshRepository(repository)
    const state = this.repositoryStateCache.get(repository).branchesState
    const protectedNames = new Set<string>()
    if (state.tip.kind === TipState.Valid) {
      protectedNames.add(state.tip.branch.name)
    }
    if (state.defaultBranch !== null) {
      protectedNames.add(state.defaultBranch.name)
    }
    if (reviewedBranches.some(branch => protectedNames.has(branch.name))) {
      throw new Error(
        'The current and default branches cannot be bulk deleted.'
      )
    }

    try {
      return await this.withTemporaryRepositoryMutationGuard(repository, () =>
        deleteReviewedLocalBranches(
          repository,
          reviewedBranches,
          onBranchDeleted
        )
      )
    } finally {
      await this._refreshRepository(repository)
    }
  }

  /**
   * Deletes the local branch. If the parameter `includeUpstream` is true, the
   * upstream branch will be deleted also.
   */
  private async deleteLocalBranchAndUpstreamBranch(
    repository: Repository,
    branch: Branch,
    includeUpstream?: boolean,
    expectedSha?: string
  ): Promise<true> {
    let expectedUpstreamSha: string | undefined
    if (
      includeUpstream === true &&
      branch.upstreamRemoteName !== null &&
      branch.upstreamWithoutRemote !== null
    ) {
      const remoteTrackingRef = `refs/remotes/${branch.upstreamRemoteName}/${branch.upstreamWithoutRemote}`
      const [remoteTrackingBranch] = await getBranches(
        repository,
        remoteTrackingRef
      )
      expectedUpstreamSha = remoteTrackingBranch?.tip.sha
      if (expectedSha !== undefined && expectedUpstreamSha === undefined) {
        throw new Error('The upstream branch tip could not be verified.')
      }
    }

    if (expectedSha === undefined) {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        deleteLocalBranch(repository, branch.name)
      )
    } else {
      const [result] = await deleteReviewedLocalBranches(repository, [
        { name: branch.name, expectedSha },
      ])
      if (result?.status !== 'deleted') {
        throw new Error(
          result?.detail ?? 'The reviewed branch tip could not be deleted.'
        )
      }
    }

    if (
      includeUpstream === true &&
      branch.upstreamRemoteName !== null &&
      branch.upstreamWithoutRemote !== null
    ) {
      const gitStore = this.gitStoreCache.get(repository)
      const remoteName = branch.upstreamRemoteName
      const upstreamWithoutRemote = branch.upstreamWithoutRemote

      const remote =
        gitStore.remotes.find(r => r.name === remoteName) ??
        (await getRemoteURL(repository, remoteName)
          .then(url => (url ? { name: remoteName, url } : undefined))
          .catch(e => log.debug(`Could not get remote URL`, e)))

      if (!remote) {
        throw new Error(`Could not determine remote url from: ${branch.ref}.`)
      }

      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        deleteRemoteBranch(
          repository,
          remote,
          upstreamWithoutRemote,
          expectedUpstreamSha
        )
      )
    }
    return true
  }

  private getBranchToCheckoutAfterDelete(
    branchToDelete: Branch,
    repository: Repository
  ): Branch | null {
    const { branchesState } = this.repositoryStateCache.get(repository)
    const tip = branchesState.tip
    const currentBranch = tip.kind === TipState.Valid ? tip.branch : null
    // if current branch is not the branch being deleted, no need to switch
    // branches
    if (currentBranch !== null && branchToDelete.name !== currentBranch.name) {
      return null
    }

    // If the default branch is null, use the most recent branch excluding the branch
    // the branch to delete as the branch to checkout.
    const branchToCheckout =
      branchesState.defaultBranch ??
      branchesState.recentBranches.find(x => x.name !== branchToDelete.name)

    if (branchToCheckout === undefined) {
      throw new Error(
        `It's not possible to delete the only existing branch in a repository.`
      )
    }

    return branchToCheckout
  }

  private updatePushPullFetchProgress(
    repository: Repository,
    pushPullFetchProgress: Progress | null
  ) {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }

    const previous = this.repositoryStateCache.get(repository)
    const startedAt = previous.pushPullFetchProgress?.startedAt
    const now = Date.now()
    const safeStartedAt =
      typeof startedAt === 'number' &&
      Number.isFinite(startedAt) &&
      startedAt >= 0
        ? startedAt
        : Number.isFinite(now) && now >= 0
        ? now
        : 0
    const progress =
      pushPullFetchProgress === null
        ? null
        : { ...pushPullFetchProgress, startedAt: safeStartedAt }

    this.repositoryStateCache.update(repository, () => ({
      pushPullFetchProgress: progress,
    }))
    if (this.selectedRepository === repository) {
      this.emitUpdate()
    }
  }

  public async _push(
    repository: Repository,
    options?: PushOptions
  ): Promise<void> {
    return this.withCanonicalRemoteForNetwork(repository, false, repository =>
      this.performPush(repository, options)
    )
  }

  private getBranchToPush(
    repository: Repository,
    options?: PushOptions
  ): Branch | undefined {
    if (options?.branch !== undefined) {
      return options?.branch
    }

    const state = this.repositoryStateCache.get(repository)

    const { tip } = state.branchesState

    if (tip.kind === TipState.Unborn) {
      throw new Error('The current branch is unborn.')
    }

    if (tip.kind === TipState.Detached) {
      throw new Error('The current repository is in a detached HEAD state.')
    }

    if (tip.kind === TipState.Valid) {
      return tip.branch
    }

    return
  }

  /**
   * Repair local-only history created by older app versions before the normal
   * push. Safe commits are pushed one at a time; an individually oversized
   * commit is rebuilt only from a clean, linear, local-only range with a CAS
   * backup. For an unconfigured first publication it resolves and proves the
   * exact target branch, rebuilding from an unborn branch only when that
   * remote ref is absent. The Git-backed helper cannot represent a force push
   * and proves each remote tip before it permits the next commit.
   */
  private async handleLegacyLocalCommitPushBatching(
    repository: Repository,
    remote: IRemote,
    accountKey: string | undefined,
    options?: PushOptions,
    flushExistingBeforeNewCommit: boolean = false,
    commitGateAlreadyHeld: boolean = false
  ): Promise<void> {
    if (!commitGateAlreadyHeld) {
      if (!this.canRunLegacyLocalCommitPushBatching(repository)) {
        // The legacy rewriter temporarily resets and rebuilds local commits. A
        // temporary submodule must keep its independent history untouched, and
        // a restore owns changing working-tree bytes until it settles. Neither
        // condition blocks the ordinary immutable-ref Git push that follows.
        return
      }
      const acquired = await this.withIsCommitting(repository, async () => {
        await this.handleLegacyLocalCommitPushBatching(
          repository,
          remote,
          accountKey,
          options,
          flushExistingBeforeNewCommit,
          true
        )
        return true
      })
      if (!acquired) {
        // Another commit or a newly queued restore won the gate. Batching is
        // optional preparation, so the caller still performs its ordinary push
        // without resetting or rebuilding local history.
        return
      }
      return
    }

    // Do not sample materialize ownership again after the commit gate has been
    // acquired. A restore that queues now deliberately registers an owner
    // immediately, but it waits on this gate; treating that queued owner as an
    // active conflict would skip safe batching forever.
    if (isSubmoduleRepository(repository)) {
      // The legacy rewriter temporarily resets and rebuilds local commits. A
      // temporary submodule must keep its independent history untouched even
      // when a stale caller incorrectly claims to hold the outer commit gate.
      return
    }
    if (options?.forceWithLease || options?.branch !== undefined) {
      return
    }

    // The pending path was already object-proven and its older local history
    // was flushed before commit. Re-entering the legacy rewriter here could
    // move the exact checkpointed branch while its push is in progress.
    if ((await readPendingCommitPushBatchState(repository)) !== null) {
      return
    }

    const state = this.repositoryStateCache.get(repository)
    const tip = state.branchesState.tip
    if (tip.kind !== TipState.Valid) {
      return
    }

    const remoteBranchName = tip.branch.upstreamWithoutRemote ?? tip.branch.name

    const session = this.createLegacyLocalCommitBatchingGitSession(repository, {
      remote,
      remoteBranchRef: `refs/heads/${remoteBranchName}`,
      accountKey,
      isBackgroundTask: options?.isBackgroundTask,
      hookOptions: {
        onHookProgress: options?.onHookProgress,
        onHookFailure: options?.onHookFailure,
        onTerminalOutputAvailable: options?.onTerminalOutputAvailable,
      },
      skipPushHooks: options?.isBackgroundTask === true,
    })
    // Preparation is read-only: it inspects the local-only range and plans a
    // rewrite. When the adapter refuses — a merge commit makes the range
    // non-linear, a bound is exceeded, the remote cannot be read — there is
    // simply nothing to batch, and the ordinary push that follows is the
    // correct outcome. Absorbing the refusal here is safe precisely because
    // it is raised before any mutation; a failure once rewriting has begun
    // still propagates, so a half-rewritten history is never pushed blindly.
    let prepared: ILocalCommitBatchingGitPreparation
    try {
      prepared = await session.prepare((_paths, index, total) =>
        t('push.commitBatch.message', {
          current: String(index + 1),
          total: String(total),
        })
      )
    } catch (error) {
      if (error instanceof LocalCommitBatchingGitError) {
        log.info(
          `Local-commit push batching does not apply (${error.code}): ${error.message}`
        )
        return
      }
      throw error
    }
    const result = await handleLocalCommitPushBatching(
      prepared.inspection,
      session.operations,
      prepared.rewritePlan,
      AutomaticCommitPushBatchByteLimit,
      flushExistingBeforeNewCommit
    )
    if (result.status === 'completed') {
      this.postNotification({
        kind: 'info',
        title: t('push.commitBatch.completedTitle'),
        body: t(
          result.mode === 'rewritten-commits'
            ? 'push.commitBatch.rewrittenBody'
            : 'push.commitBatch.existingBody',
          { count: String(result.batchesPushed) }
        ),
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
    }
  }

  /**
   * The pre-push legacy batch rewriter is optional preparation, not the push
   * itself. Keep it out of temporary submodules and any checkout whose Cheap
   * LFS clone/restore queue owns file bytes; ordinary repositories with no
   * owner retain the existing batching path.
   */
  private canRunLegacyLocalCommitPushBatching(repository: Repository): boolean {
    if (isSubmoduleRepository(repository)) {
      return false
    }
    const owners = this.cheapLfsMaterializeOwners?.get(
      cheapLfsMaterializeRepositoryKey(repository)
    )
    return owners === undefined || owners.size === 0
  }

  private async performPush(
    repository: Repository,
    options?: PushOptions
  ): Promise<void> {
    const state = this.repositoryStateCache.get(repository)
    const { remote } = state
    if (remote === null) {
      this._showPopup({
        type: PopupType.PublishRepository,
        repository,
      })

      return
    }

    return this.withPushPullFetch(repository, async () => {
      const branch = this.getBranchToPush(repository, options)

      if (branch === undefined) {
        return
      }

      const remoteName = branch.upstreamRemoteName || remote.name
      const pushedBranchName = branch.upstreamWithoutRemote ?? branch.name

      const pushTitle = `Pushing to ${remoteName}`

      // Emit an initial progress even before our push begins
      // since we're doing some work to get remotes up front.
      this.updatePushPullFetchProgress(repository, {
        kind: 'push',
        title: pushTitle,
        value: 0,
        remote: remoteName,
        branch: branch.name,
      })

      // Let's say that a push takes roughly twice as long as a fetch,
      // this is of course highly inaccurate.
      let pushWeight = 2.5
      let fetchWeight = 1

      // Let's leave 10% at the end for refreshing
      const refreshWeight = 0.1

      // Scale pull and fetch weights to be between 0 and 0.9.
      const scale = (1 / (pushWeight + fetchWeight)) * (1 - refreshWeight)

      pushWeight *= scale
      fetchWeight *= scale

      const retryAction: RetryAction = {
        type: RetryActionType.Push,
        repository,
      }

      // This is most likely not necessary and is only here out of
      // an abundance of caution. We're introducing support for
      // automatically configuring Git proxies based on system
      // proxy settings and therefore need to pass along the remote
      // url to functions such as push, pull, fetch etc.
      //
      // Prior to this we relied primarily on the `branch.remote`
      // property and used the `remote.name` as a fallback in case the
      // branch object didn't have a remote name (i.e. if it's not
      // published yet).
      //
      // The remote.name is derived from the current tip first and falls
      // back to using the defaultRemote if the current tip isn't valid
      // or if the current branch isn't published. There's however no
      // guarantee that they'll be refreshed at the exact same time so
      // there's a theoretical possibility that `branch.remote` and
      // `remote.name` could be out of sync. I have no reason to suspect
      // that's the case and if it is then we already have problems as
      // the `fetchRemotes` call after the push already relies on the
      // `remote` and not the `branch.remote`. All that said this is
      // a critical path in the app and somehow breaking pushing would
      // be near unforgivable so I'm introducing this `safeRemote`
      // temporarily to ensure that there's no risk of us using an
      // out of sync remote name while still providing envForRemoteOperation
      // with an url to use when resolving proxies.
      //
      // I'm also adding a non fatal exception if this ever happens
      // so that we can confidently remove this safeguard in a future
      // release.
      const safeRemote: IRemote = { name: remoteName, url: remote.url }

      if (safeRemote.name !== remote.name) {
        sendNonFatalException(
          'remoteNameMismatch',
          new Error('The current remote name differs from the branch remote')
        )
      }

      const gitStore = this.gitStoreCache.get(repository)
      const accountKey =
        options?.accountKey ??
        getRepositoryCredentialAccountKey(this.accounts, repository)

      // When a push to an organization (or otherwise non-personal) GitHub/GHES
      // repository is rejected for authentication reasons, retry it once using
      // the developer's GitHub CLI credentials. The eligibility and gh probe
      // live in `../gh-cli`; the retry mechanism lives in `git/push.ts`. The
      // publish-repository flow pushes through this same `performPush`, so it
      // inherits the fallback for free.
      const gitHubCLIFallback = {
        shouldAttempt: (error: unknown) =>
          shouldRetryPushWithGitHubCLICredentials(error, {
            gitHubRepository: repository.gitHubRepository,
            account: getAccountForRepository(this.accounts, repository),
            remoteUrl: safeRemote.url,
          }),
        onSuccess: () =>
          this.postNotification({
            kind: 'info',
            title: t('push.ghCliFallbackSuccessTitle'),
            body: t('push.ghCliFallbackSuccessBody', { remote: remoteName }),
            repositoryId: repository.id,
            action: {
              kind: 'open-repository' as const,
              repositoryId: repository.id,
            },
          }),
        onFailure: (originalError: unknown) =>
          log.warn(
            'GitHub CLI credential push fallback also failed; surfacing the original push failure.',
            originalError instanceof Error ? originalError : undefined
          ),
      }

      await gitStore.performFailableOperation(
        async () => {
          let aborted = false
          const operationOptions: PushOptions = {
            onHookFailure: this.onHookFailure(() => (aborted = true)),
            ...options,
            accountKey,
            gitHubCLIFallback,
          }
          await this.withTemporaryRepositoryMutationGuard(
            repository,
            async () => {
              // A crash can leave the immutable pre-commit intent one step
              // before its pending ref. Recover it before any mutable branch
              // push, then publish and prove that exact SHA first. Only after
              // checkpoint cleanup may later local commits enter the legacy
              // size inspection/batching path.
              await this.resolvePendingCommitPushBeforeManualPush(
                repository,
                accountKey,
                operationOptions
              )
              await this.handleLegacyLocalCommitPushBatching(
                repository,
                safeRemote,
                accountKey,
                operationOptions
              )
              await pushRepo(
                repository,
                safeRemote,
                branch.name,
                branch.upstreamWithoutRemote,
                gitStore.tagsToPush,
                operationOptions,
                progress => {
                  this.updatePushPullFetchProgress(repository, {
                    ...progress,
                    title: pushTitle,
                    value: pushWeight * progress.value,
                  })
                }
              )
            }
          ).catch(err => (aborted ? undefined : Promise.reject(err)))

          if (aborted) {
            return
          }

          gitStore.clearTagsToPush()

          await this.withTemporaryRepositoryMutationGuard(repository, () =>
            gitStore.fetchRemotes(
              [safeRemote],
              false,
              fetchProgress => {
                this.updatePushPullFetchProgress(repository, {
                  ...fetchProgress,
                  value: pushWeight + fetchProgress.value * fetchWeight,
                })
              },
              accountKey
            )
          )

          const refreshTitle = __DARWIN__
            ? 'Refreshing Repository'
            : 'Refreshing repository'
          const refreshStartProgress = pushWeight + fetchWeight

          this.updatePushPullFetchProgress(repository, {
            kind: 'generic',
            title: refreshTitle,
            description: 'Fast-forwarding branches',
            value: refreshStartProgress,
          })

          await this.fastForwardBranches(repository)

          this.updatePushPullFetchProgress(repository, {
            kind: 'generic',
            title: refreshTitle,
            value: refreshStartProgress + refreshWeight * 0.5,
          })

          // manually refresh branch protections after the push, to ensure
          // any new branch will immediately report as protected
          await this.refreshBranchProtectionState(repository)

          await this._refreshRepository(repository)

          await this.deployDockerAfterPush(
            repository,
            remoteName,
            pushedBranchName
          )
        },
        { retryAction }
      )

      this.updatePushPullFetchProgress(repository, null)

      this.updateMenuLabelsForSelectedRepository()

      // Note that we're using `getAccountForRepository` here instead
      // of the `account` instance we've got and that's because recordPush
      // needs to be able to differentiate between a GHES account and a
      // generic account and it can't do that only based on the endpoint.
      this.statsStore.recordPush(
        getAccountForRepository(this.accounts, repository),
        options
      )

      // Distinct "pushed" cue, gated by the optional audio system.
      this.emitGitAudioCue('push')
    })
  }

  /**
   * Run only explicitly enabled Docker deployments whose saved SSH checkout
   * follows the remote that was just pushed. A deployment failure is reported
   * independently and never rewrites a successful Git push as a push failure.
   */
  private async deployDockerAfterPush(
    repository: Repository,
    remoteName: string,
    branchName: string,
    isBackgroundTask: boolean = false
  ): Promise<void> {
    const deployments = loadSSHDockerDeploymentsForPush(
      repository.path,
      remoteName
    )
    let pushedRemoteUrl: string | null = null
    let remoteUrlError: Error | null = null

    if (deployments.length > 0) {
      try {
        pushedRemoteUrl = await getRemotePushURL(repository, remoteName)
        if (pushedRemoteUrl === null) {
          remoteUrlError = new Error(
            'The pushed remote URL could not be resolved for deployment.'
          )
        }
      } catch {
        remoteUrlError = new Error(
          'The pushed remote URL could not be resolved for deployment.'
        )
      }
    }

    for (const deployment of deployments) {
      this.updatePushPullFetchProgress(repository, {
        kind: 'generic',
        title: `Deploying Docker to ${deployment.label}`,
        description: `Fast-forwarding ${branchName} over SSH`,
        value: 1,
      })

      try {
        if (remoteUrlError !== null || pushedRemoteUrl === null) {
          throw (
            remoteUrlError ??
            new Error(
              'The pushed remote URL could not be resolved for deployment.'
            )
          )
        }
        await runSSHWorkingCopyAction(
          repository.path,
          deployment,
          'deploy',
          pushedRemoteUrl,
          undefined,
          branchName,
          isBackgroundTask
        )
        this.postNotification({
          kind: 'info',
          title: 'Docker deployment complete',
          body: `${repository.name} deployed to ${deployment.label} after pushing ${branchName}.`,
          repositoryId: repository.id,
          action: { kind: 'open-repository', repositoryId: repository.id },
        })
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'SSH deployment failed.'
        log.error(
          `Docker deployment to ${deployment.label} failed after push`,
          new Error(message)
        )
        this.postNotification({
          kind: 'app-error',
          title: 'Docker deployment failed',
          body: `${deployment.label}: ${message.slice(0, 600)}`,
          repositoryId: repository.id,
          action: { kind: 'open-repository', repositoryId: repository.id },
        })
      }
    }
  }

  /**
   * Run one controlled repack after a large batched commit-and-push sequence.
   * The batched commits and pushes suppressed auto-gc/auto-maintenance so no
   * repack stalled them mid-flight; this reclaims the loose objects they left
   * behind in a single pass. It is best-effort: the batches are already
   * committed and pushed, so a repack failure must never fail the operation.
   */
  private async repackAfterBatchedCommit(
    repository: Repository
  ): Promise<void> {
    try {
      await git(
        [...AutomaticCommitPushBatchGitMaintenanceArgs, 'repack', '-d'],
        repository.path,
        'repackAfterBatchedCommit',
        { successExitCodes: new Set([0, 1, 128]) }
      )
    } catch (error) {
      log.warn(
        'Post-batch repack failed; leaving loose objects in place',
        error
      )
    }
  }

  private async withIsCommitting(
    repository: Repository,
    fn: () => Promise<boolean>
  ): Promise<boolean> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      throw new Error(
        'The temporary submodule workspace is no longer selected.'
      )
    }
    const state = this.repositoryStateCache.get(repository)
    // ensure the user doesn't try and commit again
    if (state.isCommitting) {
      return false
    }
    // Re-check at the last synchronous boundary before the commit owns the
    // worktree. A restore can enqueue while commit preparation awaits Git or a
    // remote; owners register at enqueue time, so none can slip through this
    // second check.
    if (this.blockCommitDuringCheapLfsMaterialize(repository)) {
      return false
    }

    const materializeKey = cheapLfsMaterializeRepositoryKey(repository)
    let releaseCommitGate: () => void = () => undefined
    const commitGate = new Promise<void>(resolve => {
      releaseCommitGate = resolve
    })
    // A few focused store tests construct an AppStore prototype without
    // invoking its heavyweight constructor. Lazily recover the map there;
    // production instances always take the initialized field above.
    const commitGates =
      this.cheapLfsCommitGates ??
      (this.cheapLfsCommitGates = new Map<string, Promise<void>>())
    commitGates.set(materializeKey, commitGate)

    try {
      this.repositoryStateCache.update(repository, () => ({
        isCommitting: true,
        commitOperationPhase: { kind: 'preparing' },
        hookProgress: null,
        subscribeToCommitOutput: null,
      }))
      this.emitUpdate()
      return await fn()
    } finally {
      if (commitGates.get(materializeKey) === commitGate) {
        commitGates.delete(materializeKey)
      }
      releaseCommitGate()
      if (this.isTemporaryRepositoryActive(repository)) {
        this.repositoryStateCache.update(repository, () => ({
          isCommitting: false,
          commitOperationPhase: null,
          hookProgress: null,
          subscribeToCommitOutput: null,
        }))
        this.emitUpdate()
      }
    }
  }

  /**
   * Refuse a commit while any automatic clone hydration, single-file restore,
   * or Materialize-all request owns (or is queued for) this checkout.
   *
   * The notice is persistent, deduplicated, and non-modal: no Git mutation has
   * started, and the user can retry as soon as the existing progress finishes.
   */
  private blockCommitDuringCheapLfsMaterialize(
    repository: Repository
  ): boolean {
    const key = cheapLfsMaterializeRepositoryKey(repository)
    const owners = this.cheapLfsMaterializeOwners?.get(key)
    if (owners === undefined || owners.size === 0) {
      return false
    }
    this.postPersistentErrorNotice(
      t('cheapLfs.commitBlocked.restoreTitle'),
      t('cheapLfs.commitBlocked.restoreBody', { name: repository.name }),
      `cheap-lfs-commit-blocked-restore:${repository.id}`,
      repository.id
    )
    return true
  }

  private async withIsGeneratingCommitMessage(
    repository: Repository,
    fn: (signal: AbortSignal) => Promise<boolean>
  ): Promise<boolean> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      throw new Error(
        'The temporary submodule workspace is no longer selected.'
      )
    }
    const state = this.repositoryStateCache.get(repository)
    // ensure the user doesn't try and commit again
    if (state.isGeneratingCommitMessage) {
      return false
    }

    const abortController = new AbortController()

    this.repositoryStateCache.update(repository, () => ({
      isGeneratingCommitMessage: true,
      commitMessageGenerationAbortController: abortController,
    }))
    this.emitUpdate()

    try {
      return await fn(abortController.signal)
    } finally {
      if (this.isTemporaryRepositoryActive(repository)) {
        const currentState = this.repositoryStateCache.get(repository)
        if (
          currentState.commitMessageGenerationAbortController ===
          abortController
        ) {
          this.repositoryStateCache.update(repository, () => ({
            isGeneratingCommitMessage: false,
            commitMessageGenerationAbortController: null,
          }))
          this.emitUpdate()
        }
      }
    }
  }

  private async withPushPullFetch(
    repository: Repository,
    fn: () => Promise<void>
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      throw new Error(
        'The temporary submodule workspace is no longer selected.'
      )
    }
    const state = this.repositoryStateCache.get(repository)
    // Don't allow concurrent network operations.
    if (state.isPushPullFetchInProgress) {
      return
    }

    this.repositoryStateCache.update(repository, () => ({
      isPushPullFetchInProgress: true,
    }))
    this.emitUpdate()

    try {
      await this.withTemporaryRepositoryMutationGuard(repository, fn)
    } finally {
      if (this.isTemporaryRepositoryActive(repository)) {
        this.repositoryStateCache.update(repository, () => ({
          isPushPullFetchInProgress: false,
        }))
        this.emitUpdate()
      }
    }
  }

  /**
   * Play the optional audio cue for a completed git operation (push/pull/fetch).
   * Best-effort and fully gated by the audio system's own settings/throttle —
   * it stays silent unless the user has opted in. Never throws into a git path.
   */
  private emitGitAudioCue(operation: GitAudioOperation): void {
    try {
      getAudioCueStore().handleGitOperation(operation)
    } catch {
      // Audio is best-effort and must never break a push/pull/fetch.
    }
  }

  public async _fetchRepositoryShallowHistory(
    repository: Repository,
    request: IRepositoryShallowHistoryFetchRequest,
    signal?: AbortSignal
  ): Promise<{ readonly usedFallbackAccount: boolean }> {
    if (signal?.aborted) {
      throw new Error('History fetch cancelled.')
    }
    if (this.repositoryStateCache.get(repository).isPushPullFetchInProgress) {
      throw new Error('Another network operation is already in progress.')
    }

    let result: { readonly usedFallbackAccount: boolean } | undefined
    await this.withPushPullFetch(repository, async () => {
      const remotes = await getRemotes(repository)
      const remote = remotes.find(
        candidate => candidate.name === request.remote
      )
      if (remote === undefined) {
        throw new Error('The selected fetch remote changed after review.')
      }

      result = await fetchShallowHistoryWithAccountFallback(
        remote.url,
        this.accounts,
        repository.accountKey,
        accountKey =>
          this.withTemporaryRepositoryMutationGuard(repository, () =>
            fetchRepositoryShallowHistory(repository, remote, request, {
              accountKey,
              signal,
            })
          )
      )
    })

    if (result === undefined) {
      throw new Error('Another network operation is already in progress.')
    }
    return result
  }

  public async _pull(repository: Repository): Promise<void> {
    return this.withCanonicalRemoteForNetwork(repository, false, repository =>
      this.performPull(repository)
    )
  }

  /**
   * Judge a failed pull and, when it really was a deleted upstream, open the
   * recovery decision for it. Returns whether the offer was made.
   *
   * The structured Git failure only nominates the repository. The remote is
   * then asked directly whether it still advertises the branch, so a network,
   * credential, conflict, or dirty-worktree failure — and a remote that never
   * answers — keeps the ordinary Git error surface instead.
   */
  public async _maybeOfferPullBranchDeletedRecovery(
    repository: Repository,
    signals: IFailedPullSignals
  ): Promise<boolean> {
    const decision = await this.decidePullBranchDeleted(repository, signals)
    if (decision.kind !== 'offer') {
      log.debug(
        `Deleted-upstream recovery not offered for '${repository.name}': ${decision.reason}`
      )
      return false
    }

    this._showPopup({
      type: PopupType.PullBranchDeleted,
      repository,
      branchName: decision.branchName,
      remoteName: decision.remoteName,
      remoteBranchName: decision.remoteBranchName,
    })
    return true
  }

  private async decidePullBranchDeleted(
    repository: Repository,
    signals: IFailedPullSignals
  ): Promise<PullBranchDeletedDecision> {
    const gitStore = this.gitStoreCache.get(repository)
    const tip = gitStore.tip
    const branch = tip.kind === TipState.Valid ? tip.branch : null
    const defaultBranch =
      this.repositoryStateCache.get(repository).branchesState.defaultBranch
    const remoteName =
      branch?.upstreamRemoteName ?? gitStore.currentRemote?.name ?? null
    const remote =
      remoteName === null
        ? null
        : gitStore.remotes.find(candidate => candidate.name === remoteName) ??
          (gitStore.currentRemote?.name === remoteName
            ? gitStore.currentRemote
            : null)

    const facts: IFailedPullFacts = {
      reportedMissingRemoteRef: signals.reportedMissingRemoteRef,
      isPullOperation: signals.isPullOperation,
      hasRepository: true,
      currentBranchName: branch?.name ?? null,
      isOnDefaultBranch:
        branch !== null &&
        defaultBranch !== null &&
        branch.name === defaultBranch.name,
      remoteName: remote?.name ?? null,
      remoteBranchName: branch?.upstreamWithoutRemote ?? null,
    }

    return decidePullBranchDeletedRecovery(facts, (_, remoteBranchName) =>
      remote === null
        ? Promise.resolve({
            kind: 'indeterminate' as const,
            reason: 'no-remote',
          })
        : probeRemoteBranch(
            repository,
            remote,
            remoteBranchName,
            getRepositoryCredentialAccountKey(this.accounts, repository)
          )
    )
  }

  /** Refresh, then describe what deleted-upstream recovery would actually do. */
  public async _getPullBranchDeletedRecoveryPlan(
    repository: Repository
  ): Promise<IPullBranchDeletedPlan> {
    await this._refreshRepository(repository)
    return (await this.resolvePullBranchDeletedRecovery(repository)).plan
  }

  private async resolvePullBranchDeletedRecovery(repository: Repository) {
    const state = this.repositoryStateCache.get(repository)
    const { branchesState, changesState } = state
    const { tip, defaultBranch } = branchesState
    const staleBranch = tip.kind === TipState.Valid ? tip.branch : null

    let unmergedCommitCount: number | null = null
    if (staleBranch !== null && defaultBranch !== null) {
      if (staleBranch.name === defaultBranch.name) {
        unmergedCommitCount = 0
      } else {
        // `default...stale` counts each side separately. The right-hand count
        // is the work that lives only on the stale branch, which is exactly
        // what deleting that branch would strand.
        const aheadBehind = await getAheadBehind(
          repository,
          revSymmetricDifference(defaultBranch.name, staleBranch.name)
        )
        unmergedCommitCount = aheadBehind?.behind ?? null
      }
    }

    return {
      plan: buildPullBranchDeletedPlan({
        staleBranchName: staleBranch?.name ?? null,
        defaultBranchName: defaultBranch?.name ?? null,
        changedFileCount: changesState.workingDirectory.files.length,
        hasConflicts: changesState.conflictState !== null,
        isNetworkOperationInProgress: state.isPushPullFetchInProgress,
        unmergedCommitCount,
      }),
      defaultBranch,
      staleBranch,
    }
  }

  /**
   * Switch the repository to its resolved default branch and retry the pull,
   * optionally deleting the stale local branch on the way.
   *
   * Every refusal is returned rather than worked around: no default branch is
   * reported instead of guessed, and a dirty or conflicted worktree stops the
   * switch instead of being stashed or discarded. The retried pull's own
   * result is reported as it happened; it is never assumed to have succeeded.
   */
  public async _switchToDefaultBranchAndPull(
    repository: Repository,
    deleteStaleBranch: boolean = false
  ): Promise<PullBranchDeletedRecoveryOutcome> {
    await this._refreshRepository(repository)
    const { plan, defaultBranch, staleBranch } =
      await this.resolvePullBranchDeletedRecovery(repository)

    if (plan.blocker !== null) {
      return { kind: 'blocked', blocker: plan.blocker }
    }
    if (defaultBranch === null) {
      return { kind: 'blocked', blocker: 'no-default-branch' }
    }
    if (staleBranch === null) {
      return { kind: 'blocked', blocker: 'no-current-branch' }
    }

    // The worktree is already known clean, and pinning the strategy keeps a
    // profile configured to always stash from quietly stashing here anyway.
    await this._checkoutBranch(
      repository,
      defaultBranch,
      UncommittedChangesStrategy.AskForConfirmation
    )
    await this._refreshRepository(repository)

    const switchedTip =
      this.repositoryStateCache.get(repository).branchesState.tip
    if (
      switchedTip.kind !== TipState.Valid ||
      switchedTip.branch.name !== defaultBranch.name
    ) {
      return { kind: 'checkout-failed', defaultBranchName: defaultBranch.name }
    }

    let deletedStaleBranch = false
    let deletionSkippedReason: string | null = null
    if (deleteStaleBranch) {
      try {
        // Local only. The upstream is what vanished in the first place, so
        // there is nothing left on the remote to delete.
        await this._deleteBranch(repository, staleBranch, false, defaultBranch)
        deletedStaleBranch = true
      } catch (error) {
        deletionSkippedReason =
          error instanceof Error ? error.message : String(error)
      }
    }

    // `_pull` reports Git failures through GitStore rather than by throwing,
    // so the retry is watched here in order to report what actually happened
    // instead of assuming the second attempt worked.
    let reportedError: Error | null = null
    const errorSubscription = this.gitStoreCache
      .get(repository)
      .onDidError(error => {
        reportedError = reportedError ?? error
      })
    try {
      await this._pull(repository)
    } catch (error) {
      reportedError =
        reportedError ??
        (error instanceof Error ? error : new Error(String(error)))
    } finally {
      errorSubscription.dispose()
    }

    const pullFailure: Error | null = reportedError
    return {
      kind: 'completed',
      defaultBranchName: defaultBranch.name,
      deletedStaleBranch,
      deletionSkippedReason,
      pull: pullFailure === null ? 'succeeded' : 'failed',
      pullError: pullFailure === null ? null : pullFailure.message,
    }
  }

  /** Integrate only the exact upstream object accepted in a pull preview. */
  public async _pullReviewed(
    repository: Repository,
    prepared: IPreparedPullPreview
  ): Promise<void> {
    return this.withCanonicalRemoteForNetwork(repository, false, repository =>
      this.performPull(repository, prepared)
    )
  }

  /** Fetch and build a bounded, non-mutating review of the current pull. */
  public async _preparePullPreview(
    repository: Repository
  ): Promise<IPreparedPullPreview> {
    return this.withCanonicalRemoteForNetwork(
      repository,
      false,
      async repository => {
        // The branch, upstream, and remote are the security boundary for this
        // review. Refresh them before capturing the preflight identity instead
        // of trusting whichever repository state happened to be cached.
        await this._refreshRepository(repository)
        await this.getFreshPullPreviewWorktreeState(repository)

        const gitStore = this.gitStoreCache.get(repository)
        const tip = gitStore.tip
        let result: PullPreviewResult
        let integrationPlan: IPullStrategyPlan | null = null

        // Preflight only the source relationship. The tracking ref itself may not
        // exist until the first fetch, so the full preview must be built afterwards.
        if (tip.kind === TipState.Detached) {
          result = { kind: 'unavailable', reason: 'detached-head' }
        } else if (tip.kind !== TipState.Valid) {
          result = { kind: 'unavailable', reason: 'invalid-state' }
        } else if (tip.branch.upstream === null) {
          result = { kind: 'unavailable', reason: 'no-upstream' }
        } else {
          const upstreamRemoteName = tip.branch.upstreamRemoteName
          const remote =
            upstreamRemoteName === null
              ? undefined
              : gitStore.remotes.find(
                  candidate => candidate.name === upstreamRemoteName
                )
          if (remote === undefined) {
            throw new PullPreviewError('remote-unavailable')
          }

          const preflightCurrentBranchRef = tip.branch.ref
          const preflightCurrentBranchOid = tip.branch.tip.sha
          const preflightUpstreamRef = `refs/remotes/${tip.branch.upstream}`

          if (
            !preflightUpstreamRef.startsWith(`refs/remotes/${remote.name}/`)
          ) {
            throw new PullPreviewError('remote-unavailable')
          }

          try {
            await this.performPullPreviewFetch(repository, remote)
          } catch (error) {
            if (error instanceof PullPreviewError) {
              throw error
            }
            log.error('Failed to fetch the pull preview', error)
            throw new PullPreviewError('fetch-failed')
          }
          result = await getPullPreview(repository, {
            maxIncomingCommits: 25,
            maxChangedFiles: 100,
          })

          // Fetching may race an external checkout/configuration change. Never
          // display a summary for a different branch or upstream than the one
          // whose configured remote was fetched above.
          if (
            result.kind !== 'ready' ||
            result.currentBranchRef !== preflightCurrentBranchRef ||
            result.currentBranchOid !== preflightCurrentBranchOid ||
            result.upstreamRef !== preflightUpstreamRef
          ) {
            throw new PullPreviewError('stale-preview')
          }

          try {
            integrationPlan = await getPullStrategyPlan(
              repository,
              result.currentBranchRef,
              result.ahead,
              result.behind
            )
          } catch (error) {
            if (error instanceof PullStrategyError) {
              throw new PullPreviewError('invalid-config')
            }
            throw error
          }
        }

        // The refresh surface reports ordinary errors through GitStore and can
        // leave its previous cache intact. Gate the review on the exact status
        // object returned by a new disk read so cached "clean" state can never
        // enable a pull after a failed refresh.
        const worktreeState = await this.getFreshPullPreviewWorktreeState(
          repository
        )

        return {
          result,
          integrationPlan,
          worktreeState,
        }
      }
    )
  }

  /** Return only a worktree classification proven by a fresh status read. */
  private async getFreshPullPreviewWorktreeState(
    repository: Repository
  ): Promise<PullPreviewWorktreeState> {
    let status: IStatusResult | null
    try {
      status = await this.loadPullPreviewStatus(repository)
    } catch (error) {
      log.error('Failed to load fresh status for a pull preview', error)
      throw new PullPreviewError('stale-preview')
    }

    if (status === null || !status.exists) {
      throw new PullPreviewError('stale-preview')
    }

    const workingDirectory = status.workingDirectory
    return hasConflictedFiles(workingDirectory)
      ? 'conflicted'
      : workingDirectory.files.length > 0
      ? 'dirty'
      : 'clean'
  }

  /**
   * Keep the safety read independent from renderer caches and diff loading.
   * This seam also makes a failed-status regression directly testable.
   */
  private loadPullPreviewStatus(
    repository: Repository
  ): Promise<IStatusResult> {
    return getStatus(repository, true, true)
  }

  /**
   * Fetch one pull-preview remote through a throwing path. The ordinary fetch
   * surface reports failures through GitStore and returns void, which is useful
   * for background refresh but would let a review accidentally use stale refs.
   */
  private async performPullPreviewFetch(
    repository: Repository,
    remote: IRemote
  ): Promise<void> {
    let completed = false
    await this.withPushPullFetch(repository, async () => {
      const accountKey = getRepositoryCredentialAccountKey(
        this.accounts,
        repository
      )
      const fetchWeight = 0.9

      try {
        await fetchRepo(
          repository,
          remote,
          progress =>
            this.updatePushPullFetchProgress(repository, {
              ...progress,
              value: progress.value * fetchWeight,
            }),
          false,
          accountKey
        )

        this.updatePushPullFetchProgress(repository, {
          kind: 'generic',
          title: t('pullPreview.progressTitle'),
          description: t('pullPreview.progressRefresh'),
          value: fetchWeight,
        })
        await this._refreshRepository(repository)
        completed = true
      } catch (error) {
        if (error instanceof PullPreviewError) {
          throw error
        }
        log.error('Pull preview fetch failed', error)
        throw new PullPreviewError('fetch-failed')
      } finally {
        this.updatePushPullFetchProgress(repository, null)
      }
    })

    if (!completed) {
      throw new PullPreviewError('busy')
    }
  }

  /** Pull every available repository with bounded network concurrency. */
  public async _pullAllRepositories(
    onProgress?: PullAllProgressListener
  ): Promise<ReadonlyArray<IPullAllResult>> {
    const repositories = await this.repositoriesStore.getAll()
    const repositoriesById = new Map(repositories.map(repo => [repo.id, repo]))
    const recoveryBudget = createPullBranchDeletedOfferBudget()

    return runBoundedPullAll(
      repositories.map(repository => ({
        id: repository.id,
        name: repository.name,
      })),
      async (candidate, reportProgress) => {
        const repository = repositoriesById.get(candidate.id)
        if (repository === undefined) {
          return { status: 'skipped', detail: 'Repository was removed.' }
        }
        return this.performPullAllRepository(
          repository,
          reportProgress,
          recoveryBudget
        )
      },
      3,
      onProgress
    )
  }

  /** Return the current persisted repositories for a reviewed batch sync. */
  public async _getRepositorySyncCandidates(): Promise<
    ReadonlyArray<IPullAllCandidate>
  > {
    const repositories = await this.repositoriesStore.getAll()
    return repositories.map(repository => ({
      id: repository.id,
      name: repository.name,
    }))
  }

  /** Pull or fetch only the exact repository IDs reviewed in the dialog. */
  public async _syncRepositories(
    request: IRepositorySyncRequest,
    onProgress?: PullAllProgressListener,
    runAgent?: RepositorySyncAgentRunner
  ): Promise<ReadonlyArray<IPullAllResult>> {
    if (
      request.operation !== 'pull' &&
      request.operation !== 'fetch' &&
      request.operation !== 'merge-cleanup'
    ) {
      throw new Error(
        'Choose pull, fetch, or reviewed merge-and-cleanup for the repository batch.'
      )
    }
    if (
      request.operation === 'merge-cleanup' &&
      request.confirmedDestructiveCleanup !== true
    ) {
      throw new Error(
        'Confirm the reviewed destructive cleanup before starting it.'
      )
    }

    const repositoryIds = [...new Set(request.repositoryIds)]
    if (
      repositoryIds.length === 0 ||
      repositoryIds.length > 500 ||
      repositoryIds.some(id => !Number.isSafeInteger(id) || id < 0)
    ) {
      throw new Error('Review between 1 and 500 repositories for this batch.')
    }

    const repositories = await this.repositoriesStore.getAll()
    const selected = new Set(repositoryIds)
    const candidates = repositories.filter(repository =>
      selected.has(repository.id)
    )
    if (candidates.length !== repositoryIds.length) {
      throw new Error(
        'The reviewed repository list changed. Refresh it before starting.'
      )
    }
    const repositoriesById = new Map(
      candidates.map(repository => [repository.id, repository])
    )
    const recoveryBudget = createPullBranchDeletedOfferBudget()

    return runBoundedPullAll(
      candidates.map(repository => ({
        id: repository.id,
        name: repository.name,
      })),
      async (candidate, reportProgress) => {
        const repository = repositoriesById.get(candidate.id)
        if (repository === undefined) {
          return { status: 'skipped', detail: 'Repository was removed.' }
        }
        if (request.operation === 'pull') {
          return this.performPullAllRepository(
            repository,
            reportProgress,
            recoveryBudget
          )
        }
        if (request.operation === 'fetch') {
          return this.performFetchAllRepository(repository, reportProgress)
        }
        if (runAgent === undefined) {
          return {
            status: 'failed' as const,
            detail:
              'The configured Codex/OpenCode task runner is unavailable in this build.',
          }
        }
        return this.performSyncMergeCleanupRepository(
          repository,
          reportProgress,
          runAgent
        )
      },
      3,
      onProgress,
      request.operation === 'pull'
        ? 'pulling'
        : request.operation === 'fetch'
        ? 'fetching'
        : 'merging-cleanup'
    )
  }

  /**
   * Integrate reviewed local branch tips into main, prove the exact pushed main
   * object, then remove only candidates whose local and remote identities have
   * remained stable. Codex/OpenCode is limited to conflicted-file resolution;
   * Git inventory, merge commits, push proof, and cleanup stay app-owned.
   */
  private async performSyncMergeCleanupRepository(
    repository: Repository,
    reportProgress: (detail: string) => void,
    runAgent: RepositorySyncAgentRunner
  ): Promise<{
    readonly status: 'merged-cleaned' | 'skipped' | 'failed'
    readonly detail: string
  }> {
    if (repository.missing) {
      return { status: 'skipped', detail: 'Repository is missing.' }
    }
    if (isSubmoduleRepository(repository)) {
      return {
        status: 'skipped',
        detail:
          'Temporary submodule workspaces are not eligible for repository-wide cleanup.',
      }
    }
    let result:
      | {
          readonly status: 'merged-cleaned' | 'skipped' | 'failed'
          readonly detail: string
        }
      | undefined
    const acquired = await this.withIsCommitting(repository, async () => {
      result = await this.performSyncMergeCleanupRepositoryInsideGate(
        repository,
        reportProgress,
        runAgent
      )
      return true
    })
    return acquired && result !== undefined
      ? result
      : {
          status: 'skipped',
          detail:
            'Another commit or Cheap LFS file restoration owns this checkout. Wait for it to finish.',
        }
  }

  /**
   * Runs while the existing commit/materialization gate owns this checkout.
   * Restores queued after entry wait on that same gate until push proof and
   * cleanup finish; a restore already queued makes gate acquisition fail.
   */
  private async performSyncMergeCleanupRepositoryInsideGate(
    repository: Repository,
    reportProgress: (detail: string) => void,
    runAgent: RepositorySyncAgentRunner
  ): Promise<{
    readonly status: 'merged-cleaned' | 'skipped' | 'failed'
    readonly detail: string
  }> {
    if (repository.missing) {
      return { status: 'skipped', detail: 'Repository is missing.' }
    }
    if (isSubmoduleRepository(repository)) {
      return {
        status: 'skipped',
        detail:
          'Temporary submodule workspaces are not eligible for repository-wide cleanup.',
      }
    }

    const materializeOwners = this.cheapLfsMaterializeOwners?.get(
      cheapLfsMaterializeRepositoryKey(repository)
    )
    if (materializeOwners !== undefined && materializeOwners.size > 0) {
      return {
        status: 'skipped',
        detail:
          'Cheap LFS cloning or restoration is still changing files. Wait for it to finish.',
      }
    }

    reportProgress('Refreshing canonical repository and remote metadata.')
    let liveRepository: Repository
    try {
      liveRepository = await this.repositoryWithCanonicalRemoteForNetwork(
        repository,
        false
      )
    } catch (error) {
      return {
        status: 'failed',
        detail: `The push remote could not be verified: ${
          error instanceof Error ? error.message : String(error)
        }`,
      }
    }

    await this._refreshRepository(liveRepository)
    let state = this.repositoryStateCache.get(liveRepository)
    if (
      state.changesState.workingDirectory.files.length > 0 ||
      state.changesState.conflictState !== null ||
      state.multiCommitOperationState !== null ||
      state.isPushPullFetchInProgress ||
      state.isGeneratingCommitMessage ||
      state.oneClickCommitPushPhase !== null ||
      state.checkoutProgress !== null ||
      (state.mergeAllState !== null &&
        state.mergeAllState.phase !== 'complete' &&
        state.mergeAllState.phase !== 'cancelled')
    ) {
      return {
        status: 'skipped',
        detail:
          'Repository has local work or another Git operation in progress; nothing was merged or deleted.',
      }
    }

    const primaryStatus = await git(
      ['status', '--porcelain', '--untracked-files=all'],
      liveRepository.path,
      'syncMergeCleanupPrimaryStatus'
    )
    if (primaryStatus.stdout.length > 0) {
      return {
        status: 'skipped',
        detail:
          'The primary worktree has uncommitted work; nothing was merged or deleted.',
      }
    }

    const defaultBranch = state.branchesState.defaultBranch
    const mainBranch = state.branchesState.allBranches.find(
      branch =>
        branch.type === BranchType.Local &&
        branch.name === SyncMergeCleanupBranchName
    )
    if (
      defaultBranch === null ||
      defaultBranch.name !== SyncMergeCleanupBranchName ||
      mainBranch === undefined
    ) {
      return {
        status: 'skipped',
        detail:
          'This action requires the configured default branch and a local branch both named main.',
      }
    }

    const remoteName = mainBranch.upstreamRemoteName
    if (
      remoteName === null ||
      mainBranch.upstreamWithoutRemote !== SyncMergeCleanupBranchName
    ) {
      return {
        status: 'skipped',
        detail:
          'Local main must track an exact remote main branch before cleanup.',
      }
    }
    const remote = (await getRemotes(liveRepository)).find(
      candidate => candidate.name === remoteName
    )
    if (remote === undefined) {
      return {
        status: 'skipped',
        detail: `The tracked main remote ${remoteName} is unavailable.`,
      }
    }

    const initialWorktrees = await listWorktrees(liveRepository)
    if (
      initialWorktrees.some(
        worktree =>
          worktree.path !== liveRepository.path &&
          worktree.branch === mainBranch.ref
      )
    ) {
      return {
        status: 'skipped',
        detail:
          'Main is checked out in another worktree; its ownership is unchanged.',
      }
    }

    let agentProbe
    try {
      agentProbe = await runAgent(liveRepository, null, () => undefined)
    } catch (error) {
      return {
        status: 'failed',
        detail:
          error instanceof Error
            ? error.message
            : 'The configured local agent could not be checked.',
      }
    }
    if (!agentProbe.ok) {
      return {
        status: 'failed',
        detail: `${agentProbe.provider} is not ready for conflict resolution.`,
      }
    }
    reportProgress(
      `${agentProbe.provider} is configured for any merge conflicts.`
    )

    if (
      state.branchesState.tip.kind !== TipState.Valid ||
      state.branchesState.tip.branch.name !== SyncMergeCleanupBranchName
    ) {
      reportProgress('Checking out main in the primary worktree.')
      await this.withTemporaryRepositoryMutationGuard(liveRepository, () =>
        checkoutBranch(liveRepository, mainBranch, remote)
      )
      await this._refreshRepository(liveRepository)
      state = this.repositoryStateCache.get(liveRepository)
    }
    if (
      state.branchesState.tip.kind !== TipState.Valid ||
      state.branchesState.tip.branch.name !== SyncMergeCleanupBranchName
    ) {
      return {
        status: 'failed',
        detail: 'Could not check out main; no cleanup was attempted.',
      }
    }

    reportProgress(`Fetching ${remote.name} before inventory review.`)
    await this.performFetch(liveRepository, FetchType.BackgroundTask, [remote])
    await this._refreshRepository(liveRepository)
    state = this.repositoryStateCache.get(liveRepository)

    const worktrees = await listWorktrees(liveRepository)
    const cleanWorktreePaths = new Set<string>()
    for (const worktree of worktrees.filter(item => item.type === 'linked')) {
      if (worktree.isDetached || worktree.branch === null) {
        continue
      }
      const worktreeStatus = await git(
        ['status', '--porcelain', '--untracked-files=all'],
        worktree.path,
        'syncMergeCleanupLinkedStatus'
      )
      if (worktreeStatus.stdout.length === 0) {
        cleanWorktreePaths.add(worktree.path)
      }
    }
    const stashes = await getStashes(liveRepository)
    const plan = planSyncMergeCleanup(
      state.branchesState.allBranches,
      worktrees,
      cleanWorktreePaths,
      remote.name
    )
    if (plan.exceedsBranchLimit) {
      return {
        status: 'skipped',
        detail:
          'More than 100 branches/worktrees require review; nothing was merged or deleted.',
      }
    }

    const accountKey = getRepositoryCredentialAccountKey(
      this.accounts,
      liveRepository
    )
    const remoteMain = await probeRemoteBranch(
      liveRepository,
      remote,
      SyncMergeCleanupBranchName,
      accountKey
    )
    if (remoteMain.kind !== 'present') {
      return {
        status: 'failed',
        detail:
          remoteMain.kind === 'absent'
            ? 'The tracked remote main branch does not exist.'
            : 'The tracked remote main branch could not be read safely.',
      }
    }

    const remoteMainCandidate: ISyncMergeCleanupCandidate = {
      name: `${remote.name}/${SyncMergeCleanupBranchName}`,
      ref: `refs/remotes/${remote.name}/${SyncMergeCleanupBranchName}`,
      localSha: remoteMain.sha,
      remoteSha: remoteMain.sha,
      remoteOwnership: 'tracked',
      worktree: null,
    }
    const remoteMainIntegrated = await this.integrateSyncMergeCleanupCandidate(
      liveRepository,
      remoteMainCandidate,
      [remoteMain.sha],
      agentProbe.provider,
      runAgent,
      reportProgress
    )
    if (!remoteMainIntegrated.ok) {
      return {
        status: 'failed',
        detail: `Remote main could not be integrated: ${remoteMainIntegrated.detail}`,
      }
    }

    const integrated: ISyncMergeCleanupCandidate[] = []
    const integrationFailures: string[] = []
    let mergedTips = remoteMainIntegrated.mergedTips
    for (const candidate of plan.candidates) {
      const tips = [...new Set([candidate.localSha, candidate.remoteSha])]
        .filter((sha): sha is string => sha !== null)
        .map(sha => sha.toLowerCase())
      reportProgress(`Integrating ${candidate.name} into main.`)
      const outcome = await this.integrateSyncMergeCleanupCandidate(
        liveRepository,
        candidate,
        tips,
        agentProbe.provider,
        runAgent,
        reportProgress
      )
      if (outcome.ok) {
        integrated.push(candidate)
        mergedTips += outcome.mergedTips
      } else {
        integrationFailures.push(`${candidate.name}: ${outcome.detail}`)
      }
    }

    await this._refreshRepository(liveRepository)
    state = this.repositoryStateCache.get(liveRepository)
    const afterMergeStatus = await git(
      ['status', '--porcelain', '--untracked-files=all'],
      liveRepository.path,
      'syncMergeCleanupAfterMergeStatus'
    )
    if (
      state.branchesState.tip.kind !== TipState.Valid ||
      state.branchesState.tip.branch.name !== SyncMergeCleanupBranchName ||
      state.changesState.conflictState !== null ||
      afterMergeStatus.stdout.length > 0
    ) {
      return {
        status: 'failed',
        detail:
          'Main is not clean after integration. It was not pushed and no cleanup was attempted.',
      }
    }

    reportProgress('Pushing main without force.')
    await this._push(liveRepository)
    reportProgress('Reading remote main to prove the pushed object.')
    const pushedMain = await probeRemoteBranch(
      liveRepository,
      remote,
      SyncMergeCleanupBranchName,
      accountKey
    )
    const localMainSha = await readExactRef(
      liveRepository,
      `refs/heads/${SyncMergeCleanupBranchName}`
    )
    if (
      pushedMain.kind !== 'present' ||
      localMainSha === null ||
      pushedMain.sha.toLowerCase() !== localMainSha
    ) {
      return {
        status: 'failed',
        detail:
          'Remote main does not exactly match local main after push. No branches or worktrees were deleted.',
      }
    }

    let cleaned = 0
    let retainedAfterProof = plan.retained.length
    const cleanupFailures: string[] = []
    for (const candidate of integrated) {
      reportProgress(`Verifying ${candidate.name} before cleanup.`)
      const cleanup = await this.cleanupProvenSyncMergeCandidate(
        liveRepository,
        remote,
        candidate,
        pushedMain.sha.toLowerCase(),
        accountKey
      )
      if (cleanup.cleaned) {
        cleaned++
      } else {
        retainedAfterProof++
        cleanupFailures.push(`${candidate.name}: ${cleanup.detail}`)
      }
    }

    await this._refreshRepository(liveRepository)
    const retainedStashes = stashes.stashEntryCount
    const failureCount = integrationFailures.length + cleanupFailures.length
    const detail = [
      `${mergedTips} tip${
        mergedTips === 1 ? '' : 's'
      } merged; ${cleaned} branch${
        cleaned === 1 ? '' : 'es'
      } cleaned after exact remote-main proof.`,
      `${retainedAfterProof} unsafe or ownership-uncertain item${
        retainedAfterProof === 1 ? '' : 's'
      } retained.`,
      `${retainedStashes} stash${
        retainedStashes === 1 ? '' : 'es'
      } inventoried and retained.`,
      ...(failureCount === 0
        ? []
        : [
            `${failureCount} item${failureCount === 1 ? '' : 's'} need review.`,
          ]),
    ].join(' ')

    return {
      status: failureCount === 0 ? 'merged-cleaned' : 'failed',
      detail,
    }
  }

  private async integrateSyncMergeCleanupCandidate(
    repository: Repository,
    candidate: ISyncMergeCleanupCandidate,
    tips: ReadonlyArray<string>,
    provider: 'Codex' | 'OpenCode',
    runAgent: RepositorySyncAgentRunner,
    reportProgress: (detail: string) => void
  ): Promise<{
    readonly ok: boolean
    readonly mergedTips: number
    readonly detail: string
  }> {
    let mergedTips = 0
    for (const tip of tips) {
      const mainBefore = await readExactRef(
        repository,
        `refs/heads/${SyncMergeCleanupBranchName}`
      )
      if (mainBefore === null) {
        return { ok: false, mergedTips, detail: 'Local main disappeared.' }
      }
      if (await isExactAncestor(repository, tip, mainBefore)) {
        continue
      }

      let mergeResult: MergeResult
      try {
        mergeResult = await this.withTemporaryRepositoryMutationGuard(
          repository,
          () => mergeBranch(repository, tip)
        )
      } catch (error) {
        return {
          ok: false,
          mergedTips,
          detail: error instanceof Error ? error.message : String(error),
        }
      }

      if (mergeResult === MergeResult.Failed) {
        if (!(await isMergeHeadSet(repository))) {
          return {
            ok: false,
            mergedTips,
            detail: 'Git refused the exact reviewed tip without a merge state.',
          }
        }

        reportProgress(
          `${provider} is resolving conflicts for ${candidate.name}.`
        )
        let agentResult
        try {
          agentResult = await runAgent(
            repository,
            buildSyncMergeConflictPrompt(candidate, provider),
            () => undefined
          )
        } catch (error) {
          await this.abortSyncMergeCleanupMerge(repository)
          return {
            ok: false,
            mergedTips,
            detail:
              error instanceof Error
                ? error.message
                : `${provider} could not resolve the conflicts.`,
          }
        }
        if (!agentResult.ok) {
          await this.abortSyncMergeCleanupMerge(repository)
          return {
            ok: false,
            mergedTips,
            detail: `${provider} did not complete conflict resolution.`,
          }
        }

        const unresolved = await git(
          ['diff', '--name-only', '--diff-filter=U', '-z', '--'],
          repository.path,
          'syncMergeCleanupUnresolvedConflicts'
        )
        if (unresolved.stdout.length > 0) {
          await this.abortSyncMergeCleanupMerge(repository)
          return {
            ok: false,
            mergedTips,
            detail: `${provider} left unresolved files; the merge was aborted.`,
          }
        }

        if (await isMergeHeadSet(repository)) {
          await this._refreshRepository(repository)
          const conflictState = this.repositoryStateCache.get(repository)
          let commit: string
          try {
            commit = await this.withTemporaryRepositoryMutationGuard(
              repository,
              () =>
                createMergeCommit(
                  repository,
                  conflictState.changesState.workingDirectory.files,
                  new Map<string, ManualConflictResolution>()
                )
            )
          } catch (error) {
            await this.abortSyncMergeCleanupMerge(repository)
            return {
              ok: false,
              mergedTips,
              detail: `The resolved merge commit failed: ${
                error instanceof Error ? error.message : String(error)
              }`,
            }
          }
          if (commit.length === 0 || (await isMergeHeadSet(repository))) {
            await this.abortSyncMergeCleanupMerge(repository)
            return {
              ok: false,
              mergedTips,
              detail: 'The resolved merge could not be committed.',
            }
          }
        }
      }

      const mainAfter = await readExactRef(
        repository,
        `refs/heads/${SyncMergeCleanupBranchName}`
      )
      if (
        mainAfter === null ||
        !(await isExactAncestor(repository, tip, mainAfter))
      ) {
        await this.abortSyncMergeCleanupMerge(repository)
        return {
          ok: false,
          mergedTips,
          detail: 'The reviewed tip is not contained by main after merging.',
        }
      }
      mergedTips++
    }
    return { ok: true, mergedTips, detail: 'Integrated.' }
  }

  private async abortSyncMergeCleanupMerge(
    repository: Repository
  ): Promise<void> {
    if (await isMergeHeadSet(repository)) {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        abortMerge(repository)
      )
      await this._refreshRepository(repository)
    }
  }

  private async cleanupProvenSyncMergeCandidate(
    repository: Repository,
    remote: IRemote,
    candidate: ISyncMergeCleanupCandidate,
    pushedMainSha: string,
    accountKey?: string
  ): Promise<{ readonly cleaned: boolean; readonly detail: string }> {
    const currentLocalSha = await readExactRef(repository, candidate.ref)
    if (
      currentLocalSha === null ||
      currentLocalSha !== candidate.localSha.toLowerCase()
    ) {
      return {
        cleaned: false,
        detail: 'The local branch moved after review.',
      }
    }
    if (!(await isExactAncestor(repository, currentLocalSha, pushedMainSha))) {
      return {
        cleaned: false,
        detail: 'The local tip is not an ancestor of pushed remote main.',
      }
    }
    if (candidate.remoteOwnership === 'uncertain') {
      return {
        cleaned: false,
        detail:
          'The same-name remote branch is not the local branch’s tracked upstream.',
      }
    }

    let remoteWasDeleted = false
    if (candidate.remoteOwnership === 'tracked') {
      const remotePresence = await probeRemoteBranch(
        repository,
        remote,
        candidate.name,
        accountKey
      )
      if (remotePresence.kind === 'indeterminate') {
        return {
          cleaned: false,
          detail: 'The remote branch could not be revalidated.',
        }
      }
      if (remotePresence.kind === 'present') {
        const remoteSha = remotePresence.sha.toLowerCase()
        if (!(await isExactAncestor(repository, remoteSha, pushedMainSha))) {
          return {
            cleaned: false,
            detail: 'The current remote tip is not in pushed remote main.',
          }
        }
        const deletion = await this.getSyncMergeRemoteDeletionDecision(
          repository,
          candidate.name
        )
        if (deletion !== 'allowed') {
          return {
            cleaned: false,
            detail:
              deletion === 'protected'
                ? 'Remote branch deletion is protected by repository rules.'
                : 'Remote branch ownership/protection could not be proved.',
          }
        }
        try {
          await deleteRemoteBranchWithLease(
            repository,
            remote,
            candidate.name,
            remoteSha,
            accountKey
          )
        } catch (error) {
          return {
            cleaned: false,
            detail: `Exact remote deletion failed: ${
              error instanceof Error ? error.message : String(error)
            }`,
          }
        }
        const afterDelete = await probeRemoteBranch(
          repository,
          remote,
          candidate.name,
          accountKey
        )
        if (afterDelete.kind !== 'absent') {
          return {
            cleaned: false,
            detail:
              'Remote deletion was not proved; the local branch/worktree were retained.',
          }
        }
        remoteWasDeleted = true
      }
    }

    if (candidate.worktree !== null) {
      const currentWorktree = (await listWorktrees(repository)).find(
        worktree =>
          worktree.path === candidate.worktree!.path &&
          worktree.branch === candidate.ref &&
          !worktree.isDetached &&
          !worktree.isLocked
      )
      if (currentWorktree === undefined) {
        return {
          cleaned: false,
          detail: `${
            remoteWasDeleted ? 'Remote branch deleted; ' : ''
          }the reviewed worktree identity changed and was retained.`,
        }
      }
      const status = await git(
        ['status', '--porcelain', '--untracked-files=all'],
        currentWorktree.path,
        'syncMergeCleanupFinalWorktreeStatus'
      )
      const currentWorktreeHead = await readExactRef(
        currentWorktree.path,
        'HEAD'
      )
      if (
        status.stdout.length > 0 ||
        currentWorktreeHead !== candidate.localSha.toLowerCase()
      ) {
        return {
          cleaned: false,
          detail: `${
            remoteWasDeleted ? 'Remote branch deleted; ' : ''
          }the worktree became dirty or moved and was retained.`,
        }
      }
      try {
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          removeWorktree(repository.path, currentWorktree.path, false)
        )
      } catch (error) {
        return {
          cleaned: false,
          detail: `${
            remoteWasDeleted ? 'Remote branch deleted; ' : ''
          }worktree removal failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        }
      }
    }

    const deletion = await deleteReviewedLocalBranches(repository, [
      { name: candidate.name, expectedSha: currentLocalSha },
    ])
    if (deletion[0]?.status !== 'deleted') {
      return {
        cleaned: false,
        detail: `${
          remoteWasDeleted ? 'Remote branch deleted; ' : ''
        }the exact local branch could not be deleted.`,
      }
    }
    return {
      cleaned: true,
      detail: remoteWasDeleted
        ? 'Remote branch, linked worktree, and local branch deleted.'
        : 'Linked worktree and local branch deleted.',
    }
  }

  private async getSyncMergeRemoteDeletionDecision(
    repository: Repository,
    branchName: string
  ): Promise<'allowed' | 'protected' | 'unknown'> {
    const gitHubRepository = repository.gitHubRepository
    const account = getAccountForRepository(this.accounts, repository)
    if (gitHubRepository === null || account === null) {
      return 'unknown'
    }
    try {
      const control = await API.fromAccount(account).fetchPushControl(
        gitHubRepository.owner.login,
        gitHubRepository.name,
        branchName,
        { strict: true, reloadCache: true }
      )
      return control.allow_actor && control.allow_deletions
        ? 'allowed'
        : 'protected'
    } catch {
      return 'unknown'
    }
  }

  private async performFetchAllRepository(
    repository: Repository,
    reportProgress: (detail: string) => void
  ) {
    if (repository.missing) {
      return { status: 'skipped' as const, detail: 'Repository is missing.' }
    }

    reportProgress('Refreshing repository state.')
    await this._refreshRepository(repository)
    const state = this.repositoryStateCache.get(repository)
    if (state.isPushPullFetchInProgress) {
      return {
        status: 'skipped' as const,
        detail: 'Another network operation is in progress.',
      }
    }
    if ((await getRemotes(repository)).length === 0) {
      return { status: 'skipped' as const, detail: 'No fetch remote.' }
    }

    reportProgress('Fetching relevant remotes without changing the worktree.')
    await this.performFetch(repository, FetchType.UserInitiatedTask)
    return { status: 'fetched' as const, detail: 'Fetch completed.' }
  }

  private async performPullAllRepository(
    repository: Repository,
    reportProgress: (detail: string) => void,
    recoveryBudget?: IPullBranchDeletedOfferBudget
  ) {
    if (repository.missing) {
      return { status: 'skipped' as const, detail: 'Repository is missing.' }
    }

    reportProgress('Refreshing repository state.')
    await this._refreshRepository(repository)
    reportProgress('Checking the pull remote and active branch.')
    const gitStore = this.gitStoreCache.get(repository)
    const remote = gitStore.currentRemote
    if (remote === null) {
      return { status: 'skipped' as const, detail: 'No pull remote.' }
    }

    const tip = gitStore.tip
    if (tip.kind !== TipState.Valid) {
      return {
        status: 'skipped' as const,
        detail:
          tip.kind === TipState.Detached
            ? 'Detached HEAD.'
            : 'No active branch.',
      }
    }
    if (tip.branch.upstream === null) {
      return {
        status: 'skipped' as const,
        detail: `Branch ${tip.branch.name} has no upstream.`,
      }
    }

    const state = this.repositoryStateCache.get(repository)
    if (state.isPushPullFetchInProgress) {
      return {
        status: 'skipped' as const,
        detail: 'Another network operation is in progress.',
      }
    }

    let usedFallbackAccount = false
    reportProgress(
      `Pulling ${tip.branch.name} from ${remote.name} and checking for updates.`
    )
    try {
      await this.withPushPullFetch(repository, async () => {
        const result = await pullWithAccountFallback(
          remote.url,
          this.accounts,
          repository.accountKey,
          accountKey => pullRepo(repository, remote, { accountKey })
        )
        usedFallbackAccount = result.usedFallbackAccount
        reportProgress(`Updating ${remote.name} remote HEAD metadata.`)
        const accountKey =
          result.accountKey ??
          getRepositoryCredentialAccountKey(this.accounts, repository)
        await updateRemoteHEAD(repository, remote, false, accountKey).catch(
          error =>
            log.error('Failed updating remote HEAD after Pull all', error)
        )
        reportProgress('Refreshing the final repository state.')
        await this._refreshRepository(repository)
      })
    } catch (error) {
      const offered =
        recoveryBudget === undefined
          ? null
          : await this.offerBatchPullBranchDeletedRecovery(
              repository,
              error,
              recoveryBudget
            )
      if (offered === null) {
        throw error
      }
      return offered
    }

    return {
      status: 'pulled' as const,
      detail: usedFallbackAccount
        ? PullAllFallbackSuccessDetail
        : 'Pull completed.',
    }
  }

  /**
   * Give one batch-sync repository the same deleted-upstream recovery a single
   * repository pull gets, and describe the outcome in its result row.
   *
   * Recovery is reviewed per repository rather than collected into one bulk
   * decision: the branch to leave, the work that deleting it would strand, and
   * the right answer are different in every repository, and this fork reviews
   * repository-scoped mutations one at a time everywhere else too. Returns
   * `null` when the failure is not a deleted upstream, leaving the caller to
   * report it as the ordinary failure it is.
   */
  private async offerBatchPullBranchDeletedRecovery(
    repository: Repository,
    error: unknown,
    recoveryBudget: IPullBranchDeletedOfferBudget
  ): Promise<{ readonly status: 'failed'; readonly detail: string } | null> {
    if (!isMissingRemoteRefFailure(error)) {
      return null
    }

    await this._refreshRepository(repository)
    const decision = await this.decidePullBranchDeleted(repository, {
      reportedMissingRemoteRef: true,
      isPullOperation: true,
    })
    if (decision.kind !== 'offer') {
      return null
    }

    const missing = `The remote no longer has branch ${decision.remoteBranchName}.`
    if (recoveryBudget.offersRemaining <= 0) {
      return {
        status: 'failed' as const,
        detail: `${missing} Too many repositories in this batch need the same recovery to review them all here — open this repository to switch to its default branch.`,
      }
    }

    recoveryBudget.offersRemaining--
    this._showPopup({
      type: PopupType.PullBranchDeleted,
      repository,
      branchName: decision.branchName,
      remoteName: decision.remoteName,
      remoteBranchName: decision.remoteBranchName,
    })

    return {
      status: 'failed' as const,
      detail: `${missing} Switching to the default branch was offered for this repository.`,
    }
  }

  /**
   * Commit and push every repository that has local work, pulling first. Clean
   * repositories are skipped, and each repository's failure is isolated so a
   * single conflict or network error never aborts the whole batch. The user's
   * commit identity, signing, and hooks are used — never the automation
   * bot-author path — and pushes are never forced.
   */
  public async _commitAndPushAllRepositories(
    message: string,
    onProgress?: CommitPushAllProgressListener,
    repositoryIds?: ReadonlyArray<number>
  ): Promise<ReadonlyArray<ICommitPushAllResult>> {
    const summary = message.trim()
    if (summary.length === 0) {
      throw new Error(
        'A commit message is required to commit and push all repositories.'
      )
    }

    const all = await this.repositoriesStore.getAll()
    // An explicit selection is a list of what to run, not a filter to be
    // second-guessed: an empty one runs nothing, rather than falling back to
    // every repository the user just finished unticking.
    const selected = repositoryIds === undefined ? null : new Set(repositoryIds)
    const repositories =
      selected === null
        ? all
        : all.filter(repository => selected.has(repository.id))
    const repositoriesById = new Map(repositories.map(repo => [repo.id, repo]))

    return runBoundedCommitPushAll(
      repositories.map(repository => ({
        id: repository.id,
        name: repository.name,
      })),
      async (candidate, reportProgress) => {
        const repository = repositoriesById.get(candidate.id)
        if (repository === undefined) {
          return { status: 'skipped', detail: 'Repository was removed.' }
        }
        if (repository.missing) {
          return { status: 'skipped', detail: 'Repository is missing.' }
        }
        return commitPushAllRepository(
          this.buildCommitPushAllActions(repository, summary),
          reportProgress
        )
      },
      3,
      onProgress
    )
  }

  private buildCommitPushAllActions(
    repository: Repository,
    summary: string
  ): ICommitPushAllRepositoryActions {
    return {
      isClean: () => {
        const state = this.localRepositoryStateLookup.get(repository.id)
        return isCommitPushAllRepositoryClean(
          state === undefined
            ? undefined
            : {
                changedFilesCount: state.changedFilesCount,
                ahead: state.aheadBehind?.ahead ?? 0,
                behind: state.aheadBehind?.behind ?? 0,
              }
        )
      },
      // Reuse the conflict-safe Pull all pull, which throws (isolated as a
      // failure) on a merge conflict so a conflicted tree is never committed.
      pull: async report => {
        await this.performPullAllRepository(repository, report)
      },
      commitAll: report =>
        this.commitAllChangesForCommitPushAll(repository, summary, report),
      push: report => this.pushForCommitPushAll(repository, report),
    }
  }

  private async commitAllChangesForCommitPushAll(
    repository: Repository,
    summary: string,
    report: (detail: string) => void
  ): Promise<boolean> {
    report('Reading the working directory.')
    await this._refreshRepository(repository)

    const state = this.repositoryStateCache.get(repository)
    if (hasConflictedFiles(state.changesState.workingDirectory)) {
      throw new Error(
        'Repository has merge conflicts. Resolve them before committing.'
      )
    }

    const files = state.changesState.workingDirectory.files
    if (files.length === 0) {
      return false
    }

    await this._changeIncludeAllFiles(repository, true)
    const context: ICommitContext = { summary, description: null }

    report(`Committing ${files.length} change${files.length === 1 ? '' : 's'}.`)
    // Reuse the guarded commit path so commit-and-push-all cannot bypass
    // automatic cheap-LFS pinning for files over the GitHub receive limit.
    const committed = await this._commitIncludedChanges(repository, context)

    if (!committed) {
      throw new Error('The commit did not complete.')
    }

    await this._refreshRepository(repository)
    return true
  }

  private async pushForCommitPushAll(
    repository: Repository,
    report: (detail: string) => void
  ): Promise<void> {
    report('Pushing to the upstream remote.')
    // Reuse the scheduler push: raw pushRepo (no force, user identity/hooks)
    // that throws on failure so a push error is isolated per repository instead
    // of raising a global error dialog or publishing an unpublished repo.
    await this.performScheduledPush(repository, null)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  private async performPull(
    repository: Repository,
    reviewedPull?: IPreparedPullPreview
  ): Promise<void> {
    const reviewedPreview =
      reviewedPull?.result.kind === 'ready' ? reviewedPull.result : undefined
    const reviewedPlan = reviewedPull?.integrationPlan ?? undefined
    let pullExecutionStarted = false

    try {
      if (
        reviewedPull !== undefined &&
        (reviewedPreview === undefined || reviewedPlan === undefined)
      ) {
        throw new PullPreviewError('stale-preview')
      }

      await this.withPushPullFetch(repository, async () => {
        const gitStore = this.gitStoreCache.get(repository)
        let freshWorktreeState: PullPreviewWorktreeState | null = null

        if (reviewedPreview !== undefined) {
          await this._refreshRepository(repository)
          freshWorktreeState = await this.getFreshPullPreviewWorktreeState(
            repository
          )
        }

        const state = this.repositoryStateCache.get(repository)
        const tip = state.branchesState.tip
        const remote =
          reviewedPreview !== undefined && tip.kind === TipState.Valid
            ? tip.branch.upstreamRemoteName === null
              ? null
              : gitStore.remotes.find(
                  candidate => candidate.name === tip.branch.upstreamRemoteName
                ) ?? null
            : gitStore.currentRemote

        if (!remote) {
          if (reviewedPreview !== undefined) {
            throw new PullPreviewError('remote-unavailable')
          }
          throw new Error('The repository has no remotes.')
        }

        if (tip.kind === TipState.Unborn) {
          throw new Error('The current branch is unborn.')
        }

        if (tip.kind === TipState.Detached) {
          throw new Error('The current repository is in a detached HEAD state.')
        }

        if (reviewedPreview !== undefined && tip.kind !== TipState.Valid) {
          throw new PullPreviewError('stale-preview')
        }

        if (tip.kind === TipState.Valid) {
          if (reviewedPreview !== undefined) {
            if (reviewedPreview.behind === 0) {
              throw new PullPreviewError('no-incoming-commits')
            }

            if (freshWorktreeState === 'conflicted') {
              throw new PullPreviewError('conflicted-worktree')
            }
            if (freshWorktreeState !== 'clean') {
              throw new PullPreviewError('dirty-worktree')
            }

            if (
              !(await isPullPreviewIdentityCurrent(repository, reviewedPreview))
            ) {
              throw new PullPreviewError('stale-preview')
            }
          }

          let mergeBase: string | null = null
          let gitContext: GitErrorContext | undefined = undefined

          if (tip.branch.upstream !== null) {
            mergeBase = await getMergeBase(
              repository,
              tip.branch.name,
              tip.branch.upstream
            )

            gitContext = {
              kind: 'pull',
              theirBranch: tip.branch.upstream,
              currentBranch: tip.branch.name,
            }
          }

          const title = `Pulling ${remote.name}`
          const kind = 'pull'
          this.updatePushPullFetchProgress(repository, {
            kind,
            title,
            value: 0,
            remote: remote.name,
          })

          try {
            // Let's say that a pull takes twice as long as a fetch,
            // this is of course highly inaccurate.
            let pullWeight = 2
            let fetchWeight = 1

            // Let's leave 10% at the end for refreshing
            const refreshWeight = 0.1

            // Scale pull and fetch weights to be between 0 and 0.9.
            const scale = (1 / (pullWeight + fetchWeight)) * (1 - refreshWeight)

            pullWeight *= scale
            fetchWeight *= scale

            // Retrying a reviewed pull through the ordinary Pull retry action
            // would fetch again and could integrate a commit the user never saw.
            const retryAction: RetryAction | undefined =
              reviewedPreview === undefined
                ? { type: RetryActionType.Pull, repository }
                : undefined

            if (
              reviewedPlan !== undefined
                ? reviewedPlan.rebase !== 'false'
                : gitStore.pullWithRebase
            ) {
              this.statsStore.increment('pullWithRebaseCount')
            } else {
              this.statsStore.increment('pullWithDefaultSettingCount')
            }

            const accountKey = getRepositoryCredentialAccountKey(
              this.accounts,
              repository
            )
            let aborted = false
            const pullOptions = {
              accountKey,
              strategyArguments: reviewedPlan?.strategyArguments,
              beforeExecute:
                reviewedPreview === undefined || reviewedPlan === undefined
                  ? undefined
                  : async () => {
                      if (
                        !(await isPullPreviewIdentityCurrent(
                          repository,
                          reviewedPreview
                        ))
                      ) {
                        throw new PullPreviewError('stale-preview')
                      }

                      let currentPlan: IPullStrategyPlan
                      try {
                        currentPlan = await getPullStrategyPlan(
                          repository,
                          reviewedPreview.currentBranchRef,
                          reviewedPreview.ahead,
                          reviewedPreview.behind
                        )
                      } catch (error) {
                        if (error instanceof PullStrategyError) {
                          throw new PullPreviewError('invalid-config')
                        }
                        throw error
                      }

                      if (!pullStrategyPlansEqual(currentPlan, reviewedPlan)) {
                        throw new PullPreviewError('stale-preview')
                      }

                      const lastBoundaryWorktreeState =
                        await this.getFreshPullPreviewWorktreeState(repository)
                      if (lastBoundaryWorktreeState === 'conflicted') {
                        throw new PullPreviewError('conflicted-worktree')
                      }
                      if (lastBoundaryWorktreeState !== 'clean') {
                        throw new PullPreviewError('dirty-worktree')
                      }
                    },
              progressCallback: (progress: IPullProgress) => {
                this.updatePushPullFetchProgress(repository, {
                  ...progress,
                  value: progress.value * pullWeight,
                })
              },
              onHookFailure: (
                hookName: string,
                terminalOutput: TerminalOutput
              ) =>
                new Promise<'abort' | 'ignore'>(resolve => {
                  this._showPopup({
                    type: PopupType.HookFailed,
                    hookName,
                    terminalOutput,
                    resolve: resolution => {
                      if (resolution === 'abort') {
                        aborted = true
                      }
                      resolve(resolution)
                    },
                  })
                }),
            }
            const runPull = async () => {
              await this.withTemporaryRepositoryMutationGuard(
                repository,
                () => {
                  // Set the sentinel at the exact mutation boundary. A busy
                  // scheduler or skipped callback must never resolve as a
                  // successful reviewed pull and dismiss its dialog.
                  pullExecutionStarted = true
                  return reviewedPreview === undefined
                    ? pullRepo(repository, remote, pullOptions)
                    : pullToCommit(
                        repository,
                        remote,
                        reviewedPreview.upstreamOid,
                        pullOptions
                      )
                }
              )
              return true
            }

            // Reviewed failures belong to the preview dialog's localized error
            // surface. Bypassing GitStore's emitting wrapper here prevents a
            // competing global Git error popup. Ordinary pulls retain their
            // existing retry and global-error behavior.
            let pullSucceeded: boolean | undefined
            if (reviewedPreview === undefined) {
              pullSucceeded = await gitStore
                .performFailableOperation(runPull, { gitContext, retryAction })
                .catch(err => (aborted ? false : Promise.reject(err)))
            } else {
              try {
                pullSucceeded = await runPull()
              } catch (error) {
                if (!aborted) {
                  throw error
                }
                pullSucceeded = false
              }
            }

            if (reviewedPreview !== undefined && !pullSucceeded) {
              throw new PullPreviewError('pull-failed')
            }

            // If the pull failed we shouldn't try to update the remote HEAD
            // because there's a decent chance that it failed either because we
            // didn't have the correct credentials (which we won't this time
            // either) or because there's a network error which likely will
            // persist for the next operation as well.
            if (pullSucceeded) {
              // Updating the local HEAD symref isn't critical so we don't want
              // to show an error message to the user and have them retry the
              // entire pull operation if it fails.
              try {
                await this.withTemporaryRepositoryMutationGuard(
                  repository,
                  () => updateRemoteHEAD(repository, remote, false, accountKey)
                )
              } catch (e) {
                if (!this.isTemporaryRepositoryActive(repository)) {
                  throw e
                }
                log.error('Failed updating remote HEAD', e)
              }
            }

            const refreshStartProgress = pullWeight + fetchWeight
            const refreshTitle = __DARWIN__
              ? 'Refreshing Repository'
              : 'Refreshing repository'

            this.updatePushPullFetchProgress(repository, {
              kind: 'generic',
              title: refreshTitle,
              description: 'Fast-forwarding branches',
              value: refreshStartProgress,
            })

            await this.fastForwardBranches(repository)

            this.updatePushPullFetchProgress(repository, {
              kind: 'generic',
              title: refreshTitle,
              value: refreshStartProgress + refreshWeight * 0.5,
            })

            if (mergeBase) {
              await gitStore.reconcileHistory(mergeBase)
            }

            // manually refresh branch protections after the push, to ensure
            // any new branch will immediately report as protected
            await this.refreshBranchProtectionState(repository)

            await this._refreshRepository(repository)

            // Detect point: a pull that brought new commits may have added
            // cheap-LFS pointers to the working tree; the detector scans cheaply
            // and no-ops when there are none.
            void this.maybeAutoMaterializeCheapLfs(repository)
          } finally {
            this.updatePushPullFetchProgress(repository, null)
          }
        }
      })

      if (reviewedPreview !== undefined && !pullExecutionStarted) {
        throw new PullPreviewError('busy')
      }

      // A distinct "pulled" cue, but only when a pull actually ran to completion
      // (a no-op pull on an up-to-date branch stays silent).
      if (pullExecutionStarted) {
        this.emitGitAudioCue('pull')
      }
    } catch (error) {
      if (reviewedPreview === undefined) {
        throw error
      }

      // A hook abort or a Git failure can leave HEAD, the index, or the
      // worktree changed even though the reviewed pull did not complete. Make
      // the next render observe disk state before surfacing the localized
      // reviewed-pull error. Refresh failure must never mask the pull failure.
      try {
        await this._refreshRepository(repository)
      } catch (refreshError) {
        log.error(
          'Failed refreshing repository after reviewed pull failure',
          refreshError
        )
      }

      if (error instanceof PullPreviewError) {
        throw error
      }

      log.error('Reviewed pull failed', error)
      throw new PullPreviewError('pull-failed')
    }
  }

  private async fastForwardBranches(repository: Repository) {
    try {
      const eligibleBranches = await getBranchesDifferingFromUpstream(
        repository
      )

      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        fastForwardBranches(repository, eligibleBranches)
      )
    } catch (e) {
      if (!this.isTemporaryRepositoryActive(repository)) {
        throw e
      }
      log.error('Branch fast-forwarding failed', e)
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _publishRepository(
    repository: Repository,
    name: string,
    description: string,
    private_: boolean,
    account: Account,
    org: IAPIOrganization | null
  ): Promise<Repository> {
    if (isSubmoduleRepository(repository)) {
      throw new Error(
        'Publishing is unavailable while a submodule is open temporarily. Return to the parent repository first.'
      )
    }

    const api = API.fromAccount(account)
    const apiRepository = await api.createRepository(
      org,
      name,
      description,
      private_
    )

    const gitStore = this.gitStoreCache.get(repository)
    await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        addRemote(repository, 'origin', apiRepository.clone_url)
      )
    )
    await gitStore.loadRemotes()

    // skip pushing if the current branch is a detached HEAD or the repository
    // is unborn
    if (gitStore.tip.kind === TipState.Valid) {
      if (
        gitStore.defaultBranch !== null &&
        gitStore.tip.branch.name !== gitStore.defaultBranch.name
      ) {
        await this.performPush(repository, {
          branch: gitStore.defaultBranch,
          forceWithLease: false,
          accountKey: getAccountKey(account),
        })
      }
      await this.performPush(repository, { accountKey: getAccountKey(account) })
    }

    await gitStore.refreshDefaultBranch()

    return this._updateRepositoryAccount(repository, getAccountKey(account))
  }

  /**
   * Copy this repository to a new remote repository and push to it.
   *
   * This is the path for providers whose fork API this app cannot drive -
   * notably self-hosted GitLab, where the inherited GitHub fork route would
   * post to a URL that does not exist. It is also offered on GitHub for
   * anyone who wants an independent copy rather than an attributed fork.
   *
   * The remote topology matches what forking produces: `origin` becomes the
   * new copy and the repository it came from is preserved as `upstream`, so
   * pulls from the source keep working. An existing `upstream` is left alone
   * rather than repointed, because whatever it names was a deliberate choice.
   */
  public async _copyRepositoryToNewRemote(
    repository: Repository,
    account: Account,
    org: IAPIOrganization | null,
    name: string,
    description: string,
    private_: boolean
  ): Promise<Repository> {
    if (isSubmoduleRepository(repository)) {
      throw new Error(
        'Copying is unavailable while a submodule is open temporarily. Return to the parent repository first.'
      )
    }

    const api = API.fromAccount(account)
    const created = await api.createRepository(org, name, description, private_)

    const gitStore = this.gitStoreCache.get(repository)
    const remotes = await getRemotes(repository)
    const existingOrigin = remotes.find(remote => remote.name === 'origin')
    const hasUpstream = remotes.some(remote => remote.name === 'upstream')

    await this.withTemporaryRepositoryMutationGuard(repository, async () => {
      // Preserve where this came from before origin is repointed, otherwise
      // the source URL is simply lost.
      if (existingOrigin !== undefined && !hasUpstream) {
        await addRemote(repository, 'upstream', existingOrigin.url)
      }
      if (existingOrigin === undefined) {
        await addRemote(repository, 'origin', created.clone_url)
      } else {
        await setRemoteURL(repository, 'origin', created.clone_url)
      }
    })
    await gitStore.loadRemotes()

    // An unborn or detached repository has nothing to push; saying so beats
    // failing inside git with a message about a missing upstream.
    if (gitStore.tip.kind === TipState.Valid) {
      await this.performPush(repository, {
        accountKey: getAccountKey(account),
      })
    }

    await gitStore.refreshDefaultBranch()
    return this._updateRepositoryAccount(repository, getAccountKey(account))
  }

  private async verifyRepositoryTransferRemote(
    repository: Repository,
    targetURL: string,
    accountKey: string,
    branch: string,
    expectedTip: string
  ): Promise<void> {
    const environment = await envForRemoteOperation(targetURL)
    const result = await git(
      ['ls-remote', '--heads', targetURL, `refs/heads/${branch}`],
      repository.path,
      'verifyRepositoryTransferRemote',
      {
        env: environment,
        credentialAccountKey: accountKey,
        maxBuffer: 16 * 1024,
      }
    )

    const publishedTip = result.stdout.trim().split(/\s+/)[0] ?? ''
    if (publishedTip.length === 0) {
      throw new Error(
        `The destination repository did not report the published ${branch} branch.`
      )
    }
    if (publishedTip !== expectedTip) {
      throw new Error(
        `The destination ${branch} branch did not verify at the expected commit.`
      )
    }
  }

  private async publishFullRepositoryTransfer(
    repository: Repository,
    targetURL: string,
    accountKey: string,
    branch: string | undefined,
    reportProgress: (progress: IRepositoryTransferProgress) => void
  ): Promise<void> {
    const temporaryRoot = await mkdtemp(
      Path.join(tmpdir(), 'desktop-material-transfer-full-')
    )

    try {
      const bareRepositoryPath = Path.join(temporaryRoot, 'repository.git')
      reportProgress({
        stage: 'preparing',
        message: 'Preparing a temporary bare copy of every local ref…',
      })
      await git(
        ['clone', '--bare', repository.path, bareRepositoryPath],
        repository.path,
        'cloneRepositoryTransferHistory'
      )
      await git(
        ['remote', 'set-url', 'origin', targetURL],
        bareRepositoryPath,
        'setRepositoryTransferHistoryOrigin'
      )
      let expectedTip: string | undefined
      if (branch !== undefined) {
        const branchTip = await git(
          ['rev-parse', '--verify', `refs/heads/${branch}^{commit}`],
          bareRepositoryPath,
          'resolveRepositoryTransferHistoryTip',
          { maxBuffer: 8 * 1024 }
        )
        expectedTip = branchTip.stdout.trim()
      }

      const environment = await envForRemoteOperation(targetURL)
      reportProgress({
        stage: 'publishing',
        message: 'Publishing every local branch with its existing history…',
      })
      await git(
        ['push', 'origin', '--all'],
        bareRepositoryPath,
        'pushRepositoryTransferBranches',
        { env: environment, credentialAccountKey: accountKey }
      )
      reportProgress({
        stage: 'publishing',
        message: 'Publishing every local tag…',
      })
      await git(
        ['push', 'origin', '--tags'],
        bareRepositoryPath,
        'pushRepositoryTransferTags',
        { env: environment, credentialAccountKey: accountKey }
      )

      if (branch !== undefined && expectedTip !== undefined) {
        await this.verifyRepositoryTransferRemote(
          repository,
          targetURL,
          accountKey,
          branch,
          expectedTip
        )
      }
    } finally {
      await rm(temporaryRoot, { recursive: true, force: true }).catch(error =>
        log.warn(
          'Unable to remove the temporary repository transfer copy',
          error
        )
      )
    }
  }

  private async publishCleanRepositoryTransfer(
    repository: Repository,
    targetURL: string,
    accountKey: string,
    branch: string,
    previousTip: string,
    reportProgress: (progress: IRepositoryTransferProgress) => void
  ): Promise<string> {
    const transferStamp = `${Date.now()}-${previousTip.slice(0, 8)}`
    const recoveryRef = `${RepositoryTransferRecoveryRefPrefix}${transferStamp}`
    const temporaryBranch = `desktop-material-transfer-${transferStamp}`
    let temporaryBranchCreated = false
    let branchMoved = false

    // The recovery ref intentionally survives the transfer. It is the local
    // escape hatch if the user later needs the old history again.
    await git(
      ['update-ref', recoveryRef, previousTip],
      repository.path,
      'createRepositoryTransferRecoveryRef'
    )

    try {
      reportProgress({
        stage: 'preparing',
        message: 'Preparing one clean root commit from the current files…',
      })
      await git(
        ['checkout', '--orphan', temporaryBranch],
        repository.path,
        'checkoutRepositoryTransferOrphan'
      )
      temporaryBranchCreated = true
      await git(
        ['read-tree', '--empty'],
        repository.path,
        'clearRepositoryTransferSnapshotIndex'
      )

      const snapshotStatus = await getStatus(repository, true, true)
      const snapshotCommit = await createCommit(
        repository,
        RepositoryTransferSnapshotCommitMessage,
        snapshotStatus.workingDirectory.files,
        { allowEmpty: true }
      )
      await git(
        ['branch', '-f', branch, snapshotCommit],
        repository.path,
        'moveRepositoryTransferBranch'
      )
      branchMoved = true
      await git(
        ['checkout', branch],
        repository.path,
        'checkoutRepositoryTransferBranch'
      )
      await git(
        ['branch', '-D', temporaryBranch],
        repository.path,
        'removeRepositoryTransferTemporaryBranch'
      )
      temporaryBranchCreated = false

      reportProgress({
        stage: 'publishing',
        message: 'Publishing the clean snapshot commit…',
      })
      const environment = await envForRemoteOperation(targetURL)
      await git(
        ['push', targetURL, `HEAD:refs/heads/${branch}`],
        repository.path,
        'pushRepositoryTransferCleanSnapshot',
        { env: environment, credentialAccountKey: accountKey }
      )
      await this.verifyRepositoryTransferRemote(
        repository,
        targetURL,
        accountKey,
        branch,
        snapshotCommit
      )

      return recoveryRef
    } catch (error) {
      // Put the local branch back before deleting the temporary branch. The
      // recovery ref is kept even after rollback so the failed attempt remains
      // auditable and the old tip is still addressable.
      if (branchMoved) {
        try {
          await git(
            ['update-ref', `refs/heads/${branch}`, previousTip],
            repository.path,
            'restoreRepositoryTransferBranch'
          )
          await git(
            ['reset', '--mixed', previousTip],
            repository.path,
            'restoreRepositoryTransferCheckout'
          )
        } catch (restoreError) {
          log.error(
            'Unable to restore the branch after a failed clean transfer',
            restoreError
          )
        }
      } else if (temporaryBranchCreated) {
        try {
          await git(
            ['symbolic-ref', 'HEAD', `refs/heads/${branch}`],
            repository.path,
            'restoreRepositoryTransferOriginalCheckout'
          )
          await git(
            ['reset', '--mixed', previousTip],
            repository.path,
            'restoreRepositoryTransferOriginalIndex'
          )
        } catch (restoreError) {
          log.error(
            'Unable to leave the temporary transfer branch',
            restoreError
          )
        }
      }

      if (temporaryBranchCreated) {
        await git(
          ['branch', '-D', temporaryBranch],
          repository.path,
          'removeFailedRepositoryTransferTemporaryBranch',
          { successExitCodes: new Set([0, 1, 128]) }
        ).catch(cleanupError =>
          log.warn(
            'Unable to remove the temporary branch after a failed clean transfer',
            cleanupError
          )
        )
      }
      throw error
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _transferRepository(
    repository: Repository,
    account: Account,
    org: IAPIOrganization | null,
    name: string,
    description: string,
    private_: boolean,
    mode: RepositoryTransferMode,
    onProgress?: (progress: IRepositoryTransferProgress) => void
  ): Promise<Repository> {
    if (isSubmoduleRepository(repository)) {
      throw new Error(
        'Transferring is unavailable while a submodule is open temporarily. Return to the parent repository first.'
      )
    }
    if (account.provider !== 'github') {
      throw new Error(
        'Repository transfer currently supports GitHub destination accounts only.'
      )
    }
    if (repository.gitHubRepository === null) {
      throw new Error(
        'Repository transfer requires a repository with GitHub metadata.'
      )
    }
    if (mode !== 'full-history' && mode !== 'clean-state') {
      throw new Error('Choose a valid repository transfer mode.')
    }

    const validatedName = validateRepositoryTransferName(name)
    validateGitHubRepositoryPart(validatedName, 'repository')
    const reportProgress = (progress: IRepositoryTransferProgress) =>
      onProgress?.(progress)

    reportProgress({
      stage: 'checking',
      message: 'Checking the repository before changing anything locally…',
    })
    const status = await getStatus(repository, true, true)
    if (!status.exists) {
      throw new Error('The local repository does not exist anymore.')
    }
    if (mode === 'full-history' && status.workingDirectory.files.length > 0) {
      throw new Error(
        'Commit or stash all local changes before transferring with full history.'
      )
    }
    if (
      status.mergeHeadFound ||
      status.squashMsgFound ||
      status.rebaseInternalState !== null ||
      status.isCherryPickingHeadFound
    ) {
      throw new Error(
        'Finish or cancel the current merge, rebase, squash, or cherry-pick before transferring this repository.'
      )
    }
    if (
      mode === 'clean-state' &&
      (status.currentBranch === undefined || status.currentTip === undefined)
    ) {
      throw new Error(
        'Clean-state transfer requires a checked-out branch with an existing commit.'
      )
    }

    const gitStore = this.gitStoreCache.get(repository)
    const remotes = await getRemotes(repository)
    const existingOrigin = remotes.find(remote => remote.name === 'origin')
    const hasUpstream = remotes.some(remote => remote.name === 'upstream')
    const explicitOriginPushURL =
      existingOrigin === undefined
        ? null
        : await gitStore.getExplicitRemotePushURL('origin')

    reportProgress({
      stage: 'creating',
      message: `Creating ${validatedName} in ${account.login}'s account…`,
    })
    const created = await API.fromAccount(account).createRepository(
      org,
      validatedName,
      description,
      private_
    )
    if (created.clone_url.trim().length === 0) {
      throw new Error(
        'The provider did not return a clone URL for the destination repository.'
      )
    }

    let recoveryRef: string | undefined
    if (mode === 'full-history') {
      await this.publishFullRepositoryTransfer(
        repository,
        created.clone_url,
        getAccountKey(account),
        status.currentBranch,
        reportProgress
      )
    } else {
      recoveryRef = await this.withTemporaryRepositoryMutationGuard(
        repository,
        () =>
          this.publishCleanRepositoryTransfer(
            repository,
            created.clone_url,
            getAccountKey(account),
            status.currentBranch!,
            status.currentTip!,
            reportProgress
          )
      )
    }

    reportProgress({
      stage: 'retargeting',
      message:
        'Retargeting origin to the new repository and preserving the source remote…',
    })
    let originAdded = false
    let originChanged = false
    let upstreamAdded = false
    try {
      await this.withTemporaryRepositoryMutationGuard(repository, async () => {
        if (existingOrigin !== undefined && !hasUpstream) {
          await addRemote(repository, 'upstream', existingOrigin.url)
          upstreamAdded = true
          if (explicitOriginPushURL !== null) {
            await setRemotePushURL(
              repository,
              'upstream',
              explicitOriginPushURL
            )
          }
        }
        if (existingOrigin === undefined) {
          await addRemote(repository, 'origin', created.clone_url)
          originAdded = true
        } else {
          await setRemoteURL(repository, 'origin', created.clone_url)
          originChanged = true
          if (explicitOriginPushURL !== null) {
            await setRemotePushURL(repository, 'origin', created.clone_url)
          }
        }
      })
    } catch (error) {
      // A provider-side transfer can succeed while the local config write is
      // interrupted. Restore the exact old topology rather than leaving the
      // user with a half-retargeted repository.
      await this.withTemporaryRepositoryMutationGuard(repository, async () => {
        if (originAdded) {
          await removeRemote(repository, 'origin')
        } else if (originChanged && existingOrigin !== undefined) {
          await setRemoteURL(repository, 'origin', existingOrigin.url)
          if (explicitOriginPushURL !== null) {
            await setRemotePushURL(repository, 'origin', explicitOriginPushURL)
          }
        }
        if (upstreamAdded) {
          await removeRemote(repository, 'upstream')
        }
      }).catch(rollbackError =>
        log.error(
          'Unable to restore repository remotes after transfer failure',
          rollbackError
        )
      )
      await gitStore.loadRemotes()
      throw new Error(
        `The destination was created and published, but the local remote could not be retargeted: ${String(
          error
        )}`
      )
    }
    await gitStore.loadRemotes()
    await gitStore.loadStatus()
    await gitStore.refreshDefaultBranch()

    const updatedRepository = await this._updateRepositoryAccount(
      repository,
      getAccountKey(account)
    )
    reportProgress({
      stage: 'complete',
      message:
        recoveryRef === undefined
          ? `Transfer complete. ${validatedName} now contains the existing history.`
          : `Transfer complete. The clean snapshot is published; local recovery ref ${recoveryRef} preserves the previous tip.`,
    })
    return updatedRepository
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _clone(
    url: string,
    path: string,
    options: CloneOptions = {}
  ): {
    promise: Promise<boolean>
    repository: CloningRepository
  } {
    const promise = this.cloningRepositoriesStore.clone(url, path, options)
    const repository = this.cloningRepositoriesStore.repositories.find(
      r => r.url === url && r.path === path
    )!

    promise.then(success => {
      if (success) {
        this.statsStore.recordCloneRepository()
      }
    })

    return { promise, repository }
  }

  public _removeCloningRepository(repository: CloningRepository) {
    this.cloningRepositoriesStore.remove(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _cloneBatch(
    items: ReadonlyArray<IBatchCloneItem>,
    mode: BatchCloneMode,
    source: BatchCloneSource = 'manual'
  ): Promise<void> {
    await this.batchCloneStore.startBatch(items, mode, source)
    await this.finalizeBatchClone()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _retryBatchCloneFailed(): Promise<void> {
    await this.batchCloneFinalization
    await this.batchCloneStore.retryFailed()
    await this.finalizeBatchClone()
  }

  /** Retry adding completed clone paths which were temporarily unavailable. */
  public async _retryBatchCloneRegistration(): Promise<void> {
    await this.finalizeBatchClone()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _dismissBatchClone(): Promise<boolean> {
    return this.batchCloneFinalization === null
      ? this.batchCloneStore.dismiss()
      : Promise.resolve(false)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _cancelBatchClone(): Promise<void> {
    return this.batchCloneStore.requestCancel()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _pauseBatchClone(): Promise<void> {
    return this.batchCloneStore.requestPause()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _resumeBatchClone(): Promise<void> {
    await this.batchCloneFinalization
    await this.batchCloneStore.resume()
    await this.finalizeBatchClone()
  }

  /** Skip a single unresolved batch item so the queue can finish. */
  public async _skipBatchCloneItem(path: string): Promise<void> {
    await this.batchCloneFinalization
    await this.batchCloneStore.skipItem(path)
    await this.finalizeBatchClone()
  }

  /** Adopt the existing folder at a review item when it already matches. */
  public async _adoptBatchCloneItem(path: string): Promise<void> {
    await this.batchCloneFinalization
    await this.batchCloneStore.adoptExistingItem(path)
    await this.finalizeBatchClone()
  }

  /** Configure account-scoped automatic clone without tying it to a dialog. */
  public _configureAutoClone(
    account: Account,
    baseDirectory: string,
    mode: BatchCloneMode,
    enabled: boolean
  ): void {
    this.autoCloneStore.configure(account, baseDirectory, mode, enabled)
  }

  /**
   * Add every successfully-cloned repository from the current batch to the
   * repository list and post a summary notification.
   */
  private finalizeBatchClone(): Promise<void> {
    if (this.batchCloneFinalization !== null) {
      return this.batchCloneFinalization
    }
    const operation = Promise.resolve().then(() =>
      this.finalizeBatchCloneOnce()
    )
    this.batchCloneFinalization = operation
    const clear = () => {
      this.batchCloneFinalization = null
    }
    void operation.then(clear, clear)
    return operation
  }

  private async finalizeBatchCloneOnce(): Promise<void> {
    const state = this.batchCloneState
    if (state === null || !state.isDone) {
      return
    }

    const clonedItems = state.items.filter(
      item => state.statuses.get(item.path)?.kind === 'done'
    )
    const clonedPaths = clonedItems.map(item => item.path)
    const unfinalizedItems = clonedItems.filter(
      item => state.statuses.get(item.path)?.finalized !== true
    )
    const unfinalizedPaths = unfinalizedItems.map(item => item.path)
    let registrationComplete = true

    const accountKeysByPath = new Map<string, string>()
    for (const item of unfinalizedItems) {
      const accountKey = state.statuses.get(item.path)?.accountKey
      if (accountKey !== undefined) {
        accountKeysByPath.set(item.path, accountKey)
      }
    }

    if (unfinalizedPaths.length > 0) {
      // The batch state is already `isDone` here, so the popup would otherwise
      // show every row complete and the overall bar at 100% while this whole
      // block runs. Publish an explicit finalizing phase instead.
      try {
        const addedRepositories = await this._addRepositories(
          unfinalizedPaths,
          accountKeysByPath,
          (completed, total, path) =>
            this.updateBatchCloneFinalizing({
              completed,
              total,
              current: Path.basename(path) || path,
              stage: 'registering',
            })
        )
        const finalizedPaths = selectRegisteredBatchClonePaths(
          unfinalizedPaths,
          addedRepositories
        )
        registrationComplete = finalizedPaths.length === unfinalizedPaths.length

        // Detect point: each freshly-registered clone may carry committed
        // cheap-LFS pointers. Finish its verified materialization before the
        // clone batch reports completion, so users don't receive a successful
        // clone summary while only pointer text is still present on disk.
        for (const [index, registered] of addedRepositories.entries()) {
          const cloneItem = matchExistingRepository(
            unfinalizedItems,
            registered.path
          )
          this.updateBatchCloneFinalizing({
            completed: index,
            total: addedRepositories.length,
            current: registered.name,
            stage: 'restoring',
          })
          await this.maybeAutoMaterializeCheapLfs(registered, {
            ...(cloneItem?.cheapLfsSelection === undefined
              ? {}
              : { cheapLfsSelection: cloneItem.cheapLfsSelection }),
            ...(cloneItem === undefined
              ? {}
              : {
                  expectedCloneUrl: cloneItem.url,
                  expectedDefaultBranch: cloneItem.defaultBranch,
                }),
          })
          // Persist only after the optional restoration settles. Registration
          // is idempotent by path, so an interrupted restore can safely resume
          // even if this repository was already added before shutdown.
          if (
            cloneItem !== undefined &&
            !(await this.batchCloneStore.markFinalized([cloneItem.path]))
          ) {
            registrationComplete = false
          }
        }
        if (registrationComplete) {
          this.statsStore.recordCloneRepository()
        }
      } finally {
        this.updateBatchCloneFinalizing(null)
      }
    }

    // A completed clone can be temporarily unavailable (for example, on a
    // disconnected external drive). Keep its journal and completion summary
    // pending until the repository list actually accepts every successful
    // path, so the visible retry action can recover it later.
    if (!registrationComplete) {
      return
    }

    if (!this.batchCloneStore.completionNotificationPending) {
      return
    }
    await this.batchCloneStore.markCompletionNotified()

    const failed = state.items.filter(
      item => state.statuses.get(item.path)?.kind === 'failed'
    ).length
    const review = state.items.filter(
      item => state.statuses.get(item.path)?.kind === 'review'
    ).length

    const body =
      failed > 0 || review > 0
        ? `Cloned ${clonedPaths.length} of ${state.items.length} repositories (${failed} failed, ${review} require review).`
        : `Cloned ${clonedPaths.length} ${
            clonedPaths.length === 1 ? 'repository' : 'repositories'
          }.`

    this.postNotification({
      kind: 'clone-batch',
      title:
        state.source === 'auto'
          ? 'Automatic clone finished'
          : 'Batch clone finished',
      body,
    })
  }

  private startBackgroundAutoCloneBatch = (
    inputs: ReadonlyArray<IBatchCloneInput>,
    baseDirectory: string,
    mode: BatchCloneMode
  ): boolean => {
    if (this.batchCloneStore.requiresAttention || inputs.length === 0) {
      return false
    }
    let items: ReadonlyArray<IBatchCloneItem>
    try {
      items = buildBatchCloneItems(inputs, baseDirectory)
    } catch (error) {
      this.emitError(error instanceof Error ? error : new Error(String(error)))
      return false
    }
    void this._cloneBatch(items, mode, 'auto').catch(error =>
      this.emitError(error instanceof Error ? error : new Error(String(error)))
    )
    return true
  }

  private isAutoCloneRepositoryTracked = (cloneURL: string): boolean => {
    if (
      this.cloningRepositoriesStore.repositories.some(repository =>
        urlsMatch(repository.url, cloneURL)
      )
    ) {
      return true
    }
    return this.repositories.some(repository => {
      if (!isRepositoryWithGitHubRepository(repository)) {
        return false
      }
      return (
        urlMatchesCloneURL(cloneURL, repository.gitHubRepository) ||
        urlsMatch(repository.gitHubRepository.htmlURL ?? '', cloneURL)
      )
    })
  }

  public async _discardChanges(
    repository: Repository,
    files: ReadonlyArray<WorkingDirectoryFileChange>,
    moveToTrash: boolean = true,
    cleanUntracked: boolean = false
  ) {
    const gitStore = this.gitStoreCache.get(repository)

    const { askForConfirmationOnDiscardChangesPermanently } = this.getState()

    try {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        gitStore.discardChanges(
          files,
          moveToTrash,
          askForConfirmationOnDiscardChangesPermanently,
          cleanUntracked
        )
      )
    } catch (error) {
      if (!(error instanceof DiscardChangesError)) {
        log.error('Failed discarding changes', error)
      }

      this.emitError(error)
      return
    }

    return this._refreshRepository(repository)
  }

  /** Stash only the chosen working-directory files as a new branch entry. */
  public async _stashChanges(
    repository: Repository,
    files: ReadonlyArray<WorkingDirectoryFileChange>
  ): Promise<void> {
    try {
      const { branchesState } = this.repositoryStateCache.get(repository)
      if (branchesState.tip.kind !== TipState.Valid || files.length === 0) {
        return
      }
      await this.createSelectedFilesStash(
        repository,
        branchesState.tip.branch,
        files
      )
    } catch (error) {
      const wrapped =
        error instanceof StashChangesError
          ? error
          : new StashChangesError(
              error instanceof Error ? error : new Error(String(error)),
              repository,
              files
            )
      log.error('Failed stashing selected changes', wrapped)
      this.emitError(wrapped)
      return
    }

    await this._refreshRepository(repository)
  }

  public async _discardChangesFromSelection(
    repository: Repository,
    filePath: string,
    diff: ITextDiff,
    selection: DiffSelection
  ) {
    const gitStore = this.gitStoreCache.get(repository)
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      gitStore.discardChangesFromSelection(filePath, diff, selection)
    )

    return this._refreshRepository(repository)
  }

  public async _startAmendingRepository(
    repository: Repository,
    commit: Commit,
    isLocalCommit: boolean,
    continueWithForcePush: boolean = false
  ) {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const repositoryState = this.repositoryStateCache.get(repository)
    const { tip } = repositoryState.branchesState
    const { askForConfirmationOnForcePush } = this.getState()

    if (
      askForConfirmationOnForcePush &&
      !continueWithForcePush &&
      !isLocalCommit &&
      tip.kind === TipState.Valid
    ) {
      return this._showPopup({
        type: PopupType.WarnForcePush,
        operation: 'Amend',
        onBegin: () => {
          this._startAmendingRepository(repository, commit, isLocalCommit, true)
        },
      })
    }

    await this._changeRepositorySection(
      repository,
      RepositorySectionTab.Changes
    )

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const gitStore = this.gitStoreCache.get(repository)
    await gitStore.prepareToAmendCommit(commit)

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    this.setRepositoryCommitToAmend(repository, commit)

    this.statsStore.increment('amendCommitStartedCount')
  }

  public async _stopAmendingRepository(repository: Repository) {
    this.setRepositoryCommitToAmend(repository, null)
  }

  private setRepositoryCommitToAmend(
    repository: Repository,
    commit: Commit | null
  ) {
    this.repositoryStateCache.update(repository, () => {
      return {
        commitToAmend: commit,
      }
    })

    this.emitUpdate()
  }

  public async _undoCommit(
    repository: Repository,
    commit: Commit,
    showConfirmationDialog: boolean
  ): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    const repositoryState = this.repositoryStateCache.get(repository)
    const { changesState, localCommitSHAs } = repositoryState
    const isWorkingDirectoryClean =
      changesState.workingDirectory.files.length === 0

    if (showConfirmationDialog && !localCommitSHAs.includes(commit.sha)) {
      return this._showPopup({
        type: PopupType.WarnUndoPushedCommit,
        repository,
        commit,
      })
    }

    // Warn the user if there are changes in the working directory
    // This warning can be disabled, except when the user tries to undo
    // a merge commit.
    if (
      showConfirmationDialog &&
      ((this.confirmUndoCommit && !isWorkingDirectoryClean) ||
        commit.isMergeCommit)
    ) {
      return this._showPopup({
        type: PopupType.WarnLocalChangesBeforeUndo,
        repository,
        commit,
        isWorkingDirectoryClean,
      })
    }

    // Make sure we show the changes after undoing the commit
    await this._changeRepositorySection(
      repository,
      RepositorySectionTab.Changes,
      true
    )

    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      gitStore.undoCommit(commit)
    )

    this.statsStore.recordCommitUndone(isWorkingDirectoryClean)

    return this._refreshRepository(repository)
  }

  public async _resetToCommit(
    repository: Repository,
    commit: Commit,
    showConfirmationDialog: boolean
  ): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    const repositoryState = this.repositoryStateCache.get(repository)
    const { changesState, localCommitSHAs } = repositoryState
    const isWorkingDirectoryClean =
      changesState.workingDirectory.files.length === 0

    if (showConfirmationDialog && !localCommitSHAs.includes(commit.sha)) {
      return this._showPopup({
        type: PopupType.WarnResetToPushedCommit,
        repository,
        commit,
      })
    }

    // Warn the user if there are changes in the working directory
    if (showConfirmationDialog && !isWorkingDirectoryClean) {
      return this._showPopup({
        type: PopupType.WarningBeforeReset,
        repository,
        commit,
      })
    }

    // Make sure we show the changes after resetting to the commit
    await this._changeRepositorySection(
      repository,
      RepositorySectionTab.Changes
    )

    await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        reset(repository, GitResetMode.Mixed, commit.sha)
      )
    )

    // this.statsStore.recordCommitUndone(isWorkingDirectoryClean)

    return this._refreshRepository(repository)
  }

  /**
   * Fetch a specific refspec for the repository.
   *
   * As this action is required to complete when viewing a Pull Request from
   * a fork, it does not opt-in to checks that prevent multiple concurrent
   * network actions. This might require some rework in the future to chain
   * these actions.
   *
   */
  public async _fetchRefspec(
    repository: Repository,
    refspec: string
  ): Promise<void> {
    return this.withCanonicalRemoteForNetwork(
      repository,
      false,
      async repository => {
        const gitStore = this.gitStoreCache.get(repository)
        const accountKey = getRepositoryCredentialAccountKey(
          this.accounts,
          repository
        )
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          gitStore.fetchRefspec(refspec, accountKey)
        )

        return this._refreshRepository(repository)
      }
    )
  }

  /**
   * Fetch all relevant remotes in the the repository.
   *
   * See gitStore.fetch for more details.
   *
   * Note that this method will not perform the fetch of the specified remote
   * if _any_ fetches or pulls are currently in-progress.
   */
  public _fetch(repository: Repository, fetchType: FetchType): Promise<void> {
    return this.withCanonicalRemoteForNetwork(
      repository,
      fetchType === FetchType.BackgroundTask,
      repository => this.performFetch(repository, fetchType),
      fetchType === FetchType.BackgroundTask
    )
  }

  /**
   * Fetch a particular remote in a repository.
   *
   * Note that this method will not perform the fetch of the specified remote
   * if _any_ fetches or pulls are currently in-progress.
   */
  private _fetchRemote(
    repository: Repository,
    remote: IRemote,
    fetchType: FetchType
  ): Promise<void> {
    return this.withCanonicalRemoteForNetwork(
      repository,
      fetchType === FetchType.BackgroundTask,
      repository => {
        const refreshedRemote = this.gitStoreCache
          .get(repository)
          .remotes.find(candidate => candidate.name === remote.name)
        if (refreshedRemote === undefined) {
          throw new Error('The selected fetch remote is no longer configured.')
        }
        return this.performFetch(repository, fetchType, [refreshedRemote])
      },
      fetchType === FetchType.BackgroundTask
    )
  }

  /**
   * Fetch all relevant remotes or one or more given remotes in the repository.
   *
   * @param remotes Optional, one or more remotes to fetch if undefined all
   *                relevant remotes will be fetched. See gitStore.fetch for
   *                more detail on what constitutes a relevant remote.
   */
  private async performFetch(
    repository: Repository,
    fetchType: FetchType,
    remotes?: IRemote[]
  ): Promise<void> {
    await this.withPushPullFetch(repository, async () => {
      const gitStore = this.gitStoreCache.get(repository)
      const accountKey = getRepositoryCredentialAccountKey(
        this.accounts,
        repository
      )

      try {
        const fetchWeight = 0.9
        const refreshWeight = 0.1
        const isBackgroundTask = fetchType === FetchType.BackgroundTask

        const progressCallback = (progress: IFetchProgress) => {
          this.updatePushPullFetchProgress(repository, {
            ...progress,
            value: progress.value * fetchWeight,
          })
        }

        if (remotes === undefined) {
          await this.withTemporaryRepositoryMutationGuard(repository, () =>
            gitStore.fetch(isBackgroundTask, progressCallback, accountKey)
          )
        } else {
          await this.withTemporaryRepositoryMutationGuard(repository, () =>
            gitStore.fetchRemotes(
              remotes,
              isBackgroundTask,
              progressCallback,
              accountKey
            )
          )
        }

        const refreshTitle = __DARWIN__
          ? 'Refreshing Repository'
          : 'Refreshing repository'

        this.updatePushPullFetchProgress(repository, {
          kind: 'generic',
          title: refreshTitle,
          description: 'Fast-forwarding branches',
          value: fetchWeight,
        })

        await this.fastForwardBranches(repository)

        this.updatePushPullFetchProgress(repository, {
          kind: 'generic',
          title: refreshTitle,
          value: fetchWeight + refreshWeight * 0.5,
        })

        // manually refresh branch protections after the push, to ensure
        // any new branch will immediately report as protected
        await this.refreshBranchProtectionState(repository)

        await this._refreshRepository(repository)

        // A fetch is the only moment the local repository learns anything
        // new about the tracked remote branch, so it's the only sensible
        // moment to re-run this local-only heuristic.
        await this.maybeShowPotentialConflictBanner(repository)

        // A distinct "fetched" cue for user-initiated fetches only; frequent
        // background fetches stay silent so they never chatter.
        if (fetchType === FetchType.UserInitiatedTask) {
          this.emitGitAudioCue('fetch')
        }
      } finally {
        this.updatePushPullFetchProgress(repository, null)

        if (fetchType === FetchType.UserInitiatedTask) {
          if (repository.gitHubRepository != null) {
            this._refreshIssues(repository.gitHubRepository)
          }
          // Detect point: a user-initiated fetch that refreshed the working
          // tree may have surfaced new cheap-LFS pointers. The detector's cheap
          // scan is the "only if new pointers appeared" guard.
          void this.maybeAutoMaterializeCheapLfs(repository)
        }
      }
    })
  }

  /**
   * The local storage key used to remember that the user asked to stop
   * seeing potential-conflict warnings for a given branch. Scoped to the
   * repository's local path and the branch name, since "ignore" is a
   * per-branch decision - the same branch name in a different clone, or a
   * different branch in the same repository, should still warn.
   */
  private getIgnorePotentialConflictKey(
    repository: Repository,
    branch: Branch
  ) {
    return `potential-conflict-ignored/${repository.path}/${branch.name}`
  }

  /**
   * A best-effort, local-only heuristic for the "R6 - proactive conflict
   * detection" idea: after a fetch brings down new commits on the current
   * branch's upstream, check whether the commits we haven't pushed yet and
   * the commits we haven't pulled yet touch any of the same files. If they
   * do, that's a reasonable (if imperfect) signal that pushing or merging
   * will produce a conflict, so we surface it before the user runs into it.
   *
   * This intentionally does not attempt to know about anyone else's
   * uncommitted work - that would require a server tracking more than this
   * repository's own git data, which is out of scope here.
   */
  private async maybeShowPotentialConflictBanner(repository: Repository) {
    const state = this.repositoryStateCache.get(repository)
    const { tip } = state.branchesState

    if (tip.kind !== TipState.Valid) {
      return
    }

    const branch = tip.branch
    if (branch.upstream === null) {
      return
    }

    if (getBoolean(this.getIgnorePotentialConflictKey(repository, branch))) {
      return
    }

    const aheadBehind = await getBranchAheadBehind(repository, branch)
    const potentialConflict = await findPotentialConflict(
      repository,
      branch,
      aheadBehind
    )

    if (potentialConflict === null) {
      return
    }

    // Don't clobber a banner the user is already looking at, and don't
    // re-show the same warning on every subsequent background fetch.
    if (
      this.currentBanner !== null &&
      this.currentBanner.type === BannerType.PotentialConflictDetected
    ) {
      return
    }

    this._setBanner({
      type: BannerType.PotentialConflictDetected,
      ourBranch: branch.name,
      theirBranch: branch.upstream,
      overlappingFiles: potentialConflict.overlappingFiles,
      onPush: () => {
        this._push(repository)
      },
      onIgnore: () => {
        setBoolean(this.getIgnorePotentialConflictKey(repository, branch), true)
      },
    })
  }

  public _endWelcomeFlow(): Promise<void> {
    this.showWelcomeFlow = false
    this.emitUpdate()

    markWelcomeFlowComplete()

    this.statsStore.recordWelcomeWizardTerminated()

    return Promise.resolve()
  }

  public _setCommitMessageFocus(focus: boolean) {
    if (this.focusCommitMessage !== focus) {
      this.focusCommitMessage = focus
      this.emitUpdate()
    }
  }

  public _setSidebarWidth(width: number): Promise<void> {
    this.sidebarWidth = { ...this.sidebarWidth, value: width }
    setNumber(sidebarWidthConfigKey, width)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _resetSidebarWidth(): Promise<void> {
    this.sidebarWidth = { ...this.sidebarWidth, value: defaultSidebarWidth }
    localStorage.removeItem(sidebarWidthConfigKey)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setBranchDropdownWidth(width: number): Promise<void> {
    this.branchDropdownWidth = { ...this.branchDropdownWidth, value: width }
    setNumber(branchDropdownWidthConfigKey, width)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _resetBranchDropdownWidth(): Promise<void> {
    this.branchDropdownWidth = {
      ...this.branchDropdownWidth,
      value: defaultBranchDropdownWidth,
    }
    localStorage.removeItem(branchDropdownWidthConfigKey)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  /**
   * Switch the repository to a different worktree. This shouldn't be called
   * directly. See `Dispatcher`.
   *
   * If the target worktree path is already registered as a separate repository,
   * that repository is selected instead of modifying the current one.
   */
  public async _switchWorktree(
    repository: Repository,
    worktree: WorktreeEntry,
    persistSelection: boolean = true
  ): Promise<Repository> {
    if (isSubmoduleRepository(repository)) {
      throw new Error(
        'Switching the active worktree is unavailable while a submodule is open temporarily.'
      )
    }

    const type = await getRepositoryType(worktree.path).catch(e => {
      log.error('Could not determine repository type', e)
      return { kind: 'missing' } as RepositoryType
    })

    if (type.kind !== 'regular' && type.kind !== 'unsafe') {
      throw new Error(
        `The worktree path '${worktree.path}' does not appear to be a valid Git repository.`
      )
    }

    // If the repository path isn't trusted we'll mark the repository as
    // missing. The missing repository view knows how to add a path to the
    // allow list.
    const missing = type.kind === 'unsafe'
    const gitDir = type.kind === 'regular' ? type.gitDir : undefined

    // Capture the main worktree while the worktree set is readable. The store
    // preserves an earlier value when this probe cannot answer.
    const mainWorktreePath =
      type.kind === 'regular'
        ? await this.findMainWorktreePath(worktree.path)
        : undefined

    const result = await this.repositoriesStore.switchWorktree(
      repository,
      worktree.path,
      missing,
      gitDir,
      mainWorktreePath
    )

    this.repositoryStateCache.seedFromWorktree(
      result.repository,
      repository,
      worktree
    )

    await this._selectRepository(result.repository, persistSelection)

    this.statsStore.increment('worktreeSwitchCount')

    return result.repository
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public _addWorktree(
    repository: Repository,
    worktreePath: string,
    options: {
      readonly createBranch?: string
      readonly commitish?: string
    }
  ): Promise<void> {
    return this.withTemporaryRepositoryMutationGuard(repository, () =>
      addWorktree(repository, worktreePath, options)
    )
  }

  /**
   * Check every selected branch out into its own linked worktree beneath the
   * repository's worktree container.
   *
   * This shouldn't be called directly. See 'Dispatcher'.
   */
  public async _checkoutBranchesAsWorktrees(
    repository: Repository,
    candidates: ReadonlyArray<IBranchWorktreeCandidate>,
    onProgress?: (progress: IBranchWorktreeProgress) => void
  ): Promise<ReadonlyArray<IBranchWorktreeResult>> {
    const results = await this.withTemporaryRepositoryMutationGuard(
      repository,
      () => checkoutBranchesAsWorktrees(repository, candidates, onProgress)
    )

    const created = results.filter(result => result.error === undefined).length
    await this.statsStore.increment('worktreeCreatedCount', created)

    await this._refreshWorktrees(repository)

    return results
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public _requestDeleteWorktree(
    repository: Repository,
    worktreePath: string
  ): void {
    this._showPopup({
      type: PopupType.DeleteWorktree,
      repository,
      worktreePath,
    })
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public async _deleteWorktree(
    repository: Repository,
    worktreePath: string,
    force?: boolean
  ): Promise<void> {
    const isDeletingCurrentWorktree = repository.path === worktreePath
    let originalWorktree: WorktreeEntry | null = null

    if (isDeletingCurrentWorktree) {
      const worktrees = await listWorktrees(repository)
      const main = worktrees.find(wt => wt.type === 'main')
      originalWorktree =
        worktrees.find(wt => wt.path === repository.path) ?? null

      if (main === undefined) {
        throw new Error('Could not find main worktree')
      }

      // Switch to the main worktree before deleting the current one since the
      // current worktree path will be deleted after the switch. Use the
      // resulting repository (with the updated path) for the subsequent
      // remove and refresh calls.
      repository = await this._switchWorktree(repository, main)
    }

    try {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        removeWorktree(repository.path, worktreePath, force)
      )
    } catch (e) {
      this._closePopup(PopupType.DeleteWorktree)
      this._closePopup(PopupType.DeleteWorktreeFailed)
      this._showPopup({
        type: PopupType.DeleteWorktreeFailed,
        repository,
        worktreePath,
        error: e,
        originalWorktree,
      })
      return
    }

    await this._refreshWorktrees(repository)
    this.statsStore.increment('worktreeDeletedCount')
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public async _moveWorktree(
    repository: Repository,
    worktreePath: string,
    newPath: string
  ): Promise<void> {
    if (
      isSubmoduleRepository(repository) &&
      worktreePathsEqual(repository.path, worktreePath)
    ) {
      throw new Error(
        'Moving the active worktree is unavailable while a submodule is open temporarily.'
      )
    }

    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      moveWorktree(repository, worktreePath, newPath)
    )

    // If the worktree being renamed is the currently selected one, switch to
    // its new path so that the subsequent refresh (and any further git calls)
    // operate on the renamed directory rather than the now non-existing one.
    if (repository.path === worktreePath) {
      const result = await this.repositoriesStore.switchWorktree(
        repository,
        newPath
      )

      // Renaming changes the repository's path and therefore its hash, which
      // is the key used by the state cache. Carry the existing state over to
      // the new identity so we don't reset the UI (e.g. a typed commit
      // message) just because the worktree was renamed.
      this.repositoryStateCache.transferState(repository, result.repository)

      await this._selectRepository(result.repository)
      await this._refreshWorktrees(result.repository)
    } else {
      await this._refreshWorktrees(repository)
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setWorktreeLocked(
    repository: Repository,
    worktreePath: string,
    locked: boolean
  ): Promise<void> {
    const worktrees = await listWorktrees(repository)
    const worktree = worktrees.find(candidate =>
      worktreePathsEqual(candidate.path, worktreePath)
    )
    if (worktree === undefined || worktree.type === 'main') {
      throw new Error('Only a registered linked worktree can be locked.')
    }
    if (worktree.isLocked === locked) {
      return
    }

    if (locked) {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        lockWorktree(repository, worktree.path)
      )
    } else {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        unlockWorktree(repository, worktree.path)
      )
    }
    await this._refreshWorktrees(repository)
  }

  /** Build a bounded maintenance preview without exposing worktree paths. */
  public async _previewWorktreeMaintenance(
    repository: Repository,
    operation: WorktreeMaintenanceOperation
  ): Promise<IWorktreeMaintenancePreview> {
    if (operation === 'prune') {
      return {
        operation,
        affectedCount: await pruneWorktrees(repository, true),
      }
    }
    if (operation === 'repair') {
      const paths = validateWorktreeRepairPaths(
        (await listWorktrees(repository)).map(worktree => worktree.path)
      )
      return {
        operation,
        affectedCount: paths.length,
      }
    }
    return assertNever(operation, `Unknown worktree maintenance: ${operation}`)
  }

  /** Revalidate and execute one reviewed worktree maintenance operation. */
  public async _runWorktreeMaintenance(
    repository: Repository,
    operation: WorktreeMaintenanceOperation
  ): Promise<IWorktreeMaintenancePreview> {
    let affectedCount = 0
    if (operation === 'prune') {
      affectedCount = await this.withTemporaryRepositoryMutationGuard(
        repository,
        () => pruneWorktrees(repository, true)
      )
      if (affectedCount > 0) {
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          pruneWorktrees(repository, false)
        )
      }
    } else if (operation === 'repair') {
      const worktrees = await listWorktrees(repository)
      const paths = validateWorktreeRepairPaths(
        worktrees.map(worktree => worktree.path)
      )
      affectedCount = paths.length
      if (affectedCount > 0) {
        await this.withTemporaryRepositoryMutationGuard(repository, () =>
          repairWorktrees(repository, paths)
        )
      }
    } else {
      return assertNever(
        operation,
        `Unknown worktree maintenance: ${operation}`
      )
    }
    await this._refreshWorktrees(repository)
    return { operation, affectedCount }
  }

  public _setWorktreeDropdownWidth(width: number): Promise<void> {
    this.worktreeDropdownWidth = {
      ...this.worktreeDropdownWidth,
      value: width,
    }
    setNumber(worktreeDropdownWidthConfigKey, width)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _resetWorktreeDropdownWidth(): Promise<void> {
    this.worktreeDropdownWidth = {
      ...this.worktreeDropdownWidth,
      value: defaultWorktreeDropdownWidth,
    }
    localStorage.removeItem(worktreeDropdownWidthConfigKey)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setPushPullButtonWidth(width: number): Promise<void> {
    this.pushPullButtonWidth = { ...this.pushPullButtonWidth, value: width }
    setNumber(pushPullButtonWidthConfigKey, width)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _resetPushPullButtonWidth(): Promise<void> {
    this.pushPullButtonWidth = {
      ...this.pushPullButtonWidth,
      value: defaultPushPullButtonWidth,
    }
    localStorage.removeItem(pushPullButtonWidthConfigKey)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setCommitSummaryWidth(width: number): Promise<void> {
    this.commitSummaryWidth = { ...this.commitSummaryWidth, value: width }
    setNumber(commitSummaryWidthConfigKey, width)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _resetCommitSummaryWidth(): Promise<void> {
    this.commitSummaryWidth = {
      ...this.commitSummaryWidth,
      value: defaultCommitSummaryWidth,
    }
    localStorage.removeItem(commitSummaryWidthConfigKey)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setCommitMessage(
    repository: Repository,
    message: ICommitMessage
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return Promise.resolve()
    }
    const gitStore = this.gitStoreCache.get(repository)
    return gitStore.setCommitMessage(message)
  }

  public async _promptOverrideWithGeneratedCommitMessage(
    repository: Repository,
    filesSelected: ReadonlyArray<WorkingDirectoryFileChange>
  ): Promise<void> {
    if (!this.confirmCommitMessageOverride) {
      // If user has disabled the confirmation, directly generate commit message
      await this._generateCommitMessage(repository, filesSelected)
      return
    }

    return this._showPopup({
      type: PopupType.GenerateCommitMessageOverrideWarning,
      repository,
      filesSelected,
    })
  }

  public _updateCommitMessageGenerationDisclaimerLastSeen(): void {
    this.commitMessageGenerationDisclaimerLastSeen = Date.now()
    setNumber(
      commitMessageGenerationDisclaimerLastSeenKey,
      this.commitMessageGenerationDisclaimerLastSeen
    )
    this.emitUpdate()
  }

  public _setCommitMessageGenerationButtonClicked(): void {
    if (!this.commitMessageGenerationButtonClicked) {
      this.commitMessageGenerationButtonClicked = true
      setBoolean(commitMessageGenerationButtonClickedKey, true)
      this.emitUpdate()
    }
  }

  public _updateCopilotConflictResolutionDisclaimerLastSeen(): void {
    this.copilotConflictResolutionDisclaimerLastSeen = Date.now()
    setNumber(
      copilotConflictResolutionDisclaimerLastSeenKey,
      this.copilotConflictResolutionDisclaimerLastSeen
    )
    this.emitUpdate()
  }

  public _incrementCopilotConflictResolutionClickCount(): void {
    this.copilotConflictResolutionClickCount++
    setNumber(
      copilotConflictResolutionClickCountKey,
      this.copilotConflictResolutionClickCount
    )
    this.emitUpdate()
  }

  public _setAlwaysUseCopilotForConflictResolution(value: boolean): void {
    this.alwaysUseCopilotForConflictResolution = value
    setBoolean(alwaysUseCopilotForConflictResolutionKey, value)
    this.emitUpdate()
  }

  private shouldAutoRouteToCopilotConflictResolution(
    repository: Repository
  ): boolean {
    return (
      this.alwaysUseCopilotForConflictResolution &&
      enableCopilotConflictResolution() &&
      getAccountForCopilotConflictResolution(this.accounts, repository) !== null
    )
  }

  private isCopilotConflictDisclaimerFresh(): boolean {
    return (
      this.copilotConflictResolutionDisclaimerLastSeen !== null &&
      offsetFromNow(-30, 'days') <=
        this.copilotConflictResolutionDisclaimerLastSeen
    )
  }

  public async _generateCommitMessage(
    repository: Repository,
    filesSelected: ReadonlyArray<WorkingDirectoryFileChange>
  ): Promise<boolean> {
    const account = getAccountForCommitMessageGeneration(
      this.accounts,
      repository
    )

    if (!account) {
      return false
    }

    this._setCommitMessageGenerationButtonClicked()

    if (
      !this.commitMessageGenerationDisclaimerLastSeen ||
      offsetFromNow(-30, 'days') >
        this.commitMessageGenerationDisclaimerLastSeen
    ) {
      await this._showPopup({
        type: PopupType.GenerateCommitMessageDisclaimer,
        repository,
        filesSelected,
      })
      return false
    }

    return this.withIsGeneratingCommitMessage(repository, async signal => {
      try {
        // If user is amending a commit, we want to use the commit
        // to amend as the base for the commit message generation.
        const commitToAmend =
          this.repositoryStateCache.get(repository)?.commitToAmend?.sha ??
          undefined
        const diff = await getFilesDiffText(
          repository,
          filesSelected,
          commitToAmend ? `${commitToAmend}^` : undefined
        )
        if (!diff || !this.isTemporaryRepositoryActive(repository)) {
          return false
        }

        let response: { readonly title: string; readonly description: string }
        if (enableCopilotSdkCommitMessageGeneration(account)) {
          const modelRequest = await this.resolveCopilotModelRequest(
            this.getSelectedCopilotModels(account)[
              'commit-message-generation'
            ] ?? null
          )
          if (!this.isTemporaryRepositoryActive(repository)) {
            return false
          }
          const rules =
            this.repositoryStateCache
              .get(repository)
              ?.changesState.currentRepoRulesInfo?.commitMessagePatterns.getRules() ??
            []
          response = await this.copilotStore.generateCommitMessage(
            account,
            diff,
            repository.path,
            modelRequest,
            rules,
            signal
          )
        } else {
          response = await API.fromAccount(account).getDiffChangesCommitMessage(
            diff
          )
        }

        if (!this.isTemporaryRepositoryActive(repository)) {
          return false
        }

        await this._setCommitMessage(repository, {
          summary: response.title,
          description: response.description,
          timestamp: Date.now(),
          generatedByCopilot: true,
        })

        this.statsStore.increment('generateCommitMessageCount')
      } catch (e) {
        if (e instanceof CommitMessageGenerationCancelledError) {
          return false
        }

        this.emitError(
          new ErrorWithMetadata(e, {
            repository,
          })
        )
        return false
      }

      return true
    })
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public async _cancelGenerateCommitMessage(
    repository: Repository
  ): Promise<void> {
    const state = this.repositoryStateCache.get(repository)
    const abortController = state.commitMessageGenerationAbortController
    if (!state.isGeneratingCommitMessage || abortController === null) {
      return
    }

    abortController.abort()
  }

  /**
   * Extract display labels and git refs for both sides of a conflict.
   */
  private async getConflictLabelsAndRefs(
    repository: Repository,
    conflictState: ConflictState,
    multiCommitOperationState: IMultiCommitOperationState | null
  ): Promise<{
    readonly ourLabel: string
    readonly theirLabel: string
    readonly ourRef: string | undefined
    readonly theirRef: string | undefined
  }> {
    if (isMergeConflictState(conflictState)) {
      const theirBranch = await this.getMergeConflictsTheirBranch(
        repository,
        false,
        multiCommitOperationState
      )
      return {
        ourLabel: conflictState.currentBranch,
        ourRef: conflictState.currentBranch,
        theirLabel: theirBranch ?? 'incoming branch',
        theirRef: theirBranch,
      }
    }

    if (isRebaseConflictState(conflictState)) {
      return {
        ourLabel: conflictState.baseBranch ?? 'current branch',
        ourRef: conflictState.baseBranch,
        theirLabel: conflictState.targetBranch,
        theirRef: conflictState.targetBranch,
      }
    }

    if (isCherryPickConflictState(conflictState)) {
      const sourceBranch =
        multiCommitOperationState !== null &&
        multiCommitOperationState.operationDetail.kind ===
          MultiCommitOperationKind.CherryPick &&
        multiCommitOperationState.operationDetail.sourceBranch !== null
          ? multiCommitOperationState.operationDetail.sourceBranch.name
          : undefined

      return {
        ourLabel: conflictState.targetBranchName,
        ourRef: conflictState.targetBranchName,
        theirLabel: sourceBranch ?? 'cherry-picked commit',
        theirRef: sourceBranch,
      }
    }

    return assertNever(conflictState, 'Unsupported conflict kind')
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public async _resolveConflictsWithCopilot(
    repository: Repository,
    onProgress?: (progress: IConflictResolutionProgress) => void,
    signal?: AbortSignal
  ): Promise<{
    readonly resolutions: ReadonlyArray<IFileResolution>
    readonly summary: ICopilotResolutionSummary
    readonly skippedFiles: ReadonlyArray<ICopilotSkippedFile>
  } | null> {
    if (
      !enableCopilotConflictResolution() ||
      signal?.aborted ||
      !this.isTemporaryRepositoryActive(repository)
    ) {
      return null
    }

    const account = getAccountForCopilotConflictResolution(
      this.accounts,
      repository
    )

    if (!account) {
      return null
    }

    const totalTimer = startTimer('resolve conflicts with Copilot', repository)

    try {
      const state = this.repositoryStateCache.get(repository)
      const { conflictState } = state.changesState

      if (conflictState === null) {
        log.warn(
          'AppStore: resolveConflictsWithCopilot called with no active conflict state'
        )
        return null
      }

      const labelsTimer = startTimer('gather conflict labels', repository)
      const labels = await this.getConflictLabelsAndRefs(
        repository,
        conflictState,
        state.multiCommitOperationState
      )
      labelsTimer.done()
      if (signal?.aborted || !this.isTemporaryRepositoryActive(repository)) {
        return null
      }

      const conflictedFiles = getConflictedFiles(
        state.changesState.workingDirectory,
        conflictState.manualResolutions
      )

      if (conflictedFiles.length === 0) {
        log.warn(
          'AppStore: resolveConflictsWithCopilot called with no conflicted files'
        )
        return null
      }

      log.info(
        `[Timing] resolving ${conflictedFiles.length} conflicted file(s)`
      )

      const captureStageFingerprints = async () =>
        new Map(
          await Promise.all(
            conflictedFiles.map(
              async (file): Promise<[string, string]> => [
                file.path,
                await this.getCopilotConflictStageFingerprint(
                  repository,
                  file.path
                ),
              ]
            )
          )
        )
      const generationStagesBefore = await captureStageFingerprints()
      if ([...generationStagesBefore.values()].some(value => value === '')) {
        log.warn(
          'AppStore: Copilot conflict resolution stages were unavailable before context capture'
        )
        return null
      }

      const context = await this.gatherConflictResolutionContext(
        repository,
        labels,
        conflictedFiles,
        state,
        signal
      )
      const generationStagesAfter = await captureStageFingerprints()
      const stagesChangedDuringCapture = conflictedFiles.some(
        file =>
          generationStagesBefore.get(file.path) !==
          generationStagesAfter.get(file.path)
      )
      if (stagesChangedDuringCapture) {
        log.warn(
          'AppStore: Copilot conflict resolution stages changed during context capture'
        )
        return null
      }

      const contextWithStages: IConflictResolutionContext = {
        ...context,
        files: await Promise.all(
          context.files.map(async file => ({
            ...file,
            stageFingerprint: generationStagesBefore.get(file.path),
          }))
        ),
      }
      if (signal?.aborted || !this.isTemporaryRepositoryActive(repository)) {
        return null
      }

      const resolveTimer = startTimer(
        'copilotStore.resolveConflicts',
        repository
      )
      const modelRequest = await this.resolveCopilotModelRequest(
        this.getSelectedCopilotModels(account)['conflict-resolution'] ?? null
      )
      if (signal?.aborted || !this.isTemporaryRepositoryActive(repository)) {
        return null
      }
      try {
        const result = await this.copilotStore.resolveConflicts(
          account,
          contextWithStages,
          repository.path,
          modelRequest,
          onProgress,
          signal,
          undefined,
          repository.id
        )
        if (signal?.aborted || !this.isTemporaryRepositoryActive(repository)) {
          return null
        }

        // The model can only cite data we placed in the prompt, so resolving
        // its references is a simple lookup against the gathered context —
        // no re-fetching or re-hydration required. When the model cites
        // nothing, fall back to the most informative item we gathered so the
        // "Context" list always traces the conflict to at least one source.
        const cited = selectReferencedContext(result.references, context)
        const references =
          cited.length > 0 ? cited : fallbackReferencedContext(context)

        const skippedFiles = context.files.flatMap(file =>
          file.skippedReason === undefined
            ? []
            : [{ path: file.path, reason: file.skippedReason }]
        )
        // Bind each generated file to the exact conflict status and bytes
        // reviewed for it. The apply path re-reads both immediately before
        // writing so an external or manual resolution is never overwritten.
        const statusByPath = new Map(
          conflictedFiles.map(file => [file.path, file.status])
        )
        const contextByPath = new Map(
          contextWithStages.files.map(file => [file.path, file])
        )
        const resolutions = result.resolutions.map(resolution => {
          const sourceContext = contextByPath.get(resolution.path)
          const sourceStatus = statusByPath.get(resolution.path)
          if (
            sourceContext?.rawContent === undefined ||
            sourceStatus === undefined ||
            sourceContext.stageFingerprint === undefined ||
            sourceContext.stageFingerprint === ''
          ) {
            return resolution
          }

          return {
            ...resolution,
            conflictGeneration: {
              contentHash: hashCopilotConflictContent(sourceContext.rawContent),
              stageFingerprint: sourceContext.stageFingerprint,
              conflictType: 'text' as const,
            },
          }
        })

        return {
          resolutions,
          summary: {
            markdown: result.summary,
            ourLabel: labels.ourLabel,
            theirLabel: labels.theirLabel,
            references,
          },
          skippedFiles,
        }
      } finally {
        resolveTimer.done()
      }
    } catch (e) {
      // A user-initiated cancellation isn't a failure — don't log it as one.
      if (signal?.aborted) {
        log.info('AppStore: Copilot conflict resolution aborted by user')
        return null
      }
      log.warn('AppStore: Copilot conflict resolution failed', e)
      return null
    } finally {
      totalTimer.done()
    }
  }

  /**
   * R9 "compose commits with AI": ask the AI provider to propose a rebase
   * plan reorganizing a reviewed set of commits. This shouldn't be called
   * directly. See `Dispatcher.proposeComposeCommitsPlan`.
   *
   * Every request goes through {@link evaluateAIAdminGate} and a freshly
   * issued {@link issueAISecurityPolicyAuthorization} first — a denied gate
   * or an unresolvable account fails closed with a denial reason and never
   * reaches the AI provider. The returned plan only ever covers the exact
   * `commits` passed in; it is meant to prefill the interactive-rebase
   * editor for the user to review and edit, never to execute automatically.
   */
  public async _proposeComposeCommitsPlan(
    repository: Repository,
    commits: ReadonlyArray<Commit>,
    signal?: AbortSignal
  ): Promise<
    | {
        readonly kind: 'plan'
        readonly plan: IInteractiveRebasePlan
        readonly summary: string | null
      }
    | { readonly kind: 'denied'; readonly reason: string }
  > {
    if (commits.length === 0) {
      return { kind: 'denied', reason: 'There are no commits to compose.' }
    }

    const account = getAccountForComposeCommitsWithAI(this.accounts, repository)
    if (account === undefined) {
      return {
        kind: 'denied',
        reason:
          'No signed-in account is eligible to use AI for this repository.',
      }
    }

    const providerBinding = getConflictResolutionAIProviderBinding(
      account,
      undefined
    )
    if (providerBinding === null) {
      return {
        kind: 'denied',
        reason: 'Could not determine an AI provider for this account.',
      }
    }

    const adminGate = evaluateAIAdminGate({
      feature: 'commit-composition',
      repositoryId: repository.id,
      repositoryPath: repository.path,
      filePaths: [],
      providerKind: providerBinding.kind,
    })
    if (!adminGate.allowed) {
      return { kind: 'denied', reason: adminGate.reason }
    }

    const policyAuthorization = issueAISecurityPolicyAuthorization(
      'commit-composition',
      repository.id,
      repository.path,
      [],
      providerBinding,
      ['metadata']
    )
    if (policyAuthorization === null) {
      return {
        kind: 'denied',
        reason: 'Could not authorize this AI request.',
      }
    }

    try {
      const result = await this.copilotStore.proposeComposeCommitsPlan(
        account,
        repository.path,
        commits.map(commit => ({
          commitId: commit.sha,
          subject: commit.summary,
          body: commit.body,
        })),
        undefined,
        signal,
        policyAuthorization,
        repository.id
      )
      return { kind: 'plan', plan: result.plan, summary: result.summary }
    } catch (e) {
      if (signal?.aborted) {
        log.info('AppStore: Compose-commits plan proposal aborted by user')
        return {
          kind: 'denied',
          reason: 'The AI request was cancelled.',
        }
      }
      log.warn('AppStore: Compose-commits plan proposal failed', e)
      return {
        kind: 'denied',
        reason:
          e instanceof Error
            ? e.message
            : 'The AI provider could not propose a plan.',
      }
    }
  }

  /**
   * R10 "Summarize past changes with AI": build the reviewed evidence for a
   * plain-language explanation of the given commits, then ask Copilot to
   * explain them. This shouldn't be called directly. See
   * `Dispatcher.summarizeCommitsWithAI`.
   *
   * Every request goes through {@link evaluateAIAdminGate} and a freshly
   * issued {@link issueAISecurityPolicyAuthorization} first — a denied gate
   * or an unresolvable account fails closed with a denial reason and never
   * reaches the AI provider.
   *
   * Line-added/deleted counts are marked "unavailable" for every file: the
   * app's commit changed-files lookup only exposes changeset-wide totals
   * today, not a genuine per-file breakdown, and the reviewed-evidence
   * contract (`change-summary-model.ts`) requires reporting missing facts
   * honestly rather than fabricating them.
   */
  public async _summarizeCommitsWithAI(
    repository: Repository,
    commits: ReadonlyArray<Commit>,
    signal?: AbortSignal
  ): Promise<
    | { readonly kind: 'result'; readonly result: IChangeSummaryResult }
    | { readonly kind: 'denied'; readonly reason: string }
  > {
    if (commits.length === 0) {
      return { kind: 'denied', reason: 'There are no commits to summarize.' }
    }

    const account = getAccountForCopilotConflictResolution(
      this.accounts,
      repository
    )
    if (account === undefined) {
      return {
        kind: 'denied',
        reason:
          'No signed-in account is eligible to use AI for this repository.',
      }
    }

    const providerBinding = getConflictResolutionAIProviderBinding(
      account,
      undefined
    )
    if (providerBinding === null) {
      return {
        kind: 'denied',
        reason: 'Could not determine an AI provider for this account.',
      }
    }

    const adminGate = evaluateAIAdminGate({
      feature: 'commit-summary',
      repositoryId: repository.id,
      repositoryPath: repository.path,
      filePaths: [],
      providerKind: providerBinding.kind,
    })
    if (!adminGate.allowed) {
      return { kind: 'denied', reason: adminGate.reason }
    }

    const policyAuthorization = issueAISecurityPolicyAuthorization(
      'commit-summary',
      repository.id,
      repository.path,
      [],
      providerBinding,
      ['metadata', 'path']
    )
    if (policyAuthorization === null) {
      return { kind: 'denied', reason: 'Could not authorize this AI request.' }
    }

    const reviewCommits = await Promise.all(
      commits.map(async commit => {
        let files: ReadonlyArray<{ readonly path: string }> = []
        try {
          const changeset = await getChangedFiles(repository, commit.sha)
          files = changeset.files
        } catch {
          files = []
        }

        return {
          commitId: commit.sha,
          author:
            commit.author.name.length > 0
              ? ({ availability: 'value', value: commit.author.name } as const)
              : ({ availability: 'unavailable' } as const),
          authoredAt: Number.isNaN(commit.author.date.getTime())
            ? ({ availability: 'unavailable' } as const)
            : ({
                availability: 'value',
                value: commit.author.date.toISOString(),
              } as const),
          subject:
            commit.summary.length > 0
              ? ({ availability: 'value', value: commit.summary } as const)
              : ({ availability: 'value', value: '(no subject)' } as const),
          files: files.map(file => ({
            path: file.path,
            addedLines: { availability: 'unavailable' } as const,
            deletedLines: { availability: 'unavailable' } as const,
          })),
        }
      })
    )

    if (signal?.aborted) {
      return { kind: 'denied', reason: 'The AI request was cancelled.' }
    }

    let review: IChangeSummaryReview
    try {
      review = createChangeSummaryReview({
        authorization: {
          version: 1,
          authorizationId: `r14-authorization-v1:${policyAuthorization.trustedMainProcess.verifiedPolicyDigest}`,
          evidenceId: `r14-evidence-v1:${policyAuthorization.trustedMainProcess.verifiedPolicyDigest}`,
        },
        commits: reviewCommits,
      })
    } catch (e) {
      log.warn('AppStore: Could not build commit-summary review evidence', e)
      return {
        kind: 'denied',
        reason: 'Could not build reviewed evidence for these commits.',
      }
    }

    try {
      const result = await this.copilotStore.summarizeCommits(
        account,
        review,
        repository.path,
        undefined,
        policyAuthorization,
        repository.id,
        signal
      )
      return { kind: 'result', result }
    } catch (e) {
      if (signal?.aborted) {
        log.info('AppStore: Commit summary generation aborted by user')
        return { kind: 'denied', reason: 'The AI request was cancelled.' }
      }
      log.warn('AppStore: Commit summary generation failed', e)
      return {
        kind: 'denied',
        reason:
          e instanceof Error
            ? e.message
            : 'The AI provider could not summarize these commits.',
      }
    }
  }

  /**
   * R12 "Suggest a fix" (#129): propose one AI-generated pull request review
   * suggestion for the file/line/diff-hunk the reviewer selected inside the
   * in-app PR review composer. This shouldn't be called directly. See
   * `Dispatcher.suggestPullRequestReviewCodeChangeWithAI`.
   *
   * Every request goes through {@link evaluateAIAdminGate} and a freshly
   * issued {@link issueAISecurityPolicyAuthorization} first — a denied gate
   * or an unresolvable account fails closed with a denial reason and never
   * reaches the AI provider. The model only ever sees the one diff hunk the
   * caller supplies, never the rest of the repository. The returned
   * replacement text is untrusted model output: the caller must still run it
   * through `createGitHubPullRequestSuggestionBody` before it can be queued
   * or posted, exactly like a human-written suggestion.
   */
  public async _suggestPullRequestReviewCodeChangeWithAI(
    repository: Repository,
    path: string,
    diffHunk: string,
    selectedLine: number,
    instruction: string,
    signal?: AbortSignal
  ): Promise<
    | {
        readonly kind: 'result'
        readonly replacement: string
        readonly explanation: string
      }
    | { readonly kind: 'denied'; readonly reason: string }
  > {
    if (diffHunk.trim().length === 0) {
      return {
        kind: 'denied',
        reason: 'Select a file and line with a diff to suggest a fix for.',
      }
    }

    const account = getAccountForCopilotConflictResolution(
      this.accounts,
      repository
    )
    if (account === undefined) {
      return {
        kind: 'denied',
        reason:
          'No signed-in account is eligible to use AI for this repository.',
      }
    }

    const providerBinding = getConflictResolutionAIProviderBinding(
      account,
      undefined
    )
    if (providerBinding === null) {
      return {
        kind: 'denied',
        reason: 'Could not determine an AI provider for this account.',
      }
    }

    const adminGate = evaluateAIAdminGate({
      feature: 'pr-review-suggestion',
      repositoryId: repository.id,
      repositoryPath: repository.path,
      filePaths: [path],
      providerKind: providerBinding.kind,
    })
    if (!adminGate.allowed) {
      return { kind: 'denied', reason: adminGate.reason }
    }

    const policyAuthorization = issueAISecurityPolicyAuthorization(
      'pr-review-suggestion',
      repository.id,
      repository.path,
      [path],
      providerBinding,
      ['path', 'diff', 'code']
    )
    if (policyAuthorization === null) {
      return { kind: 'denied', reason: 'Could not authorize this AI request.' }
    }

    if (signal?.aborted) {
      return { kind: 'denied', reason: 'The AI request was cancelled.' }
    }

    try {
      const candidate = await this.copilotStore.suggestCodeChange(
        account,
        { path, diffHunk, selectedLine, instruction },
        repository.path,
        undefined,
        policyAuthorization,
        repository.id,
        signal
      )
      return {
        kind: 'result',
        replacement: candidate.replacement,
        explanation: candidate.explanation,
      }
    } catch (e) {
      if (signal?.aborted) {
        log.info('AppStore: PR review suggestion generation aborted by user')
        return { kind: 'denied', reason: 'The AI request was cancelled.' }
      }
      log.warn('AppStore: PR review suggestion generation failed', e)
      return {
        kind: 'denied',
        reason:
          e instanceof Error
            ? e.message
            : 'The AI provider could not suggest a change for this line.',
      }
    }
  }

  /**
   * R9 "compose commits with AI": execute an already-reviewed and
   * confirmed rebase plan. This shouldn't be called directly. See
   * `Dispatcher.executeComposeCommitsPlan`.
   *
   * Callers must have already shown the confirmation step (final commit
   * list, and an explicit pushed-history warning when applicable) — this
   * method performs no AI call and no confirmation of its own, only the
   * real `git rebase -i` run.
   */
  public async _executeComposeCommitsPlan(
    repository: Repository,
    plan: IInteractiveRebasePlan
  ): Promise<RebaseResult> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return RebaseResult.Error
    }

    const progressCallback =
      this.getMultiCommitOperationProgressCallBack(repository)
    const gitStore = this.gitStoreCache.get(repository)
    const result = await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        executeComposeCommitsPlan(repository, plan, progressCallback)
      )
    )

    await this._refreshRepository(repository)

    return result ?? RebaseResult.Error
  }

  /**
   * Gather the full, display-ready context for a Copilot conflict
   * resolution in a single pass: the conflicted file hunks, the recent
   * commits from both sides (with remote-reachability and github.com
   * links), and the pull requests we can associate with each side.
   *
   * This is the one place context is collected. The same object feeds the
   * Copilot prompt *and* the dialog's summary card, so there's no second
   * pass to re-hydrate the model's cited references.
   *
   * Pull requests are resolved local-cache-first; only numbers we can't
   * find locally are fetched from the API (capped, best-effort) so a
   * merged PR's title and body still reach the prompt.
   */
  private async getCopilotConflictStageFingerprint(
    repository: Repository,
    path: string
  ): Promise<string> {
    return fingerprintCopilotConflictStages(
      path,
      await this.getCopilotConflictStageEntries(repository, path)
    )
  }

  private async getCopilotConflictStageEntries(
    repository: Repository,
    path: string
  ): Promise<ReadonlyArray<ICopilotConflictStageEntry>> {
    const result = await git(
      ['ls-files', '-u', '-z', '--', `:(literal)${path}`],
      repository.path,
      'copilotConflictStages'
    )
    const entries: ReadonlyArray<ICopilotConflictStageEntry> =
      parseNulTerminatedIndexEntries(result.stdout)
    return entries
  }

  private async gatherConflictResolutionContext(
    repository: Repository,
    labels: {
      readonly ourLabel: string
      readonly theirLabel: string
      readonly ourRef: string | undefined
      readonly theirRef: string | undefined
    },
    conflictedFiles: ReadonlyArray<WorkingDirectoryFileChange>,
    state: IRepositoryState,
    signal?: AbortSignal
  ): Promise<IConflictResolutionContext> {
    const filesWithDeleteInfo = conflictedFiles.map(file => {
      const deletedSide = getDeletedSideFromStatus(file)
      return deletedSide === undefined
        ? { path: file.path }
        : { path: file.path, deletedSide }
    })

    const contextTimer = startTimer('build conflict context', repository)
    const fileContext = await buildConflictContext(
      labels.ourLabel,
      labels.theirLabel,
      repository.path,
      filesWithDeleteInfo
    )
    contextTimer.done()
    if (signal?.aborted || !this.isTemporaryRepositoryActive(repository)) {
      throw new Error('Copilot conflict resolution cancelled.')
    }

    // Best-effort enrichment — never block resolution on these.
    const commitContextTimer = startTimer('gather commit context', repository)
    const commitContext =
      labels.ourRef && labels.theirRef
        ? await gatherCommitContext(
            repository,
            labels.ourRef,
            labels.theirRef
          ).catch(() => null)
        : null
    commitContextTimer.done()
    if (signal?.aborted || !this.isTemporaryRepositoryActive(repository)) {
      throw new Error('Copilot conflict resolution cancelled.')
    }

    const ghRepo = isRepositoryWithGitHubRepository(repository)
      ? repository.gitHubRepository
      : null

    // Treat a commit as "on the remote" when it isn't in the git store's
    // local-only set. localCommitSHAs tracks current-branch commits that
    // haven't been pushed yet, so anything else (most notably theirs-side
    // commits that arrived via fetch) is safe to link to github.com.
    const localShas = new Set(
      this.gitStoreCache.get(repository).localCommitSHAs
    )
    const toContextCommit = (commit: Commit): IConflictContextCommit => ({
      sha: commit.sha,
      shortSha: commit.shortSha,
      summary: commit.summary,
      isOnRemote: !localShas.has(commit.sha),
    })

    const currentPullRequest = state.branchesState.currentPullRequest
    const seededPullRequests = new Map<number, IConflictContextPullRequest>()
    if (currentPullRequest !== null) {
      // The current branch's own PR is authoritative from app state and may
      // be merged/closed (and thus absent from the open-PR cache), so seed
      // it directly rather than looking it up.
      seededPullRequests.set(currentPullRequest.pullRequestNumber, {
        number: currentPullRequest.pullRequestNumber,
        title: currentPullRequest.title,
        body: currentPullRequest.body,
      })
    }

    // Mine PR references from *both* sides' commits. Ours-vs-theirs is not a
    // reliable proxy for "which side carries the PRs" — a rebase, for
    // instance, makes ours the branch you're landing onto — so we gather
    // symmetrically and let the model decide what's material.
    const allPrNumbers = new Set<number>([
      ...seededPullRequests.keys(),
      ...extractPullRequestNumbersFromCommits(commitContext?.ourCommits ?? []),
      ...extractPullRequestNumbersFromCommits(
        commitContext?.theirCommits ?? []
      ),
    ])

    const resolved = await this.resolvePullRequestContexts(
      repository,
      ghRepo,
      [...allPrNumbers],
      seededPullRequests
    )
    if (signal?.aborted || !this.isTemporaryRepositoryActive(repository)) {
      throw new Error('Copilot conflict resolution cancelled.')
    }

    // Build a deterministic flat list from the input number order.
    const pullRequests = [...allPrNumbers]
      .map(n => resolved.get(n))
      .filter((pr): pr is IConflictContextPullRequest => pr !== undefined)

    return {
      ...fileContext,
      pullRequests,
      ourCommits: (commitContext?.ourCommits ?? []).map(toContextCommit),
      theirCommits: (commitContext?.theirCommits ?? []).map(toContextCommit),
    }
  }

  /**
   * Resolve a set of pull-request numbers into display-ready context,
   * preferring the local cache and falling back to the API for any missing
   * (e.g. merged PRs no longer in the open-PR cache). Capped and
   * best-effort: failures are logged or skipped. `seeded` entries are
   * treated as already resolved and never re-fetched.
   */
  private async resolvePullRequestContexts(
    repository: Repository,
    ghRepo: GitHubRepository | null,
    numbers: ReadonlyArray<number>,
    seeded: ReadonlyMap<number, IConflictContextPullRequest>
  ): Promise<Map<number, IConflictContextPullRequest>> {
    const byNumber = new Map<number, IConflictContextPullRequest>(seeded)

    const lookups = numbers
      .filter(n => !byNumber.has(n))
      .slice(0, MaxPullRequestLookups)
    if (lookups.length === 0 || !isRepositoryWithGitHubRepository(repository)) {
      return byNumber
    }

    try {
      const allPRs = await this.pullRequestCoordinator.getAllPullRequests(
        repository
      )
      for (const pr of findPullRequestsByNumbers(lookups, allPRs)) {
        byNumber.set(pr.pullRequestNumber, {
          number: pr.pullRequestNumber,
          title: pr.title,
          body: pr.body,
        })
      }
    } catch (e) {
      log.warn('AppStore: failed to read conflict-side PRs from local cache', e)
    }

    // Fetch anything still missing from the API so merged PRs (no longer in
    // the open-PR cache) still contribute their title and body.
    const missing = lookups.filter(n => !byNumber.has(n))
    if (missing.length > 0 && ghRepo) {
      const account = getAccountForRepository(this.accounts, repository)
      if (account !== null) {
        const api = API.fromAccount(account)
        await Promise.all(
          missing.map(async prNumber => {
            try {
              const apiPr = await api.fetchPullRequest(
                ghRepo.owner.login,
                ghRepo.name,
                String(prNumber)
              )
              if (apiPr) {
                byNumber.set(prNumber, {
                  number: prNumber,
                  title: apiPr.title,
                  body: apiPr.body,
                })
              }
            } catch {
              // Best-effort — skip PRs we can't fetch.
            }
          })
        )
      }
    }

    return byNumber
  }

  /**
   * Pre-flight entry point for Copilot conflict resolution invoked from
   * the manual conflicts dialog's "Resolve with Copilot" button.
   *
   * Verifies a Copilot-enabled account exists, sets the first-click flag,
   * and gates on the AI-tool disclaimer (shown on first use and again
   * every 30 days). On clean pass, transitions the multi-commit-operation
   * step to the loading interstitial and kicks off
   * `_startCopilotConflictResolution`.
   *
   * This shouldn't be called directly. See `Dispatcher`.
   */
  public async _attemptCopilotConflictResolution(
    repository: Repository
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const state = this.repositoryStateCache.get(repository)
    const { multiCommitOperationState } = state
    if (multiCommitOperationState === null) {
      return
    }

    const { step } = multiCommitOperationState
    if (step.kind !== MultiCommitOperationStepKind.ShowConflicts) {
      return
    }

    const account = getAccountForCopilotConflictResolution(
      this.accounts,
      repository
    )

    if (!account) {
      return
    }

    // Track that the user has clicked the entry point so we can hide the
    // "New" call-to-action bubble and nudge after 5 uses.
    this._incrementCopilotConflictResolutionClickCount()

    // First-use disclaimer + periodic re-confirmation. Mirrors the
    // commit-message-generation pattern.
    if (
      !this.copilotConflictResolutionDisclaimerLastSeen ||
      offsetFromNow(-30, 'days') >
        this.copilotConflictResolutionDisclaimerLastSeen
    ) {
      await this._showPopup({
        type: PopupType.CopilotConflictResolutionDisclaimer,
        repository,
      })
      if (!this.isTemporaryRepositoryActive(repository)) {
        return
      }
      return
    }

    // Nudge the user to enable "always use Copilot" after 5 clicks.
    if (
      !this.alwaysUseCopilotForConflictResolution &&
      this.copilotConflictResolutionClickCount === 5
    ) {
      await this._showPopup({
        type: PopupType.CopilotConflictResolutionAlwaysNudge,
        repository,
      })
      if (!this.isTemporaryRepositoryActive(repository)) {
        return
      }
      return
    }

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    // Transition to the loading interstitial and start the resolution.
    const { conflictState } = step
    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        step: {
          kind: MultiCommitOperationStepKind.ShowCopilotConflictsLoading,
          conflictState,
        },
        useCopilotConflictResolution: true,
      })
    )
    this.emitUpdate()

    return this._startCopilotConflictResolution(repository)
  }

  /**
   * Orchestrate Copilot conflict resolution: call the API, emit progress
   * updates, and transition to the result dialog on success. File writes are
   * deferred until the user confirms (see _applyCopilotConflictResolutions).
   *
   * This shouldn't be called directly. See `Dispatcher`.
   */
  public async _startCopilotConflictResolution(
    repository: Repository
  ): Promise<void> {
    const state = this.repositoryStateCache.get(repository)
    const { multiCommitOperationState } = state
    if (multiCommitOperationState === null) {
      return
    }

    const { step } = multiCommitOperationState
    if (
      step.kind !== MultiCommitOperationStepKind.ShowCopilotConflictsLoading
    ) {
      return
    }

    const { conflictState } = step

    // Controller used to actually cancel the in-flight SDK turn when the user
    // clicks "Stop" (see _abortCopilotConflictResolution).
    const abortController = new AbortController()
    const copilotResolutionModel = getConflictResolutionModelDisplay(
      this.getSelectedCopilotModels(
        getAccountForCopilotConflictResolution(this.accounts, repository) ??
          Account.anonymous()
      )['conflict-resolution'] ?? null,
      this.copilotModels,
      this.byokProviders
    )
    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        copilotResolutionAbortController: abortController,
        copilotResolutionModel,
      })
    )

    // Only the run that owns this controller may mutate Copilot resolution
    // state. Guards against a stale run (still unwinding after the user
    // cancelled and restarted) clobbering the controller, progress, or result
    // of the newer run.
    const ownsCurrentRun = () =>
      this.isTemporaryRepositoryActive(repository) &&
      this.repositoryStateCache.get(repository).multiCommitOperationState
        ?.copilotResolutionAbortController === abortController

    this.statsStore.increment('initiateResolveConflictsWithCopilotCount')
    const resolveStartTime = performance.now()

    try {
      const result = await this._resolveConflictsWithCopilot(
        repository,
        progress => {
          // Bail if user cancelled while the request was in-flight, or if a
          // newer run has taken over.
          if (!this.isTemporaryRepositoryActive(repository)) {
            return
          }
          const current = this.repositoryStateCache.get(repository)
          const mcoState = current.multiCommitOperationState
          if (
            mcoState === null ||
            mcoState.step.kind !==
              MultiCommitOperationStepKind.ShowCopilotConflictsLoading ||
            !ownsCurrentRun()
          ) {
            return
          }
          if (__DEV__ && progress.reasoningSnippet !== undefined) {
            log.info(
              `[Copilot SDK] app-store progress snippet: ${progress.reasoningSnippet}`
            )
          }
          this.repositoryStateCache.updateMultiCommitOperationState(
            repository,
            () => ({ copilotResolutionProgress: progress })
          )
          this.emitUpdate()
        },
        abortController.signal
      )

      // The user stopped the resolution. The loading dialog has already
      // navigated back to the conflicts list, so just clear the in-flight
      // state without surfacing an error.
      if (abortController.signal.aborted) {
        if (ownsCurrentRun()) {
          this.repositoryStateCache.updateMultiCommitOperationState(
            repository,
            () => ({
              copilotResolutionProgress: null,
              copilotResolutionAbortController: null,
            })
          )
          this.emitUpdate()
        }
        return
      }

      // A newer run took over while we were awaiting — let it own the outcome.
      if (!ownsCurrentRun()) {
        return
      }

      // Re-check state: user may have cancelled during the await
      const currentState = this.repositoryStateCache.get(repository)
      const currentMco = currentState.multiCommitOperationState
      if (currentMco === null) {
        return
      }

      // The user can navigate to ConfirmAbort while we're awaiting the
      // resolution. If they came from the loading step, we still want
      // the resolution to be available when they click "Return to
      // conflicts" — store the result and rewrite the return target
      // so they land on the result dialog rather than an empty
      // ShowCopilotConflicts step.
      const currentStep = currentMco.step
      const isStillLoading =
        currentStep.kind ===
        MultiCommitOperationStepKind.ShowCopilotConflictsLoading
      const isConfirmAbortFromLoading =
        currentStep.kind === MultiCommitOperationStepKind.ConfirmAbort &&
        currentStep.returnToStepKind ===
          MultiCommitOperationStepKind.ShowCopilotConflictsLoading

      if (!isStillLoading && !isConfirmAbortFromLoading) {
        return
      }

      if (result === null) {
        throw new Error('Copilot conflict resolution returned no results')
      }

      if (isConfirmAbortFromLoading) {
        // Stash the result and update the return target so the user
        // lands on the result dialog if they cancel the abort.
        this.repositoryStateCache.updateMultiCommitOperationState(
          repository,
          () => ({
            step: {
              kind: MultiCommitOperationStepKind.ConfirmAbort,
              conflictState,
              returnToStepKind:
                MultiCommitOperationStepKind.ShowCopilotConflicts,
            },
            copilotResolutions: result.resolutions,
            copilotResolutionSummary: result.summary,
            copilotSkippedFiles: result.skippedFiles,
            copilotResolutionProgress: null,
            copilotResolutionAbortController: null,
          })
        )

        this.emitUpdate()
        return
      }

      // Store resolutions and transition to the result dialog.
      // Files are NOT written to disk yet — that happens when the user
      // clicks "Continue Merge" (see _applyCopilotConflictResolutions).
      this.repositoryStateCache.updateMultiCommitOperationState(
        repository,
        () => ({
          step: {
            kind: MultiCommitOperationStepKind.ShowCopilotConflicts,
            conflictState,
          },
          copilotResolutions: result.resolutions,
          copilotResolutionSummary: result.summary,
          copilotSkippedFiles: result.skippedFiles,
          copilotResolutionProgress: null,
          copilotResolutionAbortController: null,
        })
      )

      this.emitUpdate()

      // Record resolution timing buckets
      const elapsedSeconds = (performance.now() - resolveStartTime) / 1000
      if (elapsedSeconds > 15) {
        this.statsStore.increment('copilotConflictResolutionOver15sCount')
      }
      if (elapsedSeconds > 30) {
        this.statsStore.increment('copilotConflictResolutionOver30sCount')
      }
      if (elapsedSeconds > 60) {
        this.statsStore.increment('copilotConflictResolutionOver60sCount')
      }
      if (elapsedSeconds > 120) {
        this.statsStore.increment('copilotConflictResolutionOver120sCount')
      }
    } catch (e) {
      log.warn('AppStore: Copilot conflict resolution flow failed', e)

      // A stale run shouldn't surface errors or reset a newer run's state.
      if (!ownsCurrentRun()) {
        return
      }

      this.statsStore.increment('copilotConflictResolutionErrorCount')

      // Surface the error to the user so they understand why they were
      // routed back to manual conflict resolution. Mirrors the pattern
      // used by `_generateCommitMessage`.
      this.emitError(new ErrorWithMetadata(e, { repository }))

      // Transition back to manual conflict resolution
      this.repositoryStateCache.updateMultiCommitOperationState(
        repository,
        () => ({
          step: {
            kind: MultiCommitOperationStepKind.ShowConflicts,
            conflictState,
          },
          useCopilotConflictResolution: false,
          copilotResolutions: null,
          copilotResolutionSummary: null,
          copilotSkippedFiles: null,
          copilotResolutionProgress: null,
          copilotResolutionAbortController: null,
        })
      )

      this.emitUpdate()
    }
  }

  /**
   * Cancel the in-flight Copilot conflict resolution for the given repository,
   * if one is running. Fires the stored AbortController so the underlying SDK
   * turn is torn down immediately rather than running to completion in the
   * background.
   *
   * This shouldn't be called directly. See `Dispatcher`.
   */
  public _abortCopilotConflictResolution(repository: Repository): void {
    const state = this.repositoryStateCache.get(repository)
    const controller =
      state.multiCommitOperationState?.copilotResolutionAbortController ?? null

    if (controller !== null) {
      controller.abort()
      this.statsStore.increment('copilotConflictResolutionStoppedCount')
    }
  }

  /**
   * Write Copilot-resolved file contents to disk and stage them.
   * Called when the user clicks "Continue Merge" from the Copilot conflicts
   * result dialog.
   *
   * This shouldn't be called directly. See `Dispatcher`.
   */
  public async _applyCopilotConflictResolutions(
    repository: Repository,
    editedResults: ReadonlyMap<string, string> = new Map()
  ): Promise<ICopilotConflictApplicationResult> {
    const state = this.repositoryStateCache.get(repository)
    const { multiCommitOperationState } = state
    if (multiCommitOperationState === null) {
      return { written: [], staged: [], skipped: [] }
    }

    const { copilotResolutions, step } = multiCommitOperationState
    const generatedResolutions = copilotResolutions ?? []

    // Respect any manual overrides the user chose in the result dialog
    const manualResolutions =
      step.kind === MultiCommitOperationStepKind.ShowCopilotConflicts
        ? step.conflictState.manualResolutions
        : new Map<string, ManualConflictResolution>()

    this.statsStore.increment('copilotConflictResolutionAcceptedCount')
    if (manualResolutions.size > 0) {
      this.statsStore.increment('copilotConflictResolutionWithOverridesCount')
    }

    const resolutionsByPath = new Map(
      generatedResolutions
        .filter(resolution => !manualResolutions.has(resolution.path))
        .map(resolution => [resolution.path, resolution])
    )
    const skipped: Array<{ path: string; reason: string }> = []
    for (const [path, content] of editedResults) {
      const generated = resolutionsByPath.get(path)
      if (generated !== undefined) {
        resolutionsByPath.set(path, { ...generated, resolvedContent: content })
        continue
      }

      const snapshot = await this.captureCopilotEditedResolution(
        repository,
        path,
        content
      )
      if (snapshot === null) {
        skipped.push({ path, reason: 'edited conflict could not be captured' })
      } else {
        resolutionsByPath.set(path, snapshot)
      }
    }

    const applicationResult = await this.applyCopilotResolutionsToDisk(
      repository,
      [...resolutionsByPath.values()],
      new Map()
    )
    const combinedResult: ICopilotConflictApplicationResult = {
      written: applicationResult.written,
      staged: applicationResult.staged,
      skipped: [...skipped, ...applicationResult.skipped],
    }

    if (combinedResult.skipped.length > 0) {
      const skippedDetails = combinedResult.skipped
        .map(({ path, reason }) => `${path} (${reason})`)
        .join(', ')
      const visibleSkippedDetails =
        skippedDetails.length <=
        AppStore.maxCopilotConflictApplicationSummaryChars
          ? skippedDetails
          : `${skippedDetails.slice(
              0,
              AppStore.maxCopilotConflictApplicationSummaryChars
            )} …`
      this.emitError(
        new Error(
          `Copilot wrote ${combinedResult.written.length} file(s), staged ${combinedResult.staged.length}, and skipped ${combinedResult.skipped.length}: ${visibleSkippedDetails}`
        )
      )
    }
    return combinedResult
  }

  private async captureCopilotEditedResolution(
    repository: Repository,
    path: string,
    resolvedContent: string
  ): Promise<IFileResolution | null> {
    const absolutePath = await resolveWithin(repository.path, path)
    if (absolutePath === null) {
      return null
    }

    try {
      const status = await getStatus(repository, true, true)
      const currentFile = status.workingDirectory.files.find(
        file => file.path === path
      )
      const currentContent = await readFile(absolutePath, 'utf8')
      const stageFingerprint = fingerprintCopilotConflictStages(
        path,
        await this.getCopilotConflictStageEntries(repository, path)
      )
      if (
        currentFile === undefined ||
        currentContent.includes('\ufffd') ||
        stageFingerprint === ''
      ) {
        return null
      }
      return {
        path,
        resolvedContent,
        reasoning: 'User-edited Copilot result',
        conflictGeneration: {
          contentHash: hashCopilotConflictContent(currentContent),
          stageFingerprint,
          conflictType: 'text' as const,
        },
      }
    } catch {
      return null
    }
  }

  private async applyCopilotResolutionsToDisk(
    repository: Repository,
    resolutions: ReadonlyArray<IFileResolution>,
    manualResolutions: ReadonlyMap<string, ManualConflictResolution>
  ): Promise<{
    readonly written: ReadonlyArray<string>
    readonly staged: ReadonlyArray<string>
    readonly skipped: ReadonlyArray<{
      readonly path: string
      readonly reason: string
    }>
  }> {
    const writtenPaths: string[] = []
    const stagedPaths: string[] = []
    const skipped: Array<{ path: string; reason: string }> = []

    for (const resolution of resolutions) {
      if (manualResolutions.has(resolution.path)) {
        continue
      }

      const absolutePath = await resolveWithin(repository.path, resolution.path)
      if (absolutePath === null) {
        const reason = 'path is outside the repository'
        log.warn(`Copilot resolution skipped: ${resolution.path}: ${reason}`)
        skipped.push({ path: resolution.path, reason })
        continue
      }

      try {
        await this.withCopilotConflictMutationLock(repository, async () => {
          let currentStatus: IStatusResult
          try {
            // This is intentionally a fresh disk read for every file. A
            // cached status can say a conflict still exists after a user or
            // another process has already resolved it.
            currentStatus = await getStatus(repository, true, true)
          } catch (error) {
            throw new Error('current conflict status could not be read', {
              cause: error,
            })
          }

          const currentFile = currentStatus.workingDirectory.files.find(
            file => file.path === resolution.path
          )
          let currentContent: string | undefined
          try {
            currentContent = await readFile(absolutePath, 'utf8')
          } catch {
            currentContent = undefined
          }

          let currentStageFingerprint: string | undefined
          let currentStageEntries: ReadonlyArray<ICopilotConflictStageEntry> =
            []
          try {
            currentStageEntries = await this.getCopilotConflictStageEntries(
              repository,
              resolution.path
            )
            currentStageFingerprint = fingerprintCopilotConflictStages(
              resolution.path,
              currentStageEntries
            )
          } catch (error) {
            throw new Error('current conflict stages could not be read', {
              cause: error,
            })
          }

          let effectiveResolution = resolution
          const currentAction = String(
            currentFile?.status.kind === AppFileStatusKind.Conflicted
              ? currentFile.status.entry.action
              : ''
          )
          if (
            resolution.resolutionAction === 'keep' &&
            currentAction.includes('deleted-by-')
          ) {
            const modifiedStage =
              currentAction === 'deleted-by-them' ? '2' : '3'
            const modifiedEntry = currentStageEntries.find(
              entry => entry.stage === modifiedStage
            )
            if (modifiedEntry === undefined) {
              throw new Error('modified conflict stage is unavailable')
            }
            const modifiedBlob = await git(
              ['cat-file', 'blob', modifiedEntry.objectId],
              repository.path,
              'copilotConflictReadModifiedSide',
              { encoding: 'buffer' }
            )
            const modifiedContent = modifiedBlob.stdout.toString('utf8')
            effectiveResolution = {
              ...resolution,
              resolvedContent: modifiedContent,
            }
          }

          let assessment: ICopilotConflictApplicationAssessment
          assessment = await applyCopilotResolutionIfSafe(
            effectiveResolution,
            currentFile,
            currentContent,
            currentStageFingerprint,
            async () => {
              if (effectiveResolution.resolutionAction === 'delete') {
                await rm(absolutePath, { force: true })
                let exists = true
                try {
                  await lstat(absolutePath)
                } catch {
                  exists = false
                }
                if (exists) {
                  throw new Error('file remained after delete resolution')
                }
                writtenPaths.push(effectiveResolution.path)
                await this.withTemporaryRepositoryMutationGuard(
                  repository,
                  () =>
                    git(
                      ['add', '--', `:(literal)${effectiveResolution.path}`],
                      repository.path,
                      'copilotConflictStageDeletion'
                    )
                )
                const deletionEntries = parseNulTerminatedIndexEntries(
                  (
                    await git(
                      [
                        'ls-files',
                        '--stage',
                        '-z',
                        '--',
                        `:(literal)${effectiveResolution.path}`,
                      ],
                      repository.path,
                      'copilotConflictVerifyDeletion'
                    )
                  ).stdout
                )
                if (deletionEntries.length !== 0) {
                  throw new Error('delete resolution remained staged as a file')
                }
                stagedPaths.push(effectiveResolution.path)
                return
              }
              await this.withTemporaryRepositoryMutationGuard(repository, () =>
                writeFile(
                  absolutePath,
                  effectiveResolution.resolvedContent,
                  'utf8'
                )
              )

              const afterWrite = await readFile(absolutePath, 'utf8')
              if (afterWrite !== effectiveResolution.resolvedContent) {
                throw new Error(
                  'file changed before Copilot write verification'
                )
              }
              writtenPaths.push(effectiveResolution.path)

              const expectedBlob = await git(
                ['hash-object', '--stdin'],
                repository.path,
                'copilotConflictExpectedBlob',
                { stdin: effectiveResolution.resolvedContent }
              )
              const expectedBlobId = expectedBlob.stdout.trim()
              if (!/^[0-9a-f]{40,64}$/.test(expectedBlobId)) {
                throw new Error('Git returned an invalid resolution blob id')
              }

              const beforeStage = await readFile(absolutePath, 'utf8')
              if (beforeStage !== effectiveResolution.resolvedContent) {
                throw new Error('file changed before Copilot staging')
              }
              await this.withTemporaryRepositoryMutationGuard(repository, () =>
                git(
                  ['add', '--', `:(literal)${effectiveResolution.path}`],
                  repository.path,
                  'copilotConflictStage'
                )
              )

              const stagedEntries = parseNulTerminatedIndexEntries(
                (
                  await git(
                    [
                      'ls-files',
                      '--stage',
                      '-z',
                      '--',
                      `:(literal)${effectiveResolution.path}`,
                    ],
                    repository.path,
                    'copilotConflictStageVerify'
                  )
                ).stdout
              )
              const pathEntries = stagedEntries.filter(
                entry => entry.path === effectiveResolution.path
              )
              if (
                pathEntries.length !== 1 ||
                pathEntries[0].stage !== '0' ||
                pathEntries[0].objectId !== expectedBlobId
              ) {
                throw new Error(
                  'staged resolution did not match intended bytes'
                )
              }
              const afterStage = await readFile(absolutePath, 'utf8')
              if (afterStage !== effectiveResolution.resolvedContent) {
                throw new Error('file changed after Copilot staging')
              }
              stagedPaths.push(effectiveResolution.path)
            }
          )

          if (!assessment.applicable) {
            throw new Error(
              assessment.reason ?? 'conflict state no longer matches'
            )
          }
        })
      } catch (error) {
        const reason =
          error instanceof Error
            ? error.message
            : 'resolution application failed'
        log.warn(
          `Copilot resolution skipped: ${resolution.path}: ${reason}`,
          error instanceof Error && error.cause instanceof Error
            ? error.cause
            : undefined
        )
        skipped.push({ path: resolution.path, reason })
      }
    }

    return { written: writtenPaths, staged: stagedPaths, skipped }
  }

  /**
   * Set the global application menu.
   *
   * This is called in response to the main process emitting an event signalling
   * that the application menu has changed in some way like an item being
   * added/removed or an item having its visibility toggled.
   *
   * This method should not be called by the renderer in any other circumstance
   * than as a directly result of the main-process event.
   *
   */
  private setAppMenu(menu: IMenu): Promise<void> {
    // Context menus read their shortcut hints from here rather than repeating
    // the accelerator strings, so the two records cannot drift apart.
    setMenuAccelerators(menu)

    if (this.appMenu) {
      this.appMenu = this.appMenu.withMenu(menu)
    } else {
      this.appMenu = AppMenu.fromMenu(menu)
    }

    this.emitUpdate()
    return Promise.resolve()
  }

  public _setAppMenuState(
    update: (appMenu: AppMenu) => AppMenu
  ): Promise<void> {
    if (this.appMenu) {
      this.appMenu = update(this.appMenu)
      this.emitUpdate()
    }
    return Promise.resolve()
  }

  public _setAccessKeyHighlightState(highlight: boolean): Promise<void> {
    if (this.highlightAccessKeys !== highlight) {
      this.highlightAccessKeys = highlight
      this.emitUpdate()
    }

    return Promise.resolve()
  }

  private onHookProgress = (respository: Repository) => {
    return (hookProgress: HookProgress) => {
      if (!this.isTemporaryRepositoryActive(respository)) {
        return
      }
      this.repositoryStateCache.update(respository, () => ({ hookProgress }))
      this.emitUpdate()
    }
  }

  private onHookFailure = (onAborted: () => void) => {
    return (hookName: string, terminalOutput: TerminalOutput) =>
      new Promise<'abort' | 'ignore'>(resolve => {
        this._showPopup({
          type: PopupType.HookFailed,
          hookName,
          terminalOutput,
          resolve: resolution => {
            if (resolution === 'abort') {
              onAborted()
            }
            resolve(resolution)
          },
        })
      })
  }

  public async _mergeBranch(
    repository: Repository,
    sourceBranch: Branch,
    mergeStatus: MergeTreeResult | null,
    isSquash: boolean = false
  ): Promise<void> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const { multiCommitOperationState: opState } =
      this.repositoryStateCache.get(repository)

    if (
      opState === null ||
      opState.operationDetail.kind !== MultiCommitOperationKind.Merge
    ) {
      log.error('[mergeBranch] - Not in merge operation state')
      return
    }

    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        operationDetail: { ...opState.operationDetail, sourceBranch },
      })
    )
    const operationAtStart =
      this.repositoryStateCache.get(repository).multiCommitOperationState

    const gitStore = this.gitStoreCache.get(repository)

    if (isSquash) {
      this.statsStore.increment('squashMergeInvokedCount')
    }

    if (mergeStatus !== null) {
      if (mergeStatus.kind === ComputedAction.Clean) {
        this.statsStore.increment('mergedWithCleanMergeHintCount')
      } else if (mergeStatus.kind === ComputedAction.Conflicts) {
        this.statsStore.increment('mergedWithConflictWarningHintCount')
      } else if (mergeStatus.kind === ComputedAction.Loading) {
        this.statsStore.increment('mergedWithLoadingHintCount')
      }
    }

    let aborted = false
    const mergeResult = await this.withTemporaryRepositoryMutationGuard(
      repository,
      () =>
        gitStore.merge(sourceBranch, {
          squash: isSquash,
          onHookFailure: this.onHookFailure(() => (aborted = true)),
        })
    )

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    if (aborted) {
      return this._refreshRepository(repository)
    }

    // The dialog can be cancelled while Git is still running, and a later
    // operation can replace the shared state. A late success must never clean
    // up a branch for an operation that is no longer the active one.
    if (
      this.repositoryStateCache.get(repository).multiCommitOperationState !==
      operationAtStart
    ) {
      log.warn('Ignoring a late merge result after the operation ended.')
      return this._refreshRepository(repository)
    }

    const { tip } = gitStore
    const deleteAfterSuccessfulMerge =
      opState.operationDetail.kind === MultiCommitOperationKind.Merge &&
      opState.operationDetail.deleteAfterSuccessfulMerge === true

    if (mergeResult === MergeResult.Success && tip.kind === TipState.Valid) {
      this._setBanner({
        type: BannerType.SuccessfulMerge,
        ourBranch: tip.branch.name,
        theirBranch: sourceBranch.name,
      })
      if (isSquash) {
        // This code will only run when there are no conflicts.
        // Thus recordSquashMergeSuccessful is done here and when merge finishes
        // successfully after conflicts in `dispatcher.finishConflictedMerge`.
        this.statsStore.increment('squashMergeSuccessfulCount')
      }
      if (deleteAfterSuccessfulMerge) {
        await this._deleteMergedBranchAfterSuccessfulMerge(
          repository,
          sourceBranch
        )
      }
      this._endMultiCommitOperation(repository)
    } else if (
      mergeResult === MergeResult.AlreadyUpToDate &&
      tip.kind === TipState.Valid
    ) {
      this._setBanner({
        type: BannerType.BranchAlreadyUpToDate,
        ourBranch: tip.branch.name,
        theirBranch: sourceBranch.name,
      })
      if (deleteAfterSuccessfulMerge) {
        await this._deleteMergedBranchAfterSuccessfulMerge(
          repository,
          sourceBranch
        )
      }
      this._endMultiCommitOperation(repository)
    }

    return this._refreshRepository(repository)
  }

  /**
   * Delete the selected local source branch only after Git reports that its
   * merge completed or was already up to date. The exact reviewed SHA is
   * checked again so a branch that moved during the merge is kept safely.
   */
  public async _deleteMergedBranchAfterSuccessfulMerge(
    repository: Repository,
    sourceBranch: Branch
  ): Promise<void> {
    if (sourceBranch.type !== BranchType.Local) {
      return
    }

    const branchesState =
      this.repositoryStateCache.get(repository).branchesState
    const currentBranch =
      branchesState.tip.kind === TipState.Valid
        ? branchesState.tip.branch
        : null
    if (
      currentBranch === null ||
      sourceBranch.name === currentBranch.name ||
      sourceBranch.name === branchesState.defaultBranch?.name
    ) {
      return
    }

    try {
      const [result] = await this._deleteReviewedBranches(repository, [
        { name: sourceBranch.name, expectedSha: sourceBranch.tip.sha },
      ])
      if (result?.status === 'deleted') {
        this.postNotification({
          kind: 'info',
          title: 'Merge complete; branch deleted',
          body: `The merge into ${currentBranch.name} completed successfully, and the local source branch ${sourceBranch.name} was deleted.`,
          repositoryId: repository.id,
        })
        return
      }

      this.postNotification({
        kind: 'app-error',
        title: 'Merge completed; branch kept',
        body: `The merge succeeded, but ${sourceBranch.name} was kept because its reviewed tip could not be deleted safely.`,
        repositoryId: repository.id,
      })
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      log.warn(
        `Merge completed but local branch cleanup failed for ${sourceBranch.name}`,
        error
      )
      this.postNotification({
        kind: 'app-error',
        title: 'Merge completed; branch kept',
        body: `The merge succeeded, but ${sourceBranch.name} was kept because deletion failed: ${detail}`,
        repositoryId: repository.id,
      })
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _setConflictsResolved(repository: Repository) {
    const { multiCommitOperationState } =
      this.repositoryStateCache.get(repository)

    // the operation has already completed.
    if (multiCommitOperationState === null) {
      return
    }

    // an update is not emitted here because there is no need
    // to trigger a re-render at this point

    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        userHasResolvedConflicts: true,
      })
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _rebase(
    repository: Repository,
    baseBranch: Branch,
    targetBranch: Branch
  ): Promise<RebaseResult> {
    const progressCallback =
      this.getMultiCommitOperationProgressCallBack(repository)
    const gitStore = this.gitStoreCache.get(repository)
    const result = await gitStore.performFailableOperation(
      () =>
        this.withTemporaryRepositoryMutationGuard(repository, () =>
          rebase(repository, baseBranch, targetBranch, progressCallback)
        ),
      {
        retryAction: {
          type: RetryActionType.Rebase,
          repository,
          baseBranch,
          targetBranch,
        },
      }
    )

    return result || RebaseResult.Error
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _abortRebase(repository: Repository) {
    const gitStore = this.gitStoreCache.get(repository)
    return await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        abortRebase(repository)
      )
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _continueRebase(
    repository: Repository,
    workingDirectory: WorkingDirectoryStatus,
    manualResolutions: ReadonlyMap<string, ManualConflictResolution>
  ): Promise<RebaseResult> {
    const progressCallback =
      this.getMultiCommitOperationProgressCallBack(repository)

    const gitStore = this.gitStoreCache.get(repository)
    const result = await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        continueRebase(repository, workingDirectory.files, manualResolutions, {
          progressCallback,
        })
      )
    )

    return result || RebaseResult.Error
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _abortMerge(repository: Repository): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    return await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        abortMerge(repository)
      )
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _abortSquashMerge(repository: Repository): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    const {
      branchesState,
      changesState: { workingDirectory },
    } = this.repositoryStateCache.get(repository)

    const commitResult = await this._finishConflictedMerge(
      repository,
      workingDirectory,
      new Map<string, ManualConflictResolution>()
    )

    // By committing, we clear out the SQUASH_MSG (and anything else git would
    // choose to store for the --squash merge operation)
    if (commitResult === undefined) {
      log.error(
        `[_abortSquashMerge] - Could not abort squash merge - commiting squash msg failed`
      )
      return
    }

    // Since we have not reloaded the status, this tip is the tip before the
    // squash commit above.
    const { tip } = branchesState
    if (tip.kind !== TipState.Valid) {
      log.error(
        `[_abortSquashMerge] - Could not abort squash merge - tip was invalid`
      )
      return
    }

    await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        reset(repository, GitResetMode.Hard, tip.branch.tip.sha)
      )
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`.
   *  This method only used in the Merge Conflicts dialog flow,
   *  not committing a conflicted merge via the "Changes" pane.
   */
  public async _finishConflictedMerge(
    repository: Repository,
    workingDirectory: WorkingDirectoryStatus,
    manualResolutions: Map<string, ManualConflictResolution>
  ): Promise<string | undefined> {
    /**
     *  The assumption made here is that all other files that were part of this merge
     *  have already been staged by git automatically (or manually by the user via CLI).
     *  When the user executes a merge and there are conflicts,
     *  git stages all files that are part of the merge that _don't_ have conflicts
     *  This means that we only need to stage the conflicted files
     *  (whether they are manual or markered) to get all changes related to
     *  this merge staged. This also means that any uncommitted changes in the index
     *  that were in place before the merge was started will _not_ be included, unless
     *  the user stages them manually via CLI.
     *
     *  Its also worth noting this method only used in the Merge Conflicts dialog flow, not committing a conflicted merge via the "Changes" pane.
     *
     *  *TLDR we only stage conflicts here because git will have already staged the rest of the changes related to this merge.*
     */
    const conflictedFiles = workingDirectory.files.filter(f => {
      return f.status.kind === AppFileStatusKind.Conflicted
    })
    const gitStore = this.gitStoreCache.get(repository)
    return await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        createMergeCommit(repository, conflictedFiles, manualResolutions, {
          onRecoveredPostCommitFailure: () =>
            this.postCommitMaintenanceWarning(repository),
        })
      )
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setRemoteURL(
    repository: Repository,
    name: string,
    url: string
  ): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      gitStore.setRemoteURL(name, url)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _addRemote(
    repository: Repository,
    name: string,
    url: string
  ): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      gitStore.addRemote(name, url)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _removeRemote(
    repository: Repository,
    name: string
  ): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      gitStore.removeRemote(name)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _applyRemoteManagementPlan(
    repository: Repository,
    plan: IRemoteManagementPlan,
    options: IRemoteManagementApplyOptions
  ): Promise<IRemoteManagementSnapshot> {
    const gitStore = this.gitStoreCache.get(repository)
    return this.withTemporaryRepositoryMutationGuard(repository, () =>
      gitStore.applyRemoteManagementPlan(plan, options)
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _openShell(path: string) {
    this.statsStore.increment('openShellCount')
    const { useCustomShell, customShell } = this.getState()

    try {
      if (useCustomShell && customShell) {
        await launchCustomShell(customShell, path, error =>
          this._pushError(error)
        )
      } else {
        const match = await findShellOrDefault(this.selectedShell)
        await launchShell(match, path, error => this._pushError(error))
      }
    } catch (error) {
      this.emitError(error)
    }
  }

  /** Takes a URL and opens it using the system default application */
  public _openInBrowser(url: string): Promise<boolean> {
    return shell.openExternal(url)
  }

  public async _editGlobalGitConfig() {
    await getGlobalConfigPath()
      .then(p => this._openInExternalEditor(p))
      .catch(e => log.error('Could not open global Git config for editing', e))
  }

  public async _getBranchNamePresets(
    repositoryPath: string
  ): Promise<ReadonlyArray<IBranchNamePreset>> {
    if (this.branchPresetScript?.path.trim() === '') {
      return []
    }
    if (this.branchPresetScript === null) {
      return []
    }

    const stdout = await launchAndReturnStdout(
      repositoryPath,
      this.branchPresetScript
    )
    return parseBranchNamePresets(stdout)
  }

  /** Open a path to a repository or file using the user's configured editor */
  public async _openInExternalEditor(
    fullPath: string,
    repository: Repository | null = null
  ): Promise<void> {
    const globalSettings = this.getState()
    const { selectedExternalEditor, useCustomEditor, customEditor } =
      repository?.customEditorOverride ?? globalSettings

    try {
      if (useCustomEditor && customEditor) {
        await launchCustomExternalEditor(fullPath, customEditor)
      } else {
        const match = await findEditorOrDefault(selectedExternalEditor)
        if (match === null) {
          this.emitError(
            new ExternalEditorError(
              `No suitable editors installed for ${DefaultAppDisplayName} to launch. Install ${suggestedExternalEditor.name} for your platform and restart ${DefaultAppDisplayName} to try again.`,
              { suggestDefaultEditor: true }
            )
          )
          return
        }

        await launchExternalEditor(fullPath, match)
      }
    } catch (error) {
      this.emitError(error)
    }
  }

  /** Open a path using a selected editor without changing preferences. */
  public async _openInSelectedExternalEditor(
    fullPath: string,
    selectedEditor: string | null,
    customEditor: ICustomIntegration | null
  ): Promise<void> {
    try {
      if (customEditor && customEditor.path) {
        await launchCustomExternalEditor(fullPath, customEditor)
        return
      }

      if (!selectedEditor) {
        return
      }

      const match = await findEditorOrDefault(selectedEditor)
      if (match === null) {
        this.emitError(
          new ExternalEditorError(
            `No suitable editors installed for ${DefaultAppDisplayName} to launch. Install ${suggestedExternalEditor.name} for your platform and restart ${DefaultAppDisplayName} to try again.`,
            { suggestDefaultEditor: true }
          )
        )
        return
      }

      await launchExternalEditor(fullPath, match)
    } catch (error) {
      this.emitError(error)
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _saveGitIgnore(
    repository: Repository,
    text: string
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      saveGitIgnore(repository, text)
    )
    return this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _getSubmodules(
    repository: Repository,
    signal?: AbortSignal
  ): Promise<ReadonlyArray<IManagedSubmodule>> {
    return getSubmodules(repository, signal)
  }

  /**
   * Resolve a diff's absolute checkout path back to a currently declared
   * submodule, then open it through the temporary-repository safety boundary.
   * This deliberately never calls the permanent repository import flow.
   */
  public async _openSubmodulePathAsRepository(
    parentRepository: Repository,
    fullPath: string
  ): Promise<SubmoduleRepository> {
    if (!Path.isAbsolute(fullPath)) {
      throw new Error('The submodule checkout path is not absolute.')
    }

    const requestedPath = Path.resolve(fullPath)
    const submodules = await getSubmodules(parentRepository)
    const submodule = submodules.find(candidate => {
      const declaredPath = Path.resolve(parentRepository.path, candidate.path)
      return Path.relative(declaredPath, requestedPath).length === 0
    })

    if (submodule === undefined) {
      throw new Error(
        'The selected path is no longer a declared submodule of this repository.'
      )
    }

    return this._openSubmoduleAsRepository(parentRepository, submodule)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _openSubmoduleAsRepository(
    parentRepository: Repository,
    submodule: IManagedSubmodule
  ): Promise<SubmoduleRepository> {
    // Repository metadata writes (such as resolving a legacy gitDir) replace
    // the persisted model instance without changing its stable id or hash.
    // A mounted manager can therefore hold the previous instance while it is
    // still showing that exact selected workspace. Rebind that one harmless
    // identity refresh before applying the strict selection boundary below.
    if (!isSubmoduleRepository(parentRepository)) {
      const persistedParent =
        this.repositories.find(
          repository =>
            repository.constructor === parentRepository.constructor &&
            repository.id === parentRepository.id
        ) ?? null
      if (persistedParent === null) {
        throw new Error('The parent repository is no longer available.')
      }

      const selectedRepository = this.selectedRepository
      const selectedIsEquivalentPersistedParent =
        selectedRepository instanceof Repository &&
        !isSubmoduleRepository(selectedRepository) &&
        selectedRepository.constructor === persistedParent.constructor &&
        selectedRepository.id === persistedParent.id
      if (!selectedIsEquivalentPersistedParent) {
        throw new Error(
          'The repository selection changed before the submodule could be opened.'
        )
      }

      if (selectedRepository !== persistedParent) {
        await this._selectRepository(persistedParent, false)
      }
      parentRepository = persistedParent
    }

    if (this.selectedRepository !== parentRepository) {
      throw new Error(
        'The repository selection changed before the submodule could be opened.'
      )
    }

    const persistedParent = isSubmoduleRepository(parentRepository)
      ? this.getCurrentSubmoduleParent(parentRepository)
      : this.repositories.find(repository => repository === parentRepository) ??
        null
    if (persistedParent === null) {
      throw new Error('The parent repository is no longer available.')
    }

    const repository = await createSubmoduleRepository(
      parentRepository,
      submodule
    )
    if (
      this.selectedRepository !== parentRepository ||
      (isSubmoduleRepository(parentRepository)
        ? this.getCurrentSubmoduleParent(parentRepository) !== persistedParent
        : !this.repositories.includes(parentRepository))
    ) {
      throw new Error(
        'The repository selection changed before the submodule could be opened.'
      )
    }

    await this._selectRepository(repository, false, true)
    if (this.selectedRepository !== repository) {
      throw new Error(
        'The repository selection changed while the submodule was opening.'
      )
    }

    return repository
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _returnToParentRepository(
    repository: SubmoduleRepository
  ): Promise<Repository> {
    if (this.selectedRepository !== repository) {
      throw new Error('The temporary submodule is no longer selected.')
    }

    const parentRepository = this.getCurrentSubmoduleParent(repository)
    if (parentRepository === null) {
      throw new Error(
        'The parent repository for this temporary submodule is no longer available.'
      )
    }

    await this._selectRepository(parentRepository, false)
    if (this.selectedRepository !== parentRepository) {
      throw new Error(
        'The repository selection changed while returning to the parent.'
      )
    }

    return parentRepository
  }

  private requireCheapLfsAccount(repository: Repository): Account {
    const account = getGitHubReleasesAccount(repository, this.accounts)
    if (account === null) {
      throw new GitHubReleasesError(
        'authentication',
        'Sign in with the account selected for this repository to use cheap LFS.'
      )
    }
    return account
  }

  private requireCheapLfsReadAccount(repository: Repository): Account {
    const account = getGitHubReleasesReadAccount(repository, this.accounts)
    if (account === null) {
      throw new GitHubReleasesError(
        'authentication',
        'Sign in with the account selected for this repository to restore private or unverified cheap LFS files.'
      )
    }
    return account
  }

  /** Ask through the masked popup and settle even if its surface is removed. */
  private promptForCheapLfsPayloadPassword(
    repository: Repository,
    purpose: CheapLfsPayloadPasswordPurpose,
    context?: CheapLfsPayloadPasswordContext
  ): Promise<{
    readonly password: Buffer
    readonly rememberPassword: boolean
  } | null> {
    return new Promise(resolve => {
      let settled = false
      const settle = (
        password: Buffer | undefined,
        rememberPassword: boolean
      ) => {
        if (settled) {
          password?.fill(0)
          return
        }
        settled = true
        resolve(password === undefined ? null : { password, rememberPassword })
      }

      void this._showPopup({
        type: PopupType.CheapLfsPayloadPassword,
        repository,
        purpose,
        ...(context === undefined ? {} : { context }),
        onSubmit: settle,
        onRemoved: () => settle(undefined, false),
      }).catch(error => {
        settle(undefined, false)
        this.emitError(
          error instanceof Error ? error : new Error(String(error))
        )
      })
    })
  }

  private cheapLfsPasswordPromptCanceled(): Error {
    return new CheapLfsPasswordPromptCanceledError()
  }

  /**
   * Resolve one operation-scoped password. An unsaved prompt result is never
   * cached; the caller owns it and must zero it in `finally`.
   */
  private async acquireCheapLfsEncryptionPassword(
    repository: Repository,
    requiredForEncryptedPointer: boolean = false,
    context?: CheapLfsPayloadPasswordContext
  ): Promise<ICheapLfsOperationPassword | undefined> {
    const preferences =
      repository.buildRunPreferences ?? defaultBuildRunPreferences
    if (
      !requiredForEncryptedPointer &&
      (getCheapLfsStorageProvider(preferences) !== 'release' ||
        preferences.cheapLfsPayloadEncryption !== true)
    ) {
      return undefined
    }

    const credential = await acquireCheapLfsOperationPassword(
      repository,
      requiredForEncryptedPointer ? 'decrypt' : 'encrypt',
      purpose =>
        this.promptForCheapLfsPayloadPassword(repository, purpose, context),
      () =>
        this.postPersistentErrorNotice(
          t('cheapLfs.encryption.title'),
          t('cheapLfs.encryption.saveUnavailable'),
          `cheap-lfs-password-save-unavailable:${repository.id}`,
          repository.id
        )
    )
    if (credential === null) {
      throw this.cheapLfsPasswordPromptCanceled()
    }
    return credential
  }

  /**
   * The commit worker is unattended only until it needs an encryption
   * decision. A missing saved credential opens one blocking, masked prompt;
   * cancellation throws before release anchoring or any upload can begin.
   */
  private async acquireCheapLfsCommitEncryptionPassword(
    repository: Repository
  ): Promise<ICheapLfsOperationPassword | undefined> {
    const preferences =
      repository.buildRunPreferences ?? defaultBuildRunPreferences
    if (
      getCheapLfsStorageProvider(preferences) !== 'release' ||
      preferences.cheapLfsPayloadEncryption !== true
    ) {
      return undefined
    }
    const credential = await this.acquireCheapLfsEncryptionPassword(
      repository,
      false,
      'commit-auto-pin'
    )
    if (credential === undefined) {
      throw new Error(
        'The encrypted Cheap LFS commit did not acquire a password. No upload was started.'
      )
    }
    return credential
  }

  /**
   * Resolve the one credential decision an unattended encrypted pin is allowed
   * to make before any provider or Git mutation.
   *
   * A scheduled commit runs with nobody in front of the app. Asking it for a
   * password means opening a modal on an unattended machine and waiting for a
   * keystroke that is never coming; uploading without one means writing the
   * payload in the clear. Both are refused, so the affected large files are
   * left in the working tree and out of the commit and the reason is stated
   * on the failure rows, in the commit terminal, and on a non-blocking notice.
   *
   * Interactive and unencrypted commits return `null` without consulting the
   * vault. An encrypted background commit reads the vault exactly once and
   * transfers either its owned password buffer or the complete file-aware skip
   * outcome to the caller. This prevents a saved/missing race from opening a
   * modal on an unattended machine.
   */
  private async resolveUnattendedCheapLfsEncryptedPin(
    repository: Repository,
    targets: ReadonlyArray<ICheapLfsUnattendedSkipTarget>,
    isBackgroundTask: boolean
  ): Promise<
    | {
        readonly kind: 'credential'
        /** Caller ownership transfers to `encryptionPassword` and its `finally`. */
        readonly password: Buffer
      }
    | {
        readonly kind: 'skip'
        readonly outcome: ReturnType<
          typeof buildCheapLfsUnattendedEncryptionSkip
        >
      }
    | null
  > {
    const preferences =
      repository.buildRunPreferences ?? defaultBuildRunPreferences
    const encryptionEnabled =
      getCheapLfsStorageProvider(preferences) === 'release' &&
      preferences.cheapLfsPayloadEncryption === true
    // The vault is only read once the answer can still change, so an ordinary
    // interactive commit never pays for a credential-manager round trip here.
    if (!isBackgroundTask || !encryptionEnabled) {
      return null
    }
    const savedPassword = await readSavedCheapLfsPayloadPassword(repository)
    const decision = decideCheapLfsUnattendedEncryption({
      isBackgroundTask,
      encryptionEnabled,
      savedPassword: savedPassword.kind,
    })
    if (decision === 'proceed') {
      if (savedPassword.kind !== 'saved') {
        throw new Error(
          'The unattended encryption decision proceeded without a saved password.'
        )
      }
      return { kind: 'credential', password: savedPassword.password }
    }
    return {
      kind: 'skip',
      outcome: buildCheapLfsUnattendedEncryptionSkip(
        targets,
        repository.id,
        (base, variables) =>
          translateWithFunnyLevel(
            base,
            getPersistedLanguageMode(),
            readFunnyLevels(),
            variables
          )
      ),
    }
  }

  /**
   * Materialization follows the pointer's immutable storage contract, not the
   * repository's setting for future uploads. Legacy plaintext pointers must
   * therefore stay restorable without an encryption prompt.
   */
  private acquireCheapLfsMaterializationPassword(
    repository: Repository,
    pointer: ICheapLfsPointer
  ): Promise<ICheapLfsOperationPassword | undefined> {
    return isEncryptedCheapLfsPointer(pointer)
      ? this.acquireCheapLfsEncryptionPassword(repository, true)
      : Promise.resolve(undefined)
  }

  private shouldReplaceStaleCheapLfsEncryptionPassword(
    credential: ICheapLfsOperationPassword | undefined,
    error: unknown
  ): boolean {
    return (
      credential?.source === 'vault' && isOnlyCheapLfsAuthenticationError(error)
    )
  }

  /**
   * A vault password that fails authentication is never retried silently.
   * Confirm its removal, then collect a fresh one-shot/savable password.
   */
  private async replaceStaleCheapLfsEncryptionPassword(
    repository: Repository
  ): Promise<ICheapLfsOperationPassword | null> {
    const confirmation = await this.promptForCheapLfsPayloadPassword(
      repository,
      'forget-stale'
    )
    if (confirmation === null) {
      return null
    }
    confirmation.password.fill(0)

    const forgotten = await forgetSavedCheapLfsPayloadPassword(repository)
    if (forgotten === 'unavailable') {
      this.postPersistentErrorNotice(
        t('cheapLfs.encryption.title'),
        t('cheapLfs.encryption.forgetUnavailable'),
        `cheap-lfs-password-forget-unavailable:${repository.id}`,
        repository.id
      )
      return null
    }

    return (
      (await this.acquireCheapLfsEncryptionPassword(repository, true)) ?? null
    )
  }

  /** Persist a prompted decrypt password only after its GCM tag verified. */
  private async rememberVerifiedCheapLfsEncryptionPassword(
    repository: Repository,
    credential: ICheapLfsOperationPassword | undefined
  ): Promise<void> {
    if (credential?.rememberPassword !== true) {
      return
    }
    if (!(await saveCheapLfsPayloadPassword(repository, credential.password))) {
      this.postPersistentErrorNotice(
        t('cheapLfs.encryption.title'),
        t('cheapLfs.encryption.saveUnavailable'),
        `cheap-lfs-password-save-unavailable:${repository.id}`,
        repository.id
      )
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _getReleaseByTag(
    repository: Repository,
    tag: string
  ): Promise<IGitHubRelease | null> {
    return this.githubReleasesStore.getReleaseByTag(repository, tag)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _pinFileToRelease(
    repository: Repository,
    options: ICheapLfsPinOptions,
    signal?: AbortSignal,
    onProgress?: (progress: IGitHubReleaseTransferProgressEvent) => void,
    /**
     * Coarse stage changes. Hashing and release-bucket allocation both run
     * before the first upload byte, so without these the caller has nothing to
     * show for what can be a long wait on a large file.
     */
    onStage?: (stage: CheapLfsPinStage) => void,
    /** Bytes hashed so far, against the source file's own size. */
    onHashProgress?: (processedBytes: number) => void
  ): Promise<ICheapLfsPinResult | ICheapLfsOciMutationResult> {
    const provider = getCheapLfsStorageProvider(
      repository.buildRunPreferences ?? defaultBuildRunPreferences
    )
    try {
      if (provider === 'release') {
        const account = this.requireCheapLfsAccount(repository)
        const ownedCredential =
          options.encryptionPassword === undefined
            ? await this.acquireCheapLfsEncryptionPassword(repository)
            : undefined
        try {
          return await this.withTemporaryRepositoryMutationGuard(
            repository,
            () =>
              pinFileToRelease(
                this.githubReleasesStore,
                repository,
                account,
                ownedCredential === undefined
                  ? options
                  : {
                      ...options,
                      encryptionPassword: ownedCredential.password,
                    },
                signal,
                onProgress,
                undefined,
                onStage,
                onHashProgress
              )
          )
        } finally {
          ownedCredential?.password.fill(0)
        }
      }

      const selectedSource = Path.resolve(options.absoluteFilePath)
      const trackedSource = Path.resolve(
        repository.path,
        options.trackedRelativePath
      )
      if (
        Path.win32.normalize(selectedSource).toLocaleLowerCase() !==
        Path.win32.normalize(trackedSource).toLocaleLowerCase()
      ) {
        throw new Error(
          'OCI pinning requires choosing the existing file at its tracked repository path.'
        )
      }
      const result = await this.withTemporaryRepositoryMutationGuard(
        repository,
        () =>
          this.cheapLfsOciSessionRunner(
            {
              repository,
              account: this.requireCheapLfsAccount(repository),
              provider,
              parallelBlobTransfers: true,
              blobUploadConcurrency: getCheapLfsUploadConcurrency(
                repository.buildRunPreferences
              ),
            },
            session =>
              pinCheapLfsFilesToOci(
                session.context,
                [
                  {
                    relativePath: options.trackedRelativePath,
                  },
                ],
                { runtime: session.runtime },
                signal,
                progress =>
                  onProgress?.(cheapLfsOciTransferProgress(progress, 'upload'))
              )
          )
      )
      const failure = cheapLfsOciMutationError('publish', result)
      if (failure !== null) {
        throw failure
      }
      return result
    } finally {
      await this._refreshRepository(repository)
    }
  }

  /**
   * Store an explicit working-tree selection in Cheap LFS as one user-facing
   * operation. The release route shares its credential, first-publish anchor,
   * and inventory review across the batch; registry-backed storage uses its
   * existing atomic multi-file publish operation. A failed file is left as
   * the original bytes and is returned with a bounded reason.
   */
  public async _storeWorkingTreeFilesInCheapLfs(
    repository: Repository,
    paths: ReadonlyArray<string>,
    requestSignal?: AbortSignal,
    onProgress?: (progress: ICheapLfsAutoPinProgress) => void
  ): Promise<ICheapLfsWorkingTreePinResult> {
    const preferences =
      repository.buildRunPreferences ?? defaultBuildRunPreferences
    const provider = getCheapLfsStorageProvider(preferences)
    const stored = new Array<ICheapLfsWorkingTreePinFile>()
    const failures = new Array<ICheapLfsWorkingTreePinFailure>()
    const targets = new Array<{
      readonly relativePath: string
      readonly absolutePath: string
      readonly sizeInBytes: number
    }>()
    const seen = new Set<string>()

    const addFailure = (relativePath: string, error: unknown) => {
      const message =
        error instanceof Error
          ? error.message
          : String(error ?? 'Unknown error')
      const sanitizedMessage = sanitizeCheapLfsFailureReason(message)
      failures.push({
        relativePath,
        message:
          sanitizedMessage.length > 0
            ? sanitizedMessage
            : 'Cheap LFS returned no safe error detail for this file.',
      })
    }

    const normalizedRepositoryPath = Path.resolve(repository.path)
    let canceled = requestSignal?.aborted === true
    for (const requestedPath of paths) {
      if (requestSignal?.aborted) {
        canceled = true
        break
      }
      const relativePath = validateCheapLfsTrackedPath(requestedPath)
      if (relativePath === null) {
        addFailure(
          requestedPath,
          new Error(
            'Cheap LFS can only replace a safe repository-relative file path.'
          )
        )
        continue
      }
      const identity = Path.win32.normalize(relativePath).toLocaleLowerCase()
      if (seen.has(identity)) {
        continue
      }
      seen.add(identity)
      try {
        ensureCheapLfsPathIsNotOwnedArtifact(relativePath)
        const absolutePath = Path.resolve(repository.path, relativePath)
        const outsideRepository = Path.relative(
          normalizedRepositoryPath,
          absolutePath
        )
        if (
          outsideRepository.length === 0 ||
          Path.isAbsolute(outsideRepository) ||
          outsideRepository === '..' ||
          outsideRepository.startsWith(`..${Path.sep}`)
        ) {
          throw new Error(
            'Cheap LFS refused a path outside the selected repository.'
          )
        }
        const sizeInBytes = await defaultCheapLfsFileSystem.statSize(
          absolutePath
        )
        if (!Number.isSafeInteger(sizeInBytes) || sizeInBytes < 0) {
          throw new Error('Cheap LFS could not read a safe file size.')
        }
        targets.push({ relativePath, absolutePath, sizeInBytes })
      } catch (error) {
        addFailure(relativePath, error)
      }
    }

    const totalBytes = targets.reduce(
      (sum, target) => sum + target.sizeInBytes,
      0
    )
    const report = (
      progress: ICheapLfsAutoPinProgress,
      currentPath?: string | null
    ) => {
      onProgress?.({
        ...progress,
        currentPath:
          currentPath === undefined ? progress.currentPath : currentPath,
        selectedStorageProvider: provider,
        succeededFiles: stored.length,
        failedFiles: failures.length,
        failedFileDetails: failures.map(failure => ({
          relativePath: failure.relativePath,
          reason: failure.message,
        })),
      })
    }

    const completeProgress = (
      phase: ICheapLfsAutoPinProgress['phase'],
      currentPath: string | null,
      transferredBytes: number
    ) => {
      report({
        phase,
        completedFiles: stored.length + failures.length,
        totalFiles: targets.length,
        currentPath,
        transferredBytes: Math.min(totalBytes, Math.max(0, transferredBytes)),
        totalBytes,
      })
    }

    try {
      if (targets.length === 0 || canceled) {
        return { stored, failures, canceled }
      }

      if (provider === 'release') {
        let credential: ICheapLfsOperationPassword | undefined
        try {
          const account = this.requireCheapLfsAccount(repository)
          credential = await this.acquireCheapLfsEncryptionPassword(repository)
          if (requestSignal?.aborted) {
            canceled = true
            return { stored, failures, canceled }
          }

          const anchor = await this.ensureCheapLfsReleaseAnchor(repository)
          if (anchor.failure !== null) {
            const reason =
              anchor.failure.detail ??
              'The repository could not be anchored before the Cheap LFS upload.'
            targets.forEach(target =>
              addFailure(target.relativePath, new Error(reason))
            )
            completeProgress('release', null, 0)
            return { stored, failures, canceled }
          }
          const releaseReview = anchor.anchored
            ? await this.reviewCheapLfsReleaseInventory(repository)
            : null
          let completedBytes = 0

          for (const target of targets) {
            if (requestSignal?.aborted) {
              canceled = true
              break
            }
            completeProgress('preparing', target.relativePath, completedBytes)
            try {
              await this.withTemporaryRepositoryMutationGuard(repository, () =>
                pinFileToRelease(
                  this.githubReleasesStore,
                  repository,
                  account,
                  {
                    absoluteFilePath: target.absolutePath,
                    trackedRelativePath: target.relativePath,
                    releaseTag: getCheapLfsReleaseLaneTag(0),
                    ...(releaseReview === null ? {} : { releaseReview }),
                    ...(credential === undefined
                      ? {}
                      : {
                          encryptionPassword: credential.password,
                          ...(preferences.cheapLfsCloudCompression === true
                            ? { compressBeforeEncryption: true }
                            : {}),
                        }),
                  },
                  requestSignal,
                  progress => {
                    const fraction =
                      progress.totalBytes > 0
                        ? Math.min(
                            1,
                            Math.max(
                              0,
                              progress.transferredBytes / progress.totalBytes
                            )
                          )
                        : 0
                    report(
                      {
                        phase: 'uploading',
                        completedFiles: stored.length + failures.length,
                        totalFiles: targets.length,
                        currentPath: target.relativePath,
                        transferredBytes:
                          completedBytes + target.sizeInBytes * fraction,
                        totalBytes,
                      },
                      target.relativePath
                    )
                  },
                  defaultCheapLfsFileSystem,
                  stage =>
                    completeProgress(
                      stage,
                      target.relativePath,
                      completedBytes
                    ),
                  processedBytes =>
                    report(
                      {
                        phase: 'hashing',
                        completedFiles: stored.length + failures.length,
                        totalFiles: targets.length,
                        currentPath: target.relativePath,
                        transferredBytes:
                          completedBytes +
                          Math.min(
                            target.sizeInBytes,
                            Math.max(0, processedBytes)
                          ),
                        totalBytes,
                      },
                      target.relativePath
                    )
                )
              )
              stored.push({
                relativePath: target.relativePath,
                sizeInBytes: target.sizeInBytes,
              })
            } catch (error) {
              if (
                requestSignal?.aborted ||
                (error as Error)?.name === 'AbortError'
              ) {
                canceled = true
                break
              }
              addFailure(target.relativePath, error)
            }
            completedBytes += target.sizeInBytes
            completeProgress('verifying', target.relativePath, completedBytes)
          }
        } catch (error) {
          if (
            requestSignal?.aborted ||
            (error as Error)?.name === 'AbortError'
          ) {
            canceled = true
          } else {
            const remaining = targets.filter(
              target =>
                !stored.some(
                  file => file.relativePath === target.relativePath
                ) &&
                !failures.some(
                  file => file.relativePath === target.relativePath
                )
            )
            remaining.forEach(target => addFailure(target.relativePath, error))
          }
        } finally {
          credential?.password.fill(0)
        }
      } else {
        const sizeByPath = new Map(
          targets.map(
            target => [target.relativePath, target.sizeInBytes] as const
          )
        )
        const targetSet = new Set(sizeByPath.keys())
        try {
          const result = await this.withTemporaryRepositoryMutationGuard(
            repository,
            () =>
              this.cheapLfsOciSessionRunner(
                {
                  repository,
                  account: this.requireCheapLfsAccount(repository),
                  provider,
                  parallelBlobTransfers: true,
                  blobUploadConcurrency:
                    getCheapLfsUploadConcurrency(preferences),
                },
                session =>
                  pinCheapLfsFilesToOci(
                    session.context,
                    targets.map(target => ({
                      relativePath: target.relativePath,
                      expectedSizeInBytes: target.sizeInBytes,
                    })),
                    { runtime: session.runtime },
                    requestSignal,
                    progress =>
                      report(
                        cheapLfsOciCommitProgress(progress, sizeByPath),
                        progress.currentPath
                      )
                  )
              )
          )
          const files = new Map(
            result.files
              .filter(file => targetSet.has(file.relativePath))
              .map(file => [file.relativePath, file] as const)
          )
          const resultFailures = new Map(
            result.failures
              .filter(failure => targetSet.has(failure.relativePath))
              .map(failure => [failure.relativePath, failure] as const)
          )
          for (const target of targets) {
            const resultFailure = resultFailures.get(target.relativePath)
            if (resultFailure !== undefined) {
              addFailure(target.relativePath, new Error(resultFailure.message))
              continue
            }
            const file = files.get(target.relativePath)
            if (file?.changed === true) {
              stored.push({
                relativePath: target.relativePath,
                sizeInBytes: target.sizeInBytes,
              })
              continue
            }
            addFailure(
              target.relativePath,
              new Error(
                'The registry publish completed without replacing this working-tree file with a pointer.'
              )
            )
          }
          if (!result.published && result.failures.length === 0) {
            const message = new Error(
              'Cheap LFS could not publish the registry image safely.'
            )
            failures.splice(0, failures.length)
            stored.splice(0, stored.length)
            targets.forEach(target => addFailure(target.relativePath, message))
          }
        } catch (error) {
          if (
            requestSignal?.aborted ||
            (error as Error)?.name === 'AbortError'
          ) {
            canceled = true
          } else {
            targets.forEach(target => addFailure(target.relativePath, error))
          }
        }
      }
    } finally {
      await this._refreshRepository(repository)
    }

    completeProgress(
      'verifying',
      null,
      stored.reduce((sum, file) => sum + file.sizeInBytes, 0)
    )
    return { stored, failures, canceled }
  }

  /**
   * Serialize every materialization mutation for one checkout. The queue tail
   * always resolves, so a rejected/canceled request cannot poison later work.
   * Every request registers a cancelable owner from enqueue time so a cancel
   * reaches queued batches as well as the request holding the queue slot.
   */
  private withCheapLfsMaterializeLock<T>(
    repository: Repository,
    requestSignal: AbortSignal | undefined,
    operation: (signal: AbortSignal) => Promise<T>
  ): Promise<T> {
    const key = cheapLfsMaterializeRepositoryKey(repository)
    const controller = new AbortController()
    const owner: ICheapLfsMaterializeOwner = {
      controller,
      requestSignal,
    }
    const cancelOwner = () => controller.abort()
    requestSignal?.addEventListener('abort', cancelOwner, { once: true })
    if (requestSignal?.aborted) {
      controller.abort()
    }
    const owners = this.cheapLfsMaterializeOwners.get(key) ?? new Set()
    owners.add(owner)
    this.cheapLfsMaterializeOwners.set(key, owners)
    const previousMaterialize =
      this.cheapLfsMaterializeTails.get(key) ?? Promise.resolve()
    const commitGate = this.cheapLfsCommitGates?.get(key)
    const previous =
      commitGate === undefined
        ? previousMaterialize
        : Promise.all([previousMaterialize, commitGate]).then(() => undefined)
    const queued = previous
      .catch(() => undefined)
      .then(async () => {
        throwIfCheapLfsMaterializeAborted(controller.signal)
        return await operation(controller.signal)
      })
    const cleanup = () => {
      requestSignal?.removeEventListener('abort', cancelOwner)
      const pending = this.cheapLfsMaterializeOwners.get(key)
      if (pending !== undefined) {
        pending.delete(owner)
        if (pending.size === 0) {
          this.cheapLfsMaterializeOwners.delete(key)
        }
      }
      if (this.cheapLfsMaterializeTails.get(key) === tail) {
        this.cheapLfsMaterializeTails.delete(key)
      }
    }
    // Cleanup runs before this settled promise publishes its result. An
    // immediate commit after an awaited restore therefore cannot observe a
    // one-microtask stale owner and report a false "still restoring" block.
    const settled = queued.then(
      value => {
        cleanup()
        return value
      },
      error => {
        cleanup()
        throw error
      }
    )
    const tail = settled.then(
      () => undefined,
      () => undefined
    )
    this.cheapLfsMaterializeTails.set(key, tail)
    return observeCheapLfsMaterializeRequest(settled, requestSignal)
  }

  /**
   * Materialize one already-revalidated entry. Callers which can race must first
   * acquire withCheapLfsMaterializeLock and refresh pointer state inside it.
   */
  private async materializeCheapLfsEntry(
    repository: Repository,
    entry: ICheapLfsManagedPointerEntry,
    signal?: AbortSignal,
    onProgress?: (progress: ICheapLfsMaterializeTransferProgress) => void,
    releaseCache = createCheapLfsMaterializeCache()
  ): Promise<ICheapLfsMaterializeResult> {
    if (entry.workingTreeState !== 'pointer') {
      if (entry.workingTreeState === 'materialized') {
        return {
          path: Path.join(repository.path, entry.relativePath),
          bytes: entry.pointer.sizeInBytes,
        }
      }
      throw new Error(
        'This materialized Cheap LFS file has local edits. Pin it again to store the new bytes; automatic restore will not overwrite it.'
      )
    }
    if (entry.kind === 'release') {
      const ownedCredential = await this.acquireCheapLfsMaterializationPassword(
        repository,
        entry.pointer
      )
      const materialize = async (
        credential: ICheapLfsOperationPassword | undefined
      ) => {
        const result = await materializePointer(
          this.githubReleasesStore,
          repository,
          this.requireCheapLfsReadAccount(repository),
          entry.relativePath,
          signal,
          onProgress,
          defaultCheapLfsFileSystem,
          releaseCache,
          credential?.password
        )
        await this.rememberVerifiedCheapLfsEncryptionPassword(
          repository,
          credential
        )
        return result
      }
      try {
        try {
          return await materialize(ownedCredential)
        } catch (error) {
          if (
            !this.shouldReplaceStaleCheapLfsEncryptionPassword(
              ownedCredential,
              error
            )
          ) {
            throw error
          }

          const replacement = await this.replaceStaleCheapLfsEncryptionPassword(
            repository
          )
          if (replacement === null) {
            throw error
          }
          try {
            return await materialize(replacement)
          } finally {
            replacement.password.fill(0)
          }
        }
      } finally {
        ownedCredential?.password.fill(0)
      }
    }
    const result = await this.cheapLfsOciSessionRunner(
      {
        repository,
        account: getAccountForRepository(this.accounts, repository),
        provider: entry.provider,
        parallelBlobTransfers: true,
      },
      session =>
        materializeCheapLfsOciFile(
          session.context,
          entry.relativePath,
          { runtime: session.runtime },
          signal,
          progress =>
            onProgress?.(
              cheapLfsOciTransferProgress(
                progress,
                'download',
                entry.pointer.sizeInBytes
              )
            )
        )
    )
    return {
      path: Path.join(repository.path, result.relativePath),
      bytes: result.sizeInBytes,
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _materializeCheapLfsPointer(
    repository: Repository,
    trackedRelativePath: string,
    signal?: AbortSignal,
    onProgress?: (progress: IGitHubReleaseTransferProgressEvent) => void
  ): Promise<ICheapLfsMaterializeResult> {
    return await this.withCheapLfsMaterializeLock(
      repository,
      signal,
      async materializeSignal => {
        try {
          // Resolve just this one path instead of scanning all ~212k blobs.
          const entries = await listAllCheapLfsPointers(
            repository,
            defaultCheapLfsFileSystem,
            [trackedRelativePath]
          )
          const entry = entries.find(
            candidate => candidate.relativePath === trackedRelativePath
          )
          if (entry === undefined) {
            throw new Error(
              'The selected file is not a canonical Cheap LFS pointer.'
            )
          }
          if (entry.workingTreeState === 'materialized') {
            return {
              path: Path.join(repository.path, entry.relativePath),
              bytes: entry.pointer.sizeInBytes,
            }
          }
          return await this.withTemporaryRepositoryMutationGuard(
            repository,
            () =>
              this.materializeCheapLfsEntry(
                repository,
                entry,
                materializeSignal,
                onProgress
              )
          )
        } finally {
          this.cheapLfsInventoryCache?.invalidate(repository.path)
          await this._refreshRepository(repository)
        }
      }
    )
  }

  /** Republish one OCI snapshot without the selected path, then refresh. */
  public async _removeCheapLfsPointer(
    repository: Repository,
    trackedRelativePath: string,
    signal?: AbortSignal,
    onProgress?: (progress: IGitHubReleaseTransferProgressEvent) => void
  ): Promise<void> {
    try {
      // Resolve just this one path instead of scanning all ~212k blobs.
      const entries = await listAllCheapLfsPointers(
        repository,
        defaultCheapLfsFileSystem,
        [trackedRelativePath]
      )
      const entry = entries.find(
        candidate => candidate.relativePath === trackedRelativePath
      )
      if (entry?.kind !== 'oci') {
        throw new Error(
          'Only a canonical Cheap LFS OCI pointer can be removed from a registry image.'
        )
      }
      const result = await this.withTemporaryRepositoryMutationGuard(
        repository,
        () =>
          this.cheapLfsOciSessionRunner(
            {
              repository,
              account: this.requireCheapLfsAccount(repository),
              provider: entry.provider,
              parallelBlobTransfers: true,
              blobUploadConcurrency: getCheapLfsUploadConcurrency(
                repository.buildRunPreferences
              ),
            },
            session =>
              removeCheapLfsOciFile(
                session.context,
                entry.relativePath,
                { runtime: session.runtime },
                signal,
                progress =>
                  onProgress?.(cheapLfsOciTransferProgress(progress, 'upload'))
              )
          )
      )
      const failure = cheapLfsOciMutationError('remove from', result)
      if (!result.removed || failure !== null) {
        throw (
          failure ?? new Error('Cheap LFS did not remove the selected path.')
        )
      }
    } finally {
      this.cheapLfsInventoryCache?.invalidate(repository.path)
      await this._refreshRepository(repository)
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _listCheapLfsPointers(
    repository: Repository
  ): Promise<ReadonlyArray<ICheapLfsManagedPointerEntry>> {
    return listAllCheapLfsPointers(repository)
  }

  /** Install or close the reviewed repository-local cloud-compression caller. */
  public async _ensureCheapLfsCloudCompressionWorkflow(
    repository: Repository,
    preferences: IBuildRunPreferences
  ): Promise<IEnsureCheapLfsCloudCompressionResult> {
    if (isSubmoduleRepository(repository)) {
      // Temporary submodule workspaces have no persisted repository record and
      // must never inherit their parent's cloud-compression caller. The panel
      // is hidden for them; this fail-soft boundary also protects stale or
      // programmatic dispatches without producing a push-time Cheap LFS error.
      return {
        path: Path.join(
          repository.path,
          CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH
        ),
        changed: false,
        policy: 'not-github',
      }
    }

    // Record the preference generation before the first await. Two rapid
    // toggles must preserve call order even when their read-only inspections
    // finish in the opposite order.
    void this.runCheapLfsWorkflowAutoInstall(
      repository,
      false,
      preferences
    ).catch(error =>
      log.error('Background Cheap LFS workflow reconcile failed', error)
    )

    // This boundary is deliberately read-only. The gated worker repeats this
    // inspection before making any decision, so these bytes are only an
    // immediate UI hint and can never authorize a later mutation.
    const effectivePreferences = this.cheapLfsWorkflowEffectivePreferences(
      repository,
      preferences
    )
    const inspection = await inspectCheapLfsCloudCompressionWorkflow(
      repository,
      effectivePreferences
    )
    const decision = decideCheapLfsWorkflowInstall({
      policy: inspection.policy,
      provider: getCheapLfsStorageProvider(preferences),
      committedContents: await this.readCommittedCheapLfsWorkflow(repository),
      workingTreeContents: inspection.contents,
      canonicalContents: inspection.canonicalContents,
    })
    return {
      path: inspection.path,
      changed:
        decision === 'install' ||
        decision === 'publish-disable' ||
        decision === 'publish-remove',
      policy: inspection.policy,
    }
  }

  /**
   * Make cloud compression actually run on a repository that uses it.
   *
   * A repository "has" the compression workflow only when it is *committed*:
   * GitHub Actions never sees an uncommitted file, so a checkout carrying the
   * caller as an unstaged change is still a checkout where nothing compresses.
   * Every earlier entry point left the file exactly there and asked the user to
   * commit and push it themselves, which is the step that silently never
   * happened. This closes it by committing and pushing that one file for them.
   *
   * Fire-and-forget by construction: it records the newest requested policy in
   * the repository's reconcile queue and returns immediately. The worker waits
   * for the shared restore/commit gate, skips superseded generations, and
   * reports start, success, deferral, and failure as non-blocking
   * notifications. It never blocks whatever the user is doing.
   */
  public maybeAutoInstallCheapLfsCloudCompressionWorkflow(
    repository: Repository,
    preferences: IBuildRunPreferences = repository.buildRunPreferences ??
      defaultBuildRunPreferences
  ): void {
    if (isSubmoduleRepository(repository)) {
      return
    }
    void this.runCheapLfsWorkflowAutoInstall(
      repository,
      false,
      preferences
    ).catch(error =>
      log.error('Background Cheap LFS workflow reconcile failed', error)
    )
  }

  /**
   * Replace a divergent managed workflow with the canonical one, then commit
   * and push it. Only ever reached from the confirmed one-click action on the
   * "out of date" notice — nothing silently overwrites a file that exists.
   */
  public async _updateCheapLfsCloudCompressionWorkflow(
    repositoryId: number,
    noticeId: string
  ): Promise<void> {
    const repository =
      (this.selectedRepository instanceof Repository &&
      this.selectedRepository.id === repositoryId
        ? this.selectedRepository
        : this.repositories.find(candidate => candidate.id === repositoryId)) ??
      null
    if (!(repository instanceof Repository)) {
      return
    }
    if (isSubmoduleRepository(repository)) {
      return
    }
    this._dismissErrorNotice(noticeId)
    try {
      await this.runCheapLfsWorkflowAutoInstall(repository, true)
    } catch (error) {
      log.error('Confirmed Cheap LFS workflow update failed', error)
    }
  }

  /**
   * Read the exact bytes the workflow path carries at `HEAD`.
   *
   * `null` covers every way the repository can lack a committed caller — an
   * unborn branch, a detached HEAD with no such blob, a directory at the path —
   * because all of them mean the same thing here: compression does not run.
   */
  private async readCommittedCheapLfsWorkflow(
    repository: Repository
  ): Promise<string | null> {
    const result = await git(
      ['cat-file', 'blob', `HEAD:${CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH}`],
      repository.path,
      'readCommittedCheapLfsWorkflow',
      { successExitCodes: new Set([0, 128]) }
    )
    return result.exitCode === 0 ? result.stdout : null
  }

  /**
   * Detect, install, commit, and publish the managed compression caller.
   *
   * `replaceDivergent` is the user's confirmed consent to overwrite their own
   * copy; without it a file that exists is never rewritten, only reported.
   */
  private async runCheapLfsWorkflowAutoInstall(
    repository: Repository,
    replaceDivergent: boolean,
    preferences: IBuildRunPreferences = repository.buildRunPreferences ??
      defaultBuildRunPreferences
  ): Promise<void> {
    if (isSubmoduleRepository(repository)) {
      return
    }
    return await this.queueCheapLfsWorkflowReconcile(
      repository,
      preferences,
      replaceDivergent
    )
  }

  /**
   * Convert an inactive private provider to the canonical closed guard without
   * changing the persisted preference snapshot. Public inactive providers are
   * handled by removing their caller because a public guard cannot be closed.
   */
  private cheapLfsWorkflowEffectivePreferences(
    repository: Repository,
    preferences: IBuildRunPreferences
  ): IBuildRunPreferences {
    return getCheapLfsStorageProvider(preferences) !== 'release' &&
      repository.gitHubRepository?.isPrivate === true
      ? { ...preferences, cheapLfsCloudCompression: false }
      : preferences
  }

  /** Queue a generation and resolve only after the queue becomes idle. */
  private queueCheapLfsWorkflowReconcile(
    repository: Repository,
    preferences: IBuildRunPreferences,
    replaceDivergent: boolean
  ): Promise<void> {
    const key = cheapLfsMaterializeRepositoryKey(repository)
    const states =
      this.cheapLfsWorkflowReconciles ??
      (this.cheapLfsWorkflowReconciles = new Map())
    let state = states.get(key)
    if (state === undefined) {
      state = {
        generation: 0,
        latest: null,
        worker: null,
        waiters: [],
      }
      states.set(key, state)
    }
    const generation = ++state.generation
    state.latest = {
      generation,
      repository,
      // Callers pass immutable models today, but make the queued policy
      // independent of any accidental later object mutation.
      preferences: { ...preferences },
      replaceDivergent,
    }
    const completion = new Promise<void>(resolve =>
      state!.waiters.push({ resolve })
    )
    if (state.worker === null) {
      this.startCheapLfsWorkflowReconcileWorker(key, state)
    }
    return completion
  }

  private startCheapLfsWorkflowReconcileWorker(
    key: string,
    state: ICheapLfsWorkflowReconcileState
  ): void {
    const worker = this.drainCheapLfsWorkflowReconciles(state)
      .catch(error =>
        log.error('Cheap LFS workflow reconcile worker failed', error)
      )
      .finally(() => {
        if (state.worker !== worker) {
          return
        }
        state.worker = null
        if (state.latest !== null) {
          this.startCheapLfsWorkflowReconcileWorker(key, state)
          return
        }
        if (this.cheapLfsWorkflowReconciles?.get(key) === state) {
          this.cheapLfsWorkflowReconciles.delete(key)
        }
        const waiters = state.waiters.splice(0)
        for (const waiter of waiters) {
          waiter.resolve()
        }
      })
    state.worker = worker
  }

  /**
   * Hold the shared checkout gate while draining every generation that arrives
   * during the active pass. A superseded request is skipped at each async
   * boundary; its successor is then reconciled before the gate is released.
   */
  private async drainCheapLfsWorkflowReconciles(
    state: ICheapLfsWorkflowReconcileState
  ): Promise<void> {
    while (state.latest !== null) {
      const queued = state.latest
      try {
        await this.assertTemporaryRepositoryIsSafe(queued.repository)
        const acquired = await this.withCheapLfsWorkflowPublicationGate(
          queued.repository,
          async () => {
            while (state.latest !== null) {
              const request = state.latest
              const isCurrent = () =>
                state.latest?.generation === request.generation
              await this.runCheapLfsWorkflowAutoInstallWithGate(
                request.repository,
                request.replaceDivergent,
                request.preferences,
                isCurrent
              )
              if (isCurrent()) {
                state.latest = null
              }
            }
            return true
          }
        )
        if (!acquired && state.latest?.generation === queued.generation) {
          state.latest = null
        }
      } catch (error) {
        log.error('Cheap LFS workflow reconcile pass failed', error)
        if (state.latest?.generation === queued.generation) {
          state.latest = null
        }
      }
    }
  }

  /**
   * Wait for any checkout restore or commit owner, then claim the same commit
   * gate before the background publisher reads, writes, commits, or pushes.
   *
   * Restore owners register at enqueue time and later restores wait on the
   * commit gate. Re-reading both queues in a loop closes the only remaining
   * race: a restore or commit that appeared while this background task was
   * waiting simply becomes the next promise it waits for.
   */
  private async withCheapLfsWorkflowPublicationGate(
    repository: Repository,
    operation: () => Promise<boolean>
  ): Promise<boolean> {
    const key = cheapLfsMaterializeRepositoryKey(repository)
    while (this.isTemporaryRepositoryActive(repository)) {
      const materialize = this.cheapLfsMaterializeTails?.get(key)
      const commit = this.cheapLfsCommitGates?.get(key)
      const pending = [materialize, commit].filter(
        (value): value is Promise<void> => value !== undefined
      )
      if (pending.length > 0) {
        await Promise.all(pending.map(value => value.catch(() => undefined)))
        continue
      }

      const acquired = await this.withIsCommitting(repository, operation)
      if (acquired) {
        return true
      }

      // `withIsCommitting` can lose only to repository teardown, a commit, or
      // a restore. Retry a newly observable owner; otherwise the repository
      // became unavailable and this fire-and-forget pass stops quietly.
      if (
        this.cheapLfsMaterializeTails?.has(key) ||
        this.cheapLfsCommitGates?.has(key)
      ) {
        continue
      }
      return false
    }
    return false
  }

  /** Run only while `withIsCommitting` owns the checkout mutation gate. */
  private async runCheapLfsWorkflowAutoInstallWithGate(
    repository: Repository,
    replaceDivergent: boolean,
    preferences: IBuildRunPreferences,
    isCurrent: () => boolean
  ): Promise<void> {
    if (!isCurrent()) {
      return
    }
    const effectivePreferences = this.cheapLfsWorkflowEffectivePreferences(
      repository,
      preferences
    )
    const inspection = await inspectCheapLfsCloudCompressionWorkflow(
      repository,
      effectivePreferences
    )
    if (!isCurrent()) {
      return
    }
    const committedContents = await this.readCommittedCheapLfsWorkflow(
      repository
    )
    if (!isCurrent()) {
      return
    }
    const decision = decideCheapLfsWorkflowInstall({
      policy: inspection.policy,
      provider: getCheapLfsStorageProvider(preferences),
      committedContents,
      workingTreeContents: inspection.contents,
      canonicalContents: inspection.canonicalContents,
    })

    if (!isCurrent()) {
      return
    }
    if (decision === 'disabled' || decision === 'installed') {
      return
    }
    if (decision === 'blocked-visibility-unknown') {
      // Fail closed, loudly. Installing and arming a caller before GitHub has
      // confirmed visibility could spend private Actions minutes without the
      // required explicit opt-in.
      this.postPersistentErrorNotice(
        t('cheapLfs.cloud.autoInstall.visibilityUnknownTitle'),
        t('cheapLfs.cloud.autoInstall.visibilityUnknownBody'),
        cheapLfsWorkflowNoticeDedupeKey(repository.id, 'visibility-unknown'),
        repository.id
      )
      return
    }
    if (decision === 'external-builder') {
      await this.reportCheapLfsEncryptedBuilderRoute(repository)
      return
    }
    if (decision === 'blocked-unowned') {
      // Somebody else's file occupies the path. Never rewrite it, and never
      // offer to: the app has no idea what it does.
      this.postPersistentErrorNotice(
        t('cheapLfs.cloud.autoInstall.unownedTitle'),
        t('cheapLfs.cloud.autoInstall.unownedBody', {
          path: CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
        }),
        cheapLfsWorkflowNoticeDedupeKey(repository.id, 'unowned'),
        repository.id
      )
      return
    }
    if (decision === 'offer-update' && !replaceDivergent) {
      this.postCheapLfsWorkflowUpdateNotice(repository)
      return
    }

    try {
      const publication = await this.prepareCheapLfsWorkflowPublication(
        repository,
        isCurrent
      )
      if (publication === null || !isCurrent()) {
        return
      }
      repository = publication.repository

      this.postNotification({
        kind: 'cheap-lfs',
        title: t('cheapLfs.cloud.autoInstall.startedTitle'),
        body: t('cheapLfs.cloud.autoInstall.startedBody', {
          path: CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
        }),
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })

      // The hardened writer owns every filesystem check (symlink, hard link,
      // redirected directory, oversized file); this never writes the path
      // itself. A confirmed update is the only caller allowed to reach it with
      // a divergent managed file in place, and the writer still refuses an
      // unowned one.
      const written =
        decision === 'publish-remove'
          ? await removeCheapLfsCloudCompressionWorkflow(
              repository,
              effectivePreferences,
              undefined,
              isCurrent
            )
          : await ensureCheapLfsCloudCompressionWorkflow(
              repository,
              effectivePreferences,
              undefined,
              isCurrent
            )
      const rollbackMutation = async () => {
        if (written.changed) {
          await restoreCheapLfsCloudCompressionWorkflowSnapshot(
            repository,
            inspection.contents,
            written.snapshot
          )
        }
        await this._loadStatus(repository)
      }
      if (!isCurrent()) {
        await rollbackMutation()
        return
      }
      const staged = await inspectCheapLfsCloudCompressionWorkflow(
        repository,
        effectivePreferences
      )
      if (!isCurrent()) {
        await rollbackMutation()
        return
      }
      const stagedMatchesPolicy =
        decision === 'publish-remove'
          ? staged.contents === null
          : decision === 'publish-disable'
          ? staged.contents === null ||
            staged.contents === staged.canonicalContents
          : staged.contents === staged.canonicalContents
      if (
        !stagedMatchesPolicy ||
        !cheapLfsWorkflowSnapshotsMatch(staged.snapshot, written.snapshot)
      ) {
        throw new Error(
          'the workflow file did not match the exact scheduler write after it was written'
        )
      }
      if (written.changed) {
        await this._loadStatus(repository)
      }
      await this.commitAndPublishCheapLfsWorkflow(
        repository,
        publication.before,
        publication.decision,
        written.snapshot,
        isCurrent,
        rollbackMutation
      )
    } catch (error) {
      if (isCurrent()) {
        this.postCheapLfsWorkflowFailure(
          repository,
          error instanceof Error ? error.message : String(error)
        )
      }
    }
  }

  /**
   * Resolve and prove the one branch the background publisher may mutate.
   * This runs inside the commit/materialize gate and before the workflow writer,
   * so a stale remote, feature branch, detached checkout, or missing default
   * branch cannot leave even a new working-tree policy behind.
   */
  private async prepareCheapLfsWorkflowPublication(
    repository: Repository,
    isCurrent: () => boolean = () => true
  ): Promise<{
    readonly repository: Repository
    readonly before: ICheapLfsWorkflowPublicationState
    readonly decision: CheapLfsWorkflowPublishDecision
  } | null> {
    try {
      repository = await this.repositoryWithCanonicalRemoteForNetwork(
        repository,
        true
      )
    } catch (error) {
      if (isCurrent()) {
        this.postCheapLfsWorkflowFailure(
          repository,
          error instanceof Error ? error.message : String(error)
        )
      }
      return null
    }
    if (!isCurrent()) {
      return null
    }

    const before = await this.readCheapLfsWorkflowPublicationState(repository)
    if (!isCurrent()) {
      return null
    }
    const decision = decideCheapLfsWorkflowPublish(before)
    if (decision === 'defer-non-default') {
      this.postNotification({
        kind: 'cheap-lfs',
        title: t('cheapLfs.cloud.autoInstall.pendingDefaultTitle'),
        body: t('cheapLfs.cloud.autoInstall.pendingDefaultBody', {
          branch: before.branchName ?? '',
          defaultBranch: before.defaultBranchName ?? '',
        }),
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
      return null
    }
    if (cheapLfsWorkflowPublishIsBlocked(decision)) {
      const reasonKey = cheapLfsWorkflowPublishReasonKey(decision)
      this.postCheapLfsWorkflowFailure(
        repository,
        '',
        reasonKey ?? 'cheapLfs.cloud.autoInstall.failedUnknown'
      )
      return null
    }

    return { repository, before, decision }
  }

  /**
   * Report — never perform — the private-repository compression route.
   *
   * A private repository is deliberately left without a caller: every pass of
   * this long, bandwidth-heavy job would bill the user's own Actions minutes.
   * Compression belongs on a free public runner through the encrypted builder
   * instead, so this prepares that registration, proves through the leak guard
   * that no public byte of it names the repository, and then stops. Creating
   * the public builder and writing its secrets happens outside this app, and
   * nothing here falls back to spending private minutes or publishes anything.
   */
  private async reportCheapLfsEncryptedBuilderRoute(
    repository: Repository
  ): Promise<void> {
    const identity = cheapLfsPrivateIdentityFromRepository(repository)
    let preparation: CheapLfsEncryptedBuilderPreparation
    try {
      preparation = await prepareCheapLfsEncryptedBuilder(identity)
    } catch (error) {
      // Fail closed and loudly. Nothing was installed and nothing was
      // published; say so rather than leaving a silent gap.
      log.error('Cheap LFS encrypted builder preparation failed', error)
      this.postPersistentErrorNotice(
        t('cheapLfs.cloud.autoInstall.builderTitle'),
        t('cheapLfs.cloud.autoInstall.builderPreparationFailedBody'),
        cheapLfsWorkflowNoticeDedupeKey(repository.id, 'external-builder'),
        repository.id
      )
      return
    }
    const blocker = preparation.blocker
    const body =
      preparation.kind === 'registration-required'
        ? t(cheapLfsEncryptedBuilderBlockerKey(blocker), {
            builder: preparation.registration.builderName,
            project: preparation.registration.projectId,
            secrets: preparation.registration.secrets
              .map(secret => secret.name)
              .join(', '),
          })
        : t(cheapLfsEncryptedBuilderBlockerKey(blocker))
    this.postPersistentErrorNotice(
      t('cheapLfs.cloud.autoInstall.builderTitle'),
      body,
      cheapLfsWorkflowNoticeDedupeKey(
        repository.id,
        blocker === 'leak-refused' ? 'leak-refused' : 'external-builder'
      ),
      repository.id
    )
  }

  /**
   * Commit the single workflow path and publish it, then prove the publication
   * from the remote rather than from a successful `git push`.
   */
  private async commitAndPublishCheapLfsWorkflow(
    repository: Repository,
    before: ICheapLfsWorkflowPublicationState,
    decision: CheapLfsWorkflowPublishDecision,
    expectedWorkingTree: ICheapLfsWorkflowSnapshot | null,
    isCurrent: () => boolean = () => true,
    rollbackWorkingTree: () => Promise<void> = async () => {}
  ): Promise<void> {
    if (!isCurrent()) {
      await rollbackWorkingTree()
      return
    }
    const committed = await this.commitCheapLfsWorkflowPath(
      repository,
      before,
      expectedWorkingTree,
      isCurrent
    )
    if (committed === null) {
      // Nothing to commit means the tree already carried this exact content at
      // HEAD; the detection above raced with another writer. Not a failure.
      if (!isCurrent()) {
        await rollbackWorkingTree()
      }
      return
    }
    if (!isCurrent()) {
      await this.rollbackCheapLfsWorkflowCommitRef(
        repository,
        before,
        committed
      )
      await rollbackWorkingTree()
      return
    }
    await this._loadStatus(repository)
    await this.gitStoreCache.get(repository).loadBranches()
    if (!isCurrent()) {
      await this.rollbackCheapLfsWorkflowCommitRef(
        repository,
        before,
        committed
      )
      await rollbackWorkingTree()
      return
    }

    if (decision === 'defer-unpushed-commits') {
      // Pushing here would publish local commits the user never asked to
      // publish. The workflow rides out with their own next push instead.
      this.postNotification({
        kind: 'cheap-lfs',
        title: t('cheapLfs.cloud.autoInstall.deferredTitle'),
        body: t('cheapLfs.cloud.autoInstall.deferredBody', {
          path: CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
          remote: before.remoteName ?? '',
        }),
        repositoryId: repository.id,
        action: { kind: 'open-repository', repositoryId: repository.id },
      })
      return
    }

    // `anchor` uses the same exact create-only CAS as an existing branch. A
    // generic release-anchor check could see a branch that appeared after the
    // workflow commit and incorrectly report success for somebody else's tip.
    const pushState = await this.pushCheapLfsWorkflowCommit(
      repository,
      before,
      committed,
      isCurrent
    )
    if (pushState === 'not-started' && !isCurrent()) {
      await this.rollbackCheapLfsWorkflowCommitRef(
        repository,
        before,
        committed
      )
      await rollbackWorkingTree()
    }
  }

  /**
   * Publish exactly this commit through the batching push machinery, which
   * refuses unless the remote still holds the tip the commit was built on, then
   * re-reads the remote to prove the new tip.
   */
  private async pushCheapLfsWorkflowCommit(
    repository: Repository,
    before: ICheapLfsWorkflowPublicationState,
    committed: ICheapLfsWorkflowCommitReceipt,
    isCurrent: () => boolean = () => true
  ): Promise<'not-started' | 'started'> {
    const { commitSha } = committed
    const remoteName = before.remoteName
    const branchName = before.branchName
    const remoteBranchRef = before.remoteBranchRef
    if (
      remoteName === null ||
      branchName === null ||
      remoteBranchRef === null ||
      remoteBranchRef !== `refs/heads/${branchName}`
    ) {
      this.postCheapLfsWorkflowFailure(repository, '')
      return 'not-started'
    }
    const remote = this.gitStoreCache
      .get(repository)
      .remotes.find(candidate => candidate.name === remoteName)
    if (remote === undefined) {
      this.postCheapLfsWorkflowFailure(
        repository,
        '',
        'cheapLfs.cloud.autoInstall.failedNoRemote'
      )
      return 'not-started'
    }
    const session = this.createCheapLfsWorkflowLocalCommitBatchingGitSession(
      repository,
      {
        remote,
        remoteBranchRef,
        accountKey: getRepositoryCredentialAccountKey(
          this.accounts,
          repository
        ),
        isBackgroundTask: true,
        // App-generated, single-file, and unattended: a `pre-push` hook that
        // waits on a prompt nobody is watching would hang this background task
        // forever. The user's own reviewed push still runs every hook.
        skipPushHooks: true,
      }
    )
    if (
      !isCurrent() ||
      !(await this.proveCheapLfsWorkflowCommit(
        repository,
        before,
        committed
      )) ||
      !isCurrent()
    ) {
      if (isCurrent()) {
        this.postCheapLfsWorkflowFailure(
          repository,
          'the workflow commit parent, path set, or current branch tip changed before push'
        )
      }
      return 'not-started'
    }
    const result = await session.operations.push({
      remoteName,
      localBranchRef: remoteBranchRef,
      remoteBranchRef,
      // The remote must still be exactly where this commit's parent is, so the
      // push can only ever add this one commit.
      expectedRemoteSha: before.remoteBranchSha,
      headSha: commitSha,
      force: false,
    })
    if (result !== 'pushed') {
      if (isCurrent()) {
        this.postCheapLfsWorkflowFailure(repository, `git push ${result}`)
      }
      // `rejected` is returned only before pushExact runs, so the remote is
      // proven untouched and a superseded local transaction may be rolled
      // back. `unknown` (or a thrown transport error) is visibility-uncertain
      // and must never trigger a speculative local rollback.
      return result === 'rejected' ? 'not-started' : 'started'
    }
    const proven = await session.operations.readRemoteTip({
      remoteName,
      remoteBranchRef,
    })
    if (proven !== commitSha) {
      if (isCurrent()) {
        this.postCheapLfsWorkflowFailure(
          repository,
          'the remote branch tip did not match the published commit'
        )
      }
      return 'started'
    }
    if (!isCurrent()) {
      return 'started'
    }
    await this._refreshRepository(repository)
    if (isCurrent()) {
      this.postCheapLfsWorkflowSuccess(repository, branchName)
    }
    return 'started'
  }

  /** Injectable seam for exact rejected-versus-uncertain push tests. */
  private createCheapLfsWorkflowLocalCommitBatchingGitSession(
    repository: Repository,
    options: Parameters<typeof createLocalCommitBatchingGitSession>[1]
  ): ReturnType<typeof createLocalCommitBatchingGitSession> {
    return createLocalCommitBatchingGitSession(repository, options)
  }

  /** Injectable seam used to prove preparation remains inside the commit gate. */
  private createLegacyLocalCommitBatchingGitSession(
    repository: Repository,
    options: Parameters<typeof createLocalCommitBatchingGitSession>[1]
  ): ReturnType<typeof createLocalCommitBatchingGitSession> {
    return createLocalCommitBatchingGitSession(repository, options)
  }

  /**
   * Prove the exact app-generated commit before publishing it. This catches a
   * local commit that appeared after the remote snapshot, a pathspec that
   * accidentally included another file, or HEAD moving away from the reviewed
   * workflow commit.
   */
  private async proveCheapLfsWorkflowCommit(
    repository: Repository,
    before: ICheapLfsWorkflowPublicationState,
    committed: ICheapLfsWorkflowCommitReceipt
  ): Promise<boolean> {
    const { commitSha, expectedBlobSha, expectedWorkingTree } = committed
    const expectedBranch = before.defaultBranchName
    if (
      expectedBranch === null ||
      before.branchName !== expectedBranch ||
      before.remoteBranchRef !== `refs/heads/${expectedBranch}`
    ) {
      return false
    }
    const localBranchRef = `refs/heads/${expectedBranch}`
    const [parents, paths, head, symbolicHead, localDefault, treeEntry] =
      await Promise.all([
        git(
          ['rev-list', '--parents', '-n', '1', commitSha],
          repository.path,
          'proveCheapLfsWorkflowCommitParents',
          { successExitCodes: new Set([0, 128]), isBackgroundTask: true }
        ),
        git(
          [
            'diff-tree',
            '--root',
            '--no-commit-id',
            '--name-only',
            '-r',
            commitSha,
          ],
          repository.path,
          'proveCheapLfsWorkflowCommitPaths',
          { successExitCodes: new Set([0, 128]), isBackgroundTask: true }
        ),
        git(
          ['rev-parse', '--verify', 'HEAD^{commit}'],
          repository.path,
          'proveCheapLfsWorkflowCommitHead',
          { successExitCodes: new Set([0, 128]), isBackgroundTask: true }
        ),
        git(
          ['symbolic-ref', '--quiet', 'HEAD'],
          repository.path,
          'proveCheapLfsWorkflowSymbolicHead',
          { successExitCodes: new Set([0, 1, 128]), isBackgroundTask: true }
        ),
        git(
          ['rev-parse', '--verify', `${localBranchRef}^{commit}`],
          repository.path,
          'proveCheapLfsWorkflowDefaultBranchTip',
          { successExitCodes: new Set([0, 128]), isBackgroundTask: true }
        ),
        git(
          [
            'ls-tree',
            '-z',
            commitSha,
            '--',
            CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
          ],
          repository.path,
          'proveCheapLfsWorkflowCommitBlob',
          { successExitCodes: new Set([0, 128]), isBackgroundTask: true }
        ),
      ])
    if (
      parents.exitCode !== 0 ||
      paths.exitCode !== 0 ||
      head.exitCode !== 0 ||
      symbolicHead.exitCode !== 0 ||
      localDefault.exitCode !== 0 ||
      treeEntry.exitCode !== 0 ||
      head.stdout.trim() !== commitSha ||
      symbolicHead.stdout.trim() !== localBranchRef ||
      localDefault.stdout.trim() !== commitSha
    ) {
      return false
    }
    const expectedTreeEntry =
      expectedBlobSha === null
        ? ''
        : `100644 blob ${expectedBlobSha}\t${CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH}\0`
    if (
      treeEntry.stdout !== expectedTreeEntry ||
      !(await this.cheapLfsWorkflowWorkingTreeMatches(
        repository,
        expectedWorkingTree
      ))
    ) {
      return false
    }
    const ancestry = parents.stdout.trim().split(/\s+/)
    const expectedParent = before.localTipShaBeforeCommit
    const parentMatches =
      ancestry[0] === commitSha &&
      (expectedParent === null
        ? ancestry.length === 1
        : ancestry.length === 2 && ancestry[1] === expectedParent)
    const changedPaths = paths.stdout
      .split(/\r?\n/)
      .map(path => path.trim())
      .filter(path => path.length > 0)
    return (
      parentMatches &&
      changedPaths.length === 1 &&
      changedPaths[0] === CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH
    )
  }

  /**
   * Commit only the workflow path, leaving the user's staged selection and
   * every other change exactly as they were.
   *
   * A private temporary index is seeded from the exact reviewed parent, stages
   * only the workflow path, and feeds `commit-tree`; the user's real index is
   * never used to construct the commit. The exact default-branch ref advances
   * through compare-and-swap, after which only this managed path is aligned in
   * the real index. `commit-tree` invokes no hooks, so an unattended prompt
   * cannot hang the publisher. Returns `null` when there was nothing to commit.
   */
  private async commitCheapLfsWorkflowPath(
    repository: Repository,
    before: ICheapLfsWorkflowPublicationState,
    expectedWorkingTree: ICheapLfsWorkflowSnapshot | null,
    shouldProceed: () => boolean = () => true
  ): Promise<ICheapLfsWorkflowCommitReceipt | null> {
    const branchName = before.branchName
    if (branchName === null || !shouldProceed()) {
      return null
    }
    const temporaryIndexDirectory = await mkdtemp(
      Path.join(tmpdir(), 'desktop-material-cloud-workflow-index-')
    )
    const commitEnvironment = {
      GIT_INDEX_FILE: Path.join(temporaryIndexDirectory, 'index'),
    }
    const localBranchRef = `refs/heads/${branchName}`
    const expectedParent = before.localTipShaBeforeCommit
    let indexTransaction: ICheapLfsWorkflowIndexTransaction | null = null
    let refUpdatedTo: string | null = null
    let indexCommitted = false
    try {
      indexTransaction = await this.beginCheapLfsWorkflowIndexTransaction(
        repository,
        temporaryIndexDirectory
      )
      if (!indexTransaction.indexExisted) {
        throw new Error(
          'the real Git index was absent before workflow publication'
        )
      }
      if (
        !shouldProceed() ||
        !(await this.cheapLfsWorkflowWorkingTreeMatches(
          repository,
          expectedWorkingTree
        ))
      ) {
        return null
      }
      if (expectedParent !== null) {
        const indexPath = await git(
          [
            'diff',
            '--cached',
            '--quiet',
            expectedParent,
            '--',
            CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
          ],
          repository.path,
          'proveCheapLfsWorkflowIndexPathUnstaged',
          {
            env: indexTransaction.environment,
            successExitCodes: new Set([0, 1]),
            isBackgroundTask: true,
          }
        )
        if (indexPath.exitCode !== 0) {
          throw new Error(
            'the managed workflow already has a user-staged change'
          )
        }
      } else if (indexTransaction.priorEntry !== '') {
        throw new Error('the managed workflow already has a user-staged change')
      }
      await git(
        expectedParent === null
          ? ['read-tree', '--empty']
          : ['read-tree', expectedParent],
        repository.path,
        'seedCheapLfsWorkflowCommitIndex',
        { env: commitEnvironment, isBackgroundTask: true }
      )
      const expectedBlobSha = await this.writeCheapLfsWorkflowExpectedBlob(
        repository,
        expectedWorkingTree
      )
      await this.stageCheapLfsWorkflowIndexEntry(
        repository,
        commitEnvironment,
        expectedBlobSha
      )
      if (
        !(await this.cheapLfsWorkflowWorkingTreeMatches(
          repository,
          expectedWorkingTree
        ))
      ) {
        throw new Error(
          'the managed workflow changed before its exact blob could be committed'
        )
      }
      const tree = await git(
        ['write-tree'],
        repository.path,
        'writeCheapLfsCloudCompressionWorkflowTree',
        { env: commitEnvironment, isBackgroundTask: true }
      )
      const treeSha = tree.stdout.trim()
      if (!/^[0-9a-f]{40}$/.test(treeSha)) {
        throw new Error('Git did not return the workflow policy tree.')
      }
      if (expectedParent !== null) {
        const parentTree = await git(
          ['rev-parse', '--verify', `${expectedParent}^{tree}`],
          repository.path,
          'readCheapLfsWorkflowParentTree',
          { isBackgroundTask: true }
        )
        if (parentTree.stdout.trim() === treeSha) {
          return null
        }
      }
      if (!shouldProceed()) {
        return null
      }
      const commit = await git(
        [
          'commit-tree',
          treeSha,
          ...(expectedParent === null ? [] : ['-p', expectedParent]),
          '-m',
          CheapLfsWorkflowInstallCommitMessage,
        ],
        repository.path,
        'commitCheapLfsCloudCompressionWorkflow',
        { env: commitEnvironment, isBackgroundTask: true }
      )
      const commitSha = commit.stdout.trim()
      if (!/^[0-9a-f]{40}$/.test(commitSha) || !shouldProceed()) {
        return null
      }
      await this.stageCheapLfsWorkflowIndexEntry(
        repository,
        indexTransaction.environment,
        expectedBlobSha
      )
      const committedEntry = await this.readCheapLfsWorkflowIndexEntry(
        repository,
        indexTransaction.environment
      )
      const expectedEntry =
        expectedBlobSha === null
          ? ''
          : `100644 ${expectedBlobSha} 0\t${CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH}\0`
      if (committedEntry !== expectedEntry) {
        throw new Error(
          'the prepared workflow index entry did not match the expected blob'
        )
      }
      const committedIndexContents = await readFile(indexTransaction.lockPath)
      if (
        !(await this.cheapLfsWorkflowHeadMatches(
          repository,
          localBranchRef,
          expectedParent
        )) ||
        !(await this.cheapLfsWorkflowWorkingTreeMatches(
          repository,
          expectedWorkingTree
        )) ||
        !(await this.cheapLfsWorkflowIndexPreimageMatches(indexTransaction)) ||
        !shouldProceed()
      ) {
        return null
      }
      await git(
        [
          'update-ref',
          localBranchRef,
          commitSha,
          expectedParent ?? '0'.repeat(40),
        ],
        repository.path,
        'publishCheapLfsWorkflowCommitLocally',
        { isBackgroundTask: true }
      )
      refUpdatedTo = commitSha
      if (
        !shouldProceed() ||
        !(await this.cheapLfsWorkflowHeadMatches(
          repository,
          localBranchRef,
          commitSha
        )) ||
        !(await this.cheapLfsWorkflowWorkingTreeMatches(
          repository,
          expectedWorkingTree
        )) ||
        !(await this.cheapLfsWorkflowIndexPreimageMatches(indexTransaction))
      ) {
        await this.rollbackCheapLfsWorkflowLocalRef(
          repository,
          localBranchRef,
          expectedParent,
          commitSha
        )
        refUpdatedTo = null
        return null
      }
      await this.commitCheapLfsWorkflowIndexTransaction(indexTransaction)
      indexCommitted = true
      return {
        commitSha,
        expectedBlobSha,
        expectedWorkingTree,
        index: {
          indexPath: indexTransaction.indexPath,
          priorContents: indexTransaction.priorContents,
          committedContents: committedIndexContents,
          priorEntry: indexTransaction.priorEntry,
          committedEntry,
        },
      }
    } catch (error) {
      if (refUpdatedTo !== null && !indexCommitted) {
        await this.rollbackCheapLfsWorkflowLocalRef(
          repository,
          localBranchRef,
          expectedParent,
          refUpdatedTo
        )
        refUpdatedTo = null
      }
      throw error
    } finally {
      if (indexTransaction !== null && !indexCommitted) {
        await this.abortCheapLfsWorkflowIndexTransaction(indexTransaction)
      }
      await rm(temporaryIndexDirectory, {
        recursive: true,
        force: true,
      }).catch(error =>
        log.error('Could not remove the cloud workflow scratch index', error)
      )
    }
  }

  /** Undo only the exact unpublished app ref/index receipt under a new lock. */
  private async rollbackCheapLfsWorkflowCommitRef(
    repository: Repository,
    before: ICheapLfsWorkflowPublicationState,
    committed: ICheapLfsWorkflowCommitReceipt
  ): Promise<void> {
    const branchName = before.branchName
    if (branchName === null) {
      return
    }
    const localBranchRef = `refs/heads/${branchName}`
    const previous = before.localTipShaBeforeCommit
    const temporaryIndexDirectory = await mkdtemp(
      Path.join(tmpdir(), 'desktop-material-cloud-workflow-rollback-index-')
    )
    let transaction: ICheapLfsWorkflowIndexTransaction | null = null
    let refRolledBack = false
    let indexCommitted = false
    try {
      transaction = await this.beginCheapLfsWorkflowIndexTransaction(
        repository,
        temporaryIndexDirectory
      )
      if (
        !(await this.cheapLfsWorkflowHeadMatches(
          repository,
          localBranchRef,
          committed.commitSha
        ))
      ) {
        return
      }
      const managedPathStillAppOwned =
        transaction.priorEntry === committed.index.committedEntry
      if (managedPathStillAppOwned) {
        if (
          transaction.priorContents.equals(committed.index.committedContents)
        ) {
          await writeFile(transaction.lockPath, committed.index.priorContents)
        } else {
          await this.restoreCheapLfsWorkflowIndexEntry(
            repository,
            transaction.environment,
            committed.index.priorEntry
          )
        }
      }
      await this.rollbackCheapLfsWorkflowLocalRef(
        repository,
        localBranchRef,
        previous,
        committed.commitSha
      )
      refRolledBack = true
      if (!managedPathStillAppOwned) {
        return
      }
      if (!(await this.cheapLfsWorkflowIndexPreimageMatches(transaction))) {
        throw new Error(
          'the Git index changed outside its lock during workflow rollback'
        )
      }
      try {
        await this.commitCheapLfsWorkflowIndexTransaction(transaction)
        indexCommitted = true
      } catch (error) {
        await git(
          [
            'update-ref',
            localBranchRef,
            committed.commitSha,
            previous ?? '0'.repeat(40),
          ],
          repository.path,
          'restoreCheapLfsWorkflowCommitAfterIndexRollbackFailure',
          { isBackgroundTask: true }
        )
        refRolledBack = false
        throw error
      }
    } finally {
      if (transaction !== null && !indexCommitted) {
        await this.abortCheapLfsWorkflowIndexTransaction(transaction)
      }
      if (refRolledBack && !indexCommitted) {
        // A user staged the managed path after our transaction. Its exact index
        // entry stays untouched; only the exact unpublished app ref rolled back.
      }
      await rm(temporaryIndexDirectory, {
        recursive: true,
        force: true,
      }).catch(error =>
        log.error(
          'Could not remove the cloud workflow rollback scratch index',
          error
        )
      )
    }
  }

  private async beginCheapLfsWorkflowIndexTransaction(
    repository: Repository,
    temporaryIndexDirectory: string
  ): Promise<ICheapLfsWorkflowIndexTransaction> {
    const resolved = await git(
      ['rev-parse', '--path-format=absolute', '--git-path', 'index'],
      repository.path,
      'resolveCheapLfsWorkflowIndexPath',
      { isBackgroundTask: true }
    )
    const indexPath = resolved.stdout.trim()
    if (!Path.isAbsolute(indexPath)) {
      throw new Error('Git did not return an absolute worktree index path.')
    }
    const lockPath = `${indexPath}.lock`
    let indexExisted = true
    let ownsLock = false
    try {
      await copyFile(indexPath, lockPath, FsConstants.COPYFILE_EXCL)
      ownsLock = true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error
      }
      indexExisted = false
      const emptyIndexPath = Path.join(temporaryIndexDirectory, 'empty-index')
      await git(
        ['read-tree', '--empty'],
        repository.path,
        'seedEmptyCheapLfsWorkflowRealIndex',
        {
          env: { GIT_INDEX_FILE: emptyIndexPath },
          isBackgroundTask: true,
        }
      )
      await copyFile(emptyIndexPath, lockPath, FsConstants.COPYFILE_EXCL)
      ownsLock = true
    }
    try {
      const environment = { GIT_INDEX_FILE: lockPath }
      const priorContents = await readFile(lockPath)
      const priorEntry = await this.readCheapLfsWorkflowIndexEntry(
        repository.path,
        environment
      )
      return {
        indexPath,
        indexExisted,
        lockPath,
        environment,
        priorContents,
        priorEntry,
      }
    } catch (error) {
      if (ownsLock) {
        await Promise.all([
          unlink(lockPath).catch(() => undefined),
          unlink(`${lockPath}.lock`).catch(() => undefined),
        ])
      }
      throw error
    }
  }

  private async readCheapLfsWorkflowIndexEntry(
    repository: Repository | string,
    environment: Readonly<Record<string, string>>
  ): Promise<string> {
    const path = typeof repository === 'string' ? repository : repository.path
    const entry = await git(
      [
        'ls-files',
        '--stage',
        '-z',
        '--',
        CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
      ],
      path,
      'readCheapLfsWorkflowIndexEntry',
      { env: environment, isBackgroundTask: true }
    )
    return entry.stdout
  }

  private async stageCheapLfsWorkflowIndexEntry(
    repository: Repository,
    environment: Readonly<Record<string, string>>,
    expectedBlobSha: string | null
  ): Promise<void> {
    await git(
      expectedBlobSha === null
        ? [
            'update-index',
            '--force-remove',
            '--',
            CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
          ]
        : [
            'update-index',
            '--add',
            '--cacheinfo',
            '100644',
            expectedBlobSha,
            CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
          ],
      repository.path,
      'stageExactCheapLfsWorkflowIndexEntry',
      { env: environment, isBackgroundTask: true }
    )
  }

  private async restoreCheapLfsWorkflowIndexEntry(
    repository: Repository,
    environment: Readonly<Record<string, string>>,
    priorEntry: string
  ): Promise<void> {
    if (priorEntry === '') {
      await this.stageCheapLfsWorkflowIndexEntry(repository, environment, null)
      return
    }
    await git(
      ['update-index', '-z', '--index-info'],
      repository.path,
      'restoreExactCheapLfsWorkflowIndexEntry',
      { env: environment, stdin: priorEntry, isBackgroundTask: true }
    )
  }

  private async writeCheapLfsWorkflowExpectedBlob(
    repository: Repository,
    expectedWorkingTree: ICheapLfsWorkflowSnapshot | null
  ): Promise<string | null> {
    if (expectedWorkingTree === null) {
      return null
    }
    const blob = await git(
      ['hash-object', '-w', '--stdin'],
      repository.path,
      'writeExpectedCheapLfsWorkflowBlob',
      {
        stdin: expectedWorkingTree.contents,
        isBackgroundTask: true,
      }
    )
    const sha = blob.stdout.trim()
    if (!/^[0-9a-f]{40}$/.test(sha)) {
      throw new Error('Git did not return the expected workflow blob.')
    }
    return sha
  }

  private async cheapLfsWorkflowWorkingTreeMatches(
    repository: Repository,
    expected: ICheapLfsWorkflowSnapshot | null
  ): Promise<boolean> {
    const inspection = await inspectCheapLfsCloudCompressionWorkflow(repository)
    return cheapLfsWorkflowSnapshotsMatch(inspection.snapshot, expected)
  }

  private async cheapLfsWorkflowIndexPreimageMatches(
    transaction: ICheapLfsWorkflowIndexTransaction
  ): Promise<boolean> {
    try {
      return (await readFile(transaction.indexPath)).equals(
        transaction.priorContents
      )
    } catch (error) {
      return (
        !transaction.indexExisted &&
        (error as NodeJS.ErrnoException).code === 'ENOENT'
      )
    }
  }

  /** Injectable seam for deterministic index-publication failure tests. */
  private async commitCheapLfsWorkflowIndexTransaction(
    transaction: ICheapLfsWorkflowIndexTransaction
  ): Promise<void> {
    await renameWithRetry(transaction.lockPath, transaction.indexPath)
  }

  private async abortCheapLfsWorkflowIndexTransaction(
    transaction: ICheapLfsWorkflowIndexTransaction
  ): Promise<void> {
    await Promise.all([
      unlink(transaction.lockPath).catch(() => undefined),
      unlink(`${transaction.lockPath}.lock`).catch(() => undefined),
    ])
  }

  private async rollbackCheapLfsWorkflowLocalRef(
    repository: Repository,
    localBranchRef: string,
    previous: string | null,
    commitSha: string
  ): Promise<void> {
    await git(
      previous === null
        ? ['update-ref', '-d', localBranchRef, commitSha]
        : ['update-ref', localBranchRef, previous, commitSha],
      repository.path,
      'rollbackSupersededCheapLfsWorkflowCommit',
      { isBackgroundTask: true }
    )
  }

  /** Prove both symbolic HEAD and its exact local branch tip. */
  private async cheapLfsWorkflowHeadMatches(
    repository: Repository,
    localBranchRef: string,
    expectedSha: string | null
  ): Promise<boolean> {
    const [symbolic, tip] = await Promise.all([
      git(
        ['symbolic-ref', '--quiet', 'HEAD'],
        repository.path,
        'readCheapLfsWorkflowSymbolicHead',
        { successExitCodes: new Set([0, 1, 128]), isBackgroundTask: true }
      ),
      git(
        ['rev-parse', '--verify', `${localBranchRef}^{commit}`],
        repository.path,
        'readCheapLfsWorkflowLocalBranchTip',
        { successExitCodes: new Set([0, 128]), isBackgroundTask: true }
      ),
    ])
    return (
      symbolic.exitCode === 0 &&
      symbolic.stdout.trim() === localBranchRef &&
      (expectedSha === null
        ? tip.exitCode !== 0
        : tip.exitCode === 0 && tip.stdout.trim() === expectedSha)
    )
  }

  /** Read the branch and remote facts the publish decision is made from. */
  private async readCheapLfsWorkflowPublicationState(
    repository: Repository
  ): Promise<ICheapLfsWorkflowPublicationState> {
    // `repositoryWithCanonicalRemoteForNetwork` refreshed this model from the
    // provider. Do not substitute Git's inferred default branch: it may fall
    // back to init.defaultBranch or a stale remote HEAD.
    const defaultBranchName = repository.defaultBranch
    const remoteBranchRef =
      defaultBranchName === null ? null : `refs/heads/${defaultBranchName}`
    const state = await this.readCheapLfsPublicationState(
      repository,
      defaultBranchName
    )
    return {
      hasGitHubRepository: state.hasGitHubRepository,
      remoteName: state.remoteName,
      branchName: state.branchName,
      defaultBranchName,
      remoteBranchRef,
      localTipShaBeforeCommit: state.localTipSha,
      remoteBranchSha: state.remoteBranchSha,
    }
  }

  /** Report a completed background install. */
  private postCheapLfsWorkflowSuccess(
    repository: Repository,
    branch: string
  ): void {
    this.postNotification({
      kind: 'cheap-lfs',
      title: t('cheapLfs.cloud.autoInstall.succeededTitle'),
      body: t('cheapLfs.cloud.autoInstall.succeededBody', {
        path: CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
        branch,
      }),
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
  }

  /**
   * Report a failed background install with a reason the user can act on.
   *
   * The raw Git text is classified first — the `workflow` scope refusal in
   * particular reads like an unexplained permissions bug — and is always
   * sanitized before it reaches the notice.
   */
  private postCheapLfsWorkflowFailure(
    repository: Repository,
    detail: string,
    reasonKey?: TranslationKey
  ): void {
    const key =
      reasonKey ??
      cheapLfsWorkflowPushFailureKey(
        classifyCheapLfsWorkflowPushFailure(detail)
      )
    const sanitized = sanitizeCheapLfsFailureReason(detail)
    const reason =
      sanitized.length === 0
        ? t(key)
        : t('cheapLfs.firstPublish.reasonWithDetail', {
            reason: t(key),
            detail: sanitized,
          })
    this.postPersistentErrorNotice(
      t('cheapLfs.cloud.autoInstall.failedTitle'),
      t('cheapLfs.cloud.autoInstall.failedBody', {
        path: CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
        reason,
      }),
      cheapLfsWorkflowNoticeDedupeKey(repository.id, 'install'),
      repository.id
    )
  }

  /**
   * Offer — never perform — a replacement of a workflow that differs from the
   * canonical one. The notice confirms before it dispatches, because the
   * replacement discards whatever the user changed.
   */
  private postCheapLfsWorkflowUpdateNotice(repository: Repository): void {
    this.errorNotices = enqueueErrorNotice(this.errorNotices, {
      title: t('cheapLfs.cloud.autoInstall.updateTitle'),
      message: t('cheapLfs.cloud.autoInstall.updateBody', {
        path: CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
      }),
      dedupeKey: cheapLfsWorkflowNoticeDedupeKey(repository.id, 'update'),
      action: {
        kind: 'update-cheap-lfs-workflow',
        repositoryId: repository.id,
        label: t('cheapLfs.cloud.autoInstall.updateAction'),
      },
    }).notices
    this.postNotification({
      kind: 'cheap-lfs',
      title: t('cheapLfs.cloud.autoInstall.updateTitle'),
      body: t('cheapLfs.cloud.autoInstall.updateBody', {
        path: CHEAP_LFS_CLOUD_COMPRESSION_WORKFLOW_PATH,
      }),
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
    this.emitUpdate()
  }

  /**
   * Detect and download committed cheap-LFS pointers back into their real bytes
   * after a clone, pull, fetch, or repository open. Runs when the per-repo
   * preference is enabled (default on). Release pointers still require the
   * selected GitHub account; public OCI pointers may restore anonymously while
   * the runtime requires credentials for private images. The batch is cancelable, reports
   * cumulative progress that survives navigation (the run is keyed by canonical
   * checkout path), and posts a summary notification. Fire-and-forget: this never
   * throws.
   *
   * @param options.requireSelected  Re-check `selectedRepository` before running
   *   (the repository-open detect point is re-entrant and may fire after the
   *   selection has already moved on).
   */
  public async maybeAutoMaterializeCheapLfs(
    repository: Repository,
    options: ICheapLfsAutoMaterializeOptions = {}
  ): Promise<void> {
    try {
      if (isSubmoduleRepository(repository)) {
        return
      }
      // Open, add, clone, and post-pull all reach here. Refresh the private
      // scratch exclusions and clear anything a crashed run left in the
      // app-owned scratch directory before any scan runs (issue #65).
      await ensureCheapLfsScratchHygiene(repository.path)
      const prefs = repository.buildRunPreferences ?? defaultBuildRunPreferences
      const releaseReadAccount = getGitHubReleasesReadAccount(
        repository,
        this.accounts
      )
      if (prefs.autoMaterializeCheapLfs === false) {
        return
      }
      const discoveredEntries = await listAllCheapLfsPointers(repository)
      // Public GitHub.com Release pointers and public OCI pointers may restore
      // anonymously. Private or unknown Release visibility remains excluded;
      // private OCI restores fail closed inside the provider runtime.
      const pointerEntries = discoveredEntries.filter(
        entry => entry.workingTreeState === 'pointer'
      )
      let requestedPaths = new Set(
        pointerEntries.map(entry => entry.relativePath)
      )
      if (options.cheapLfsSelection !== undefined) {
        const manifest = await readCheapLfsCloneManifestEvidence(repository)
        const validation = validateCheapLfsCloneSelection(
          options.cheapLfsSelection,
          {
            accountKey: repository.accountKey,
            repositoryCloneUrl: options.expectedCloneUrl ?? '',
            defaultBranch:
              options.expectedDefaultBranch ?? repository.defaultBranch,
          },
          manifest,
          pointerEntries
        )
        if (validation.kind === 'invalid') {
          log.warn(
            `Cheap LFS clone selection was rejected: ${validation.reason}`
          )
          this.postPersistentErrorNotice(
            t('cheapLfs.cloneSelection.rejectedTitle'),
            t('cheapLfs.cloneSelection.rejectedBody', {
              reason: validation.reason,
            }),
            `cheap-lfs-clone-selection:${repository.id}:${validation.reason}`,
            repository.id
          )
          return
        }
        requestedPaths = new Set(validation.selectedPaths)
      }
      const entries =
        releaseReadAccount === null
          ? pointerEntries.filter(
              entry =>
                entry.kind === 'oci' && requestedPaths.has(entry.relativePath)
            )
          : pointerEntries.filter(entry =>
              requestedPaths.has(entry.relativePath)
            )
      if (entries.length === 0) {
        return
      }
      const restoredReleasePointer = entries.some(
        entry => entry.kind === 'release'
      )
      if (options.requireSelected && this.selectedRepository !== repository) {
        return
      }
      await this.runCheapLfsMaterialize(repository, {
        requestedPaths,
        includeReleasePointers: releaseReadAccount !== null,
        shouldRun: options.requireSelected
          ? () => this.selectedRepository === repository
          : undefined,
      })
      if (restoredReleasePointer) {
        // Repair older clones only after their restore owner has released the
        // checkout. Re-read the persisted model now: a settings change made
        // during a long restore must win over the preferences captured before
        // that restore began.
        const latestRepository = (await this.repositoriesStore.getAll()).find(
          candidate => candidate.id === repository.id
        )
        if (latestRepository === undefined) {
          return
        }
        const latestPreferences =
          latestRepository.buildRunPreferences ?? defaultBuildRunPreferences
        if (
          getGitHubReleasesAccount(latestRepository, this.accounts) !== null &&
          getCheapLfsStorageProvider(latestPreferences) === 'release'
        ) {
          // The latest-wins scheduler repeats every inspection and performs
          // every write/commit/push under the shared mutation gate.
          this.maybeAutoInstallCheapLfsCloudCompressionWorkflow(
            latestRepository,
            latestPreferences
          )
        }
      }
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') {
        log.error('Automatic cheap LFS materialize failed', error)
      }
    }
  }

  /**
   * Materialize a freshly re-listed pointer set while owning the checkout queue.
   * The public auto/manual entry points never call one another from this body,
   * which keeps the queue non-reentrant and avoids a nested-lock deadlock.
   * Per-pointer failures never reject; the caller reads the returned summary.
   */
  private async runCheapLfsMaterialize(
    repository: Repository,
    options: ICheapLfsMaterializeBatchOptions = {}
  ): Promise<ICheapLfsBatchMaterializeResult> {
    return await this.withCheapLfsMaterializeLock(
      repository,
      options.requestSignal,
      async materializeSignal => {
        const emptySummary: ICheapLfsBatchMaterializeResult = {
          materialized: [],
          failures: [],
          totalBytes: 0,
          canceled: false,
        }
        if (
          !this.isTemporaryRepositoryActive(repository) ||
          options.shouldRun?.() === false
        ) {
          return emptySummary
        }
        const entries = await listAllCheapLfsPointers(repository)
        const pendingEntries = entries.filter(
          entry =>
            entry.workingTreeState === 'pointer' &&
            (options.requestedPaths === undefined ||
              options.requestedPaths.has(entry.relativePath)) &&
            (entry.kind !== 'release' ||
              options.includeReleasePointers !== false)
        )
        if (pendingEntries.length === 0) {
          return emptySummary
        }
        const releaseCache = createCheapLfsMaterializeCache()
        const entryByPath = new Map(
          pendingEntries.map(entry => [entry.relativePath, entry] as const)
        )
        const batchProvider = cheapLfsBatchRestoreProvider(pendingEntries)
        const startedAt = Date.now()
        const actualByPath = new Map<
          string,
          { downloadedBytes: number; totalBytes: number | null }
        >()

        // Release pointers carry enough metadata to show their physical
        // download total before the first request begins. OCI layer sizes are
        // learned from provider progress instead of guessed from logical bytes.
        for (const entry of pendingEntries) {
          if (entry.kind !== 'release') {
            continue
          }
          const actualTotal =
            entry.pointer.parts?.reduce(
              (sum, part) =>
                sum +
                (part.storedSizeInBytes ??
                  part.deflatedSizeInBytes ??
                  part.sizeInBytes),
              0
            ) ?? entry.pointer.sizeInBytes
          actualByPath.set(entry.relativePath, {
            downloadedBytes: 0,
            totalBytes: actualTotal,
          })
        }

        const recordActualProgress = (
          relativePath: string,
          progress: ICheapLfsMaterializeTransferProgress
        ) => {
          const previous = actualByPath.get(relativePath)
          const downloadedBytes = Math.max(
            previous?.downloadedBytes ?? 0,
            progress.actualTransferredBytes ?? progress.transferredBytes
          )
          const reportedTotal = progress.actualTotalBytes ?? progress.totalBytes
          actualByPath.set(relativePath, {
            downloadedBytes,
            totalBytes:
              reportedTotal > 0
                ? Math.max(previous?.totalBytes ?? 0, reportedTotal)
                : previous?.totalBytes ?? null,
          })
        }

        const restoreRunId = this.beginCheapLfsRestoreRun()
        const publishRestore = (batch: ICheapLfsBatchProgress) => {
          const elapsedSeconds = Math.max(
            0,
            Math.floor((Date.now() - startedAt) / 1_000)
          )
          const actualDownloadedBytes =
            actualByPath.size === 0
              ? null
              : [...actualByPath.values()].reduce(
                  (sum, value) => sum + value.downloadedBytes,
                  0
                )
          const hasCompleteActualTotal = pendingEntries.every(entry => {
            const total = actualByPath.get(entry.relativePath)?.totalBytes
            return total !== null && total !== undefined
          })
          const actualDownloadTotalBytes = hasCompleteActualTotal
            ? pendingEntries.reduce(
                (sum, entry) =>
                  sum + (actualByPath.get(entry.relativePath)?.totalBytes ?? 0),
                0
              )
            : null
          const elapsedForRate = Math.max(
            0.001,
            (Date.now() - startedAt) / 1_000
          )
          const downloadRateBytesPerSecond =
            actualDownloadedBytes !== null && actualDownloadedBytes > 0
              ? Math.floor(actualDownloadedBytes / elapsedForRate)
              : null
          const logicalRateBytesPerSecond =
            batch.transferredBytes > 0
              ? batch.transferredBytes / elapsedForRate
              : 0
          const etaSeconds =
            actualDownloadTotalBytes !== null &&
            actualDownloadedBytes !== null &&
            downloadRateBytesPerSecond !== null &&
            downloadRateBytesPerSecond > 0
              ? Math.ceil(
                  Math.max(
                    0,
                    actualDownloadTotalBytes - actualDownloadedBytes
                  ) / downloadRateBytesPerSecond
                )
              : logicalRateBytesPerSecond > 0
              ? Math.ceil(
                  Math.max(0, batch.totalBytes - batch.transferredBytes) /
                    logicalRateBytesPerSecond
                )
              : null
          const active = batch.activeMaterializations ?? []
          const current = active.find(value => value.lane === 'current')
          const prefetch = active.find(value => value.lane === 'prefetch')
          const currentLane =
            current === undefined
              ? null
              : cheapLfsRestoreLane(current, batch.totalFiles)
          const prefetchLane =
            prefetch === undefined
              ? null
              : cheapLfsRestoreLane(prefetch, batch.totalFiles)
          const succeeded = batch.succeededFiles ?? 0
          const failed = batch.failedFiles ?? 0
          const progress: ICheapLfsRestoreProgress = {
            repositoryId: repository.id,
            repositoryName: repository.name,
            provider: batchProvider,
            phase: materializeSignal.aborted
              ? 'canceling'
              : currentLane?.phase ?? 'preparing',
            filesSucceeded: succeeded,
            filesFailed: failed,
            filesRemaining: Math.max(0, batch.totalFiles - succeeded - failed),
            filesTotal: batch.totalFiles,
            logicalProcessedBytes: batch.transferredBytes,
            logicalTotalBytes: batch.totalBytes,
            actualDownloadedBytes,
            actualDownloadTotalBytes,
            downloadRateBytesPerSecond,
            etaSeconds,
            elapsedSeconds,
            queuedFiles:
              batch.queuedFiles ??
              Math.max(
                0,
                batch.totalFiles - batch.completedFiles - active.length
              ),
            queuedParts:
              batch.queuedParts ??
              active.reduce(
                (sum, lane) =>
                  sum +
                  Math.max(0, (lane.partsTotal ?? 0) - (lane.partOrdinal ?? 0)),
                0
              ),
            currentLane,
            prefetchLane,
            lookAheadThresholdPercent: CheapLfsRestoreLookAheadThresholdPercent,
            failures: (batch.failures ?? []).map(failure => ({
              relativePath: failure.relativePath,
              reason: failure.message,
            })),
            cancelRequested: materializeSignal.aborted,
          }
          this.publishCheapLfsRestoreRun(restoreRunId, progress)
        }

        let summary = emptySummary
        try {
          summary = await materializeCheapLfsPointers(
            pendingEntries,
            async (relativePath, signal, onProgress) => {
              const entry = entryByPath.get(relativePath)
              if (entry === undefined) {
                throw new Error(
                  `Cheap LFS restore lost its queued pointer: ${relativePath}`
                )
              }
              return await this.withTemporaryRepositoryMutationGuard(
                repository,
                () =>
                  this.materializeCheapLfsEntry(
                    repository,
                    entry,
                    signal,
                    progress => {
                      recordActualProgress(relativePath, progress)
                      options.onProgress?.(progress)
                      onProgress(progress)
                    },
                    releaseCache
                  )
              )
            },
            materializeSignal,
            publishRestore
          )
        } finally {
          this.finishCheapLfsRestoreRun(restoreRunId)
        }
        this.cheapLfsInventoryCache?.invalidate(repository.path)
        await this._refreshRepository(repository)
        if (this.isTemporaryRepositoryActive(repository)) {
          this.postCheapLfsMaterializeNotification(repository, summary)
        }
        return summary
      }
    )
  }

  /** Post a notification summarising a batch materialize's count and bytes. */
  private postCheapLfsMaterializeNotification(
    repository: Repository,
    summary: ICheapLfsBatchMaterializeResult
  ): void {
    if (summary.materialized.length === 0 && summary.failures.length === 0) {
      return
    }
    const bytes = summary.materialized.reduce((sum, r) => sum + r.bytes, 0)
    const files = summary.materialized.length
    const failed = summary.failures.length
    const megabytes = (bytes / (1024 * 1024)).toFixed(1)
    const canceledSuffix = summary.canceled ? ' (canceled)' : ''
    const failedSuffix =
      failed > 0
        ? ` ${failed} ${
            failed === 1 ? 'file' : 'files'
          } failed and were left as pointers.`
        : ''
    this.postNotification({
      kind: 'cheap-lfs',
      title: __DARWIN__ ? 'Large Files Downloaded' : 'Large files downloaded',
      body: `Materialized ${files} ${
        files === 1 ? 'file' : 'files'
      } (${megabytes} MiB)${canceledSuffix} in ${
        repository.name
      }.${failedSuffix}`,
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
  }

  /**
   * This shouldn't be called directly. See `Dispatcher`.
   *
   * Materialize every committed pointer in the working tree as one cancelable
   * batch — the manual "Materialize all" control. Resolves with the batch
   * summary so the caller can surface partial failures instead of assuming
   * unconditional success.
   */
  public async _materializeAllCheapLfsPointers(
    repository: Repository,
    signal?: AbortSignal,
    onProgress?: (progress: IGitHubReleaseTransferProgressEvent) => void
  ): Promise<ICheapLfsBatchMaterializeResult> {
    return await this.runCheapLfsMaterialize(repository, {
      requestSignal: signal,
      onProgress,
    })
  }

  /**
   * This shouldn't be called directly. See `Dispatcher`.
   *
   * Cancel pending cheap-LFS materialize batches for a repository — queued
   * batches included, so a canceled download cannot restart when a waiting
   * automatic restore takes over the queue slot. With a `requestSignal` only
   * that request's batches are canceled; without one every pending batch is.
   * A no-op when nothing is pending.
   */
  public _cancelAutoMaterializeCheapLfs(
    repository: Repository,
    requestSignal?: AbortSignal
  ): void {
    const owners = this.cheapLfsMaterializeOwners.get(
      cheapLfsMaterializeRepositoryKey(repository)
    )
    if (owners === undefined) {
      return
    }
    let canceled = false
    for (const owner of [...owners]) {
      if (
        requestSignal === undefined ||
        owner.requestSignal === requestSignal
      ) {
        canceled = true
        owner.controller.abort()
      }
    }
    const restore = this.cheapLfsRestore
    if (
      canceled &&
      restore != null &&
      restore.repositoryId === repository.id &&
      'logicalProcessedBytes' in restore
    ) {
      this.replaceCheapLfsRestoreRunProgress(restore, {
        ...restore,
        phase: 'canceling',
        cancelRequested: true,
      })
    }
  }

  /** Switch the current automatic commit pin to the manual browser rendezvous. */
  public _requestManualCheapLfsUpload(repository: Repository): void {
    // A repeated request is a no-op, not a second handoff. Without this, a
    // double-click aborts again after the flow already swapped in a fresh
    // controller for the manual rendezvous, killing the upload it just started.
    if (this.cheapLfsManualUploadRequests.has(repository.id)) {
      return
    }
    const controller = this.cheapLfsCommitControllers.get(repository.id)
    if (
      controller === undefined ||
      !this.isTemporaryRepositoryActive(repository)
    ) {
      return
    }
    const state = this.repositoryStateCache.get(repository)
    const phase = state.commitOperationPhase
    const storageProvider =
      phase?.kind === 'cheap-lfs'
        ? phase.progress.selectedStorageProvider
        : undefined
    if (storageProvider !== undefined && storageProvider !== 'release') {
      return
    }
    const canSwitchToManual =
      phase?.kind === 'cheap-lfs' &&
      (phase.progress.phase === 'uploading' ||
        phase.progress.activeFiles?.some(file => file.phase === 'uploading') ===
          true)
    if (
      !state.isCommitting ||
      phase?.kind !== 'cheap-lfs' ||
      !canSwitchToManual
    ) {
      return
    }
    this.cheapLfsManualUploadRequests.add(repository.id)
    controller.abort()
  }

  /** Cancel either automatic transfer or manual handoff/polling for a commit. */
  public _cancelCheapLfsCommit(repository: Repository): void {
    this.cheapLfsManualUploadRequests.delete(repository.id)
    const controller = this.cheapLfsCommitControllers.get(repository.id)
    if (controller !== undefined) {
      this.cheapLfsCommitCancelRequests.add(repository.id)
      controller.abort()
    }
  }

  /**
   * Pin every selected file over the push-size threshold to the configured
   * Cheap LFS backend before a commit, replacing it with a small pointer.
   * Runs when the per-repo preference is enabled (default on) — or when
   * `forceAutoPin` overrides a disabled preference (the oversized-files
   * warning's pin action) — and a source-repository account is selected.
   * Ordinary failures are returned with successful pointers so
   * `_commitIncludedChanges` can exclude unsafe raw files and commit the safe
   * subset. Cancellation remains exceptional and aborts the commit flow.
   *
   * `isBackgroundTask` marks a scheduled/automated commit, which has nobody in
   * front of it and therefore must never summon credential UI. It is the only
   * thing that distinguishes an encrypted repository the user can be asked
   * about from one that can only be skipped.
   */
  private async autoPinLargeFilesBeforeCommit(
    repository: Repository,
    selectedFiles: ReadonlyArray<WorkingDirectoryFileChange>,
    forceAutoPin: boolean = false,
    isBackgroundTask: boolean = false
  ): Promise<ICheapLfsCommitPinOutcome> {
    if (isSubmoduleRepository(repository)) {
      return {
        pinned: [],
        failures: [],
        commitPaths: [],
        alreadyStoredPaths: [],
      }
    }
    // Pinning rewrites working-tree files; drop the status memo so the refresh
    // after this commit re-scans. The safety gate below deliberately reads a
    // fresh inventory (never the memo) so its fail-closed re-pin protection can
    // never act on a stale scan.
    this.cheapLfsInventoryCache?.invalidate(repository.path)
    const prefs = repository.buildRunPreferences ?? defaultBuildRunPreferences
    const selectedPaths = selectedFiles.map(file => file.path)
    const pointerScanPaths = cheapLfsTrackedPathsForCommit(selectedPaths)
    const selectedPathSet = new Set(selectedPaths)
    // This inventory is also the staging safety gate. A raw file backed by a
    // committed pointer must be explicitly re-pinned before Desktop can stage
    // it, even if its edited size is now below the ordinary large-file limit.
    // Only the selected paths can be staged, so the scan is bounded to exactly
    // those (a ~49s whole-tree grep becomes ~130ms) and the result is still
    // narrowed by `selectedPathSet` so the gate's coverage is unchanged.
    const managedEntries = (
      await listAllCheapLfsPointers(
        repository,
        defaultCheapLfsFileSystem,
        pointerScanPaths
      )
    ).filter(
      entry =>
        entry.workingTreeState !== 'pointer' &&
        selectedPathSet.has(entry.relativePath)
    )
    // A payload whose bytes are *proven* identical to the pointer HEAD already
    // holds has nothing to upload and nothing to record: re-pinning it burns
    // the user's bandwidth for an identical asset, and committing it would put
    // raw bytes where the same commit already has that exact pointer. Anything
    // the scan could not prove by hash stays in `managedRawEntries` and is
    // re-pinned exactly as before, so an edited large file is never dropped.
    const alreadyStoredPaths = new Set(
      managedEntries
        .filter(isCheapLfsPayloadProvenStored)
        .map(entry => entry.relativePath)
    )
    const managedRawEntries = managedEntries.filter(
      entry => !alreadyStoredPaths.has(entry.relativePath)
    )
    const alreadyStored = [...alreadyStoredPaths]
    const pinSelectedPaths = selectedPaths.filter(
      path => !alreadyStoredPaths.has(path)
    )
    const availability = getGitHubReleasesAvailability(
      repository,
      this.accounts
    )
    if (
      !shouldAutoPinLargeFilesOnCommit(
        forceAutoPin || prefs.autoPinLargeFilesOnCommit !== false,
        availability
      )
    ) {
      return managedRawEntries.length === 0
        ? {
            pinned: [],
            failures: [],
            commitPaths: [],
            alreadyStoredPaths: alreadyStored,
          }
        : {
            pinned: [],
            failures: managedRawEntries.map(entry => ({
              relativePath: entry.relativePath,
              sizeInBytes:
                entry.workingTreeSizeInBytes ?? entry.pointer.sizeInBytes,
              message:
                'This file has committed Cheap LFS pointer metadata. Enable automatic pinning or pin it from Large files & storage before committing its raw bytes.',
            })),
            commitPaths: [],
            alreadyStoredPaths: alreadyStored,
          }
    }
    const selectedPathOrder = new Map(
      selectedPaths.map((path, index) => [path, index] as const)
    )
    const partialPaths = new Set(
      selectedFiles
        .filter(
          file =>
            file.selection.getSelectionType() === DiffSelectionType.Partial
        )
        .map(file => file.path)
    )
    const selectedStorageProvider = getCheapLfsStorageProvider(prefs)
    let encryptionPassword: Buffer | undefined
    let storageRecommendation: ICheapLfsStorageRecommendation | null = null
    // Set only after a first-publish anchor actually ran; see the re-review
    // below for why an inventory read before that point cannot be trusted.
    let releaseReview: ICheapLfsReleaseReview | null = null
    const reportProgress = (progress: ICheapLfsAutoPinProgress) => {
      if (!this.isTemporaryRepositoryActive(repository)) {
        return
      }
      const state = this.repositoryStateCache.get(repository)
      if (!state.isCommitting) {
        return
      }
      this.repositoryStateCache.update(repository, () => ({
        commitOperationPhase: {
          kind: 'cheap-lfs',
          progress: {
            ...progress,
            selectedStorageProvider,
            recommendedStorageProvider: storageRecommendation?.provider,
            storageRecommendationReason: storageRecommendation?.reason,
            estimatedRegistryLayers:
              storageRecommendation?.estimatedRegistryLayers,
          },
        },
      }))
      this.emitUpdate()
    }
    // Every verified upload copy this run kept alive, and the subset actually
    // handed to the caller. The `finally` below discards the difference, so an
    // abort, a failure, or the manual handoff can never leak a temp payload.
    const retainedUploadCopies = new Array<ICheapLfsRetainedPin>()
    let handedOffUploadCopies: ReadonlyArray<ICheapLfsRetainedPin> = []
    const handOffRetainedPins = (
      files: ReadonlyArray<ICheapLfsAutoPinnedFile>
    ): ReadonlyArray<ICheapLfsRetainedPin> => {
      handedOffUploadCopies = cheapLfsRetainedPins(files)
      return handedOffUploadCopies
    }
    const dependencies = {
      statSize: defaultCheapLfsFileSystem.statSize,
      readPointerText: defaultCheapLfsFileSystem.readPointerText,
      pin: async (
        target: {
          readonly absolutePath: string
          readonly relativePath: string
          readonly sizeInBytes: number
        },
        signal: AbortSignal | undefined,
        onProgress: (progress: IGitHubReleaseTransferProgressEvent) => void,
        onStage?: (stage: ICheapLfsAutoPinProgress['phase']) => void,
        onHashProgress?: (processedBytes: number) => void,
        laneIndex: number = 0
      ) => {
        const result = await pinFileToRelease(
          this.githubReleasesStore,
          repository,
          this.requireCheapLfsAccount(repository),
          {
            absoluteFilePath: target.absolutePath,
            trackedRelativePath: target.relativePath,
            releaseTag: getCheapLfsReleaseLaneTag(laneIndex),
            ...(releaseReview === null ? {} : { releaseReview }),
            retainSourceForRestore: true,
            ...(encryptionPassword === undefined
              ? {}
              : {
                  encryptionPassword,
                  ...(prefs.cheapLfsCloudCompression === true
                    ? { compressBeforeEncryption: true }
                    : {}),
                }),
          },
          signal,
          onProgress,
          defaultCheapLfsFileSystem,
          stage => onStage?.(stage),
          onHashProgress
        )
        retainedUploadCopies.push(
          ...cheapLfsRetainedPins([
            {
              relativePath: target.relativePath,
              sizeInBytes: target.sizeInBytes,
              result,
            },
          ])
        )
        return result
      },
    }
    let controller = new AbortController()
    const automaticallyPinned = new Array<ICheapLfsAutoPinnedFile>()
    this.cheapLfsCommitCancelRequests.delete(repository.id)
    this.cheapLfsManualUploadRequests.delete(repository.id)
    this.cheapLfsCommitControllers.set(repository.id, controller)
    try {
      // Replacing an oversized file with a pointer necessarily replaces the
      // whole working-tree file. A partial hunk selection must therefore fail
      // closed before any pin worker can touch that path.
      const thresholdTargets = await selectCheapLfsAutoPinTargets(
        repository,
        pinSelectedPaths,
        CheapLfsPinThresholdBytes,
        dependencies,
        controller.signal
      )
      const preflightByPath = new Map(
        thresholdTargets.map(target => [target.relativePath, target] as const)
      )
      for (const entry of managedRawEntries) {
        if (!preflightByPath.has(entry.relativePath)) {
          const sizeInBytes = await defaultCheapLfsFileSystem.statSize(
            Path.join(repository.path, entry.relativePath)
          )
          preflightByPath.set(entry.relativePath, {
            absolutePath: Path.join(repository.path, entry.relativePath),
            relativePath: entry.relativePath,
            sizeInBytes,
          })
        }
      }
      const preflightTargets = [...preflightByPath.values()].sort(
        (a, b) =>
          (selectedPathOrder.get(a.relativePath) ?? Number.MAX_SAFE_INTEGER) -
          (selectedPathOrder.get(b.relativePath) ?? Number.MAX_SAFE_INTEGER)
      )
      const protectedFailures = preflightTargets
        .filter(
          target => validateCheapLfsTrackedPath(target.relativePath) === null
        )
        .map(
          (target): ICheapLfsAutoPinFailure => ({
            relativePath: target.relativePath,
            sizeInBytes: target.sizeInBytes,
            message:
              'Cheap LFS cannot replace this protected Git metadata path with a pointer.',
          })
        )
      const protectedFailurePaths = new Set(
        protectedFailures.map(failure => failure.relativePath)
      )
      const pinnablePreflightTargets = preflightTargets.filter(
        target => !protectedFailurePaths.has(target.relativePath)
      )
      if (pinnablePreflightTargets.length === 0) {
        return {
          pinned: [],
          failures: protectedFailures,
          commitPaths: [],
          alreadyStoredPaths: alreadyStored,
        }
      }
      const releasesAccount = getGitHubReleasesAccount(
        repository,
        this.accounts
      )
      const dockerHubAvailable =
        selectedStorageProvider === 'docker-hub' ||
        (await this.cheapLfsDockerHubCapabilityProbe())
      storageRecommendation = recommendCheapLfsStorage({
        fileSizesInBytes: pinnablePreflightTargets.map(
          target => target.sizeInBytes
        ),
        isGitHubRepository: repository.gitHubRepository !== null,
        ghcrAvailable:
          repository.gitHubRepository?.isPrivate === true &&
          releasesAccount !== null &&
          isDotComAccount(releasesAccount),
        dockerHubAvailable,
      })
      const partialFailures = pinnablePreflightTargets
        .filter(target => partialPaths.has(target.relativePath))
        .map(
          (target): ICheapLfsAutoPinFailure => ({
            relativePath: target.relativePath,
            sizeInBytes: target.sizeInBytes,
            message:
              'Partially selected large files cannot be replaced with a whole-file Cheap LFS pointer.',
          })
        )
      const partialFailurePaths = new Set(
        partialFailures.map(failure => failure.relativePath)
      )
      const pinEligiblePaths = pinSelectedPaths.filter(
        path =>
          !partialFailurePaths.has(path) && !protectedFailurePaths.has(path)
      )
      const mergeFailures = (
        failures: ReadonlyArray<ICheapLfsAutoPinFailure>
      ) =>
        [...protectedFailures, ...partialFailures, ...failures].sort(
          (a, b) =>
            (selectedPathOrder.get(a.relativePath) ?? Number.MAX_SAFE_INTEGER) -
            (selectedPathOrder.get(b.relativePath) ?? Number.MAX_SAFE_INTEGER)
        )

      if (selectedStorageProvider !== 'release') {
        const targets = pinnablePreflightTargets.filter(
          target => !partialFailurePaths.has(target.relativePath)
        )
        if (targets.length === 0) {
          return {
            pinned: [],
            failures: [...protectedFailures, ...partialFailures],
            commitPaths: [],
            alreadyStoredPaths: alreadyStored,
          }
        }
        const sizeByPath = new Map(
          targets.map(
            target => [target.relativePath, target.sizeInBytes] as const
          )
        )
        const ociTargets: ReadonlyArray<ICheapLfsOciPinTarget> = targets.map(
          target => ({
            relativePath: target.relativePath,
            expectedSizeInBytes: target.sizeInBytes,
          })
        )
        let result: ICheapLfsOciMutationResult
        try {
          result = await this.cheapLfsOciSessionRunner(
            {
              repository,
              account: this.requireCheapLfsAccount(repository),
              provider: selectedStorageProvider,
              parallelBlobTransfers: true,
              blobUploadConcurrency: getCheapLfsUploadConcurrency(prefs),
            },
            session =>
              pinCheapLfsFilesToOci(
                session.context,
                ociTargets,
                { runtime: session.runtime },
                controller.signal,
                progress =>
                  reportProgress(
                    cheapLfsOciCommitProgress(progress, sizeByPath)
                  )
              )
          )
        } catch (error) {
          if ((error as Error)?.name === 'AbortError') {
            throw error
          }
          const message =
            error instanceof Error
              ? error.message
              : 'The registry operation failed before the source could be replaced.'
          return {
            pinned: [],
            failures: mergeFailures(
              targets.map(target => ({
                relativePath: target.relativePath,
                sizeInBytes: target.sizeInBytes,
                message,
              }))
            ),
            commitPaths: [],
            alreadyStoredPaths: alreadyStored,
          }
        }
        if (controller.signal.aborted) {
          const canceled = new Error(
            'The cheap LFS commit upload was canceled.'
          )
          canceled.name = 'AbortError'
          throw canceled
        }

        const pinned = result.files
          .filter(
            file =>
              file.operation === 'pinned' && sizeByPath.has(file.relativePath)
          )
          .map(file => ({
            relativePath: file.relativePath,
            sizeInBytes: file.sizeInBytes,
          }))
        const failedPaths = new Set(
          result.failures.map(failure => failure.relativePath)
        )
        const pinnedPaths = new Set(pinned.map(file => file.relativePath))
        const failures = result.failures
          .filter(failure => sizeByPath.has(failure.relativePath))
          .map(
            (failure): ICheapLfsAutoPinFailure => ({
              relativePath: failure.relativePath,
              sizeInBytes: sizeByPath.get(failure.relativePath) ?? 0,
              message: failure.message,
            })
          )
        // A provider result must account for every raw target. Anything omitted
        // is unsafe to commit and therefore becomes an explicit failure.
        for (const target of targets) {
          if (
            !pinnedPaths.has(target.relativePath) &&
            !failedPaths.has(target.relativePath)
          ) {
            failures.push({
              relativePath: target.relativePath,
              sizeInBytes: target.sizeInBytes,
              message:
                'The registry operation did not confirm that this source was replaced by a pointer.',
            })
          }
        }
        this.cheapLfsCommitCancelRequests.delete(repository.id)
        return {
          pinned,
          failures: mergeFailures(failures),
          commitPaths: result.commitPaths,
          alreadyStoredPaths: alreadyStored,
        }
      }

      // The release route needs a commit GitHub already has before it may
      // create the bucket release. Settle that once, up front, instead of
      // letting every file repeat the same unrecoverable 422. An ordinary
      // commit with nothing to pin never pays for the remote read.
      const releaseEligibleTargets = pinnablePreflightTargets.filter(
        target => !partialFailurePaths.has(target.relativePath)
      )
      if (releaseEligibleTargets.length > 0) {
        // An unattended commit cannot be asked for a password, and an encrypted
        // repository has no other way to produce one. Decide that before the
        // anchor runs, so a skip publishes nothing and uploads nothing.
        const unattendedResolution =
          await this.resolveUnattendedCheapLfsEncryptedPin(
            repository,
            releaseEligibleTargets,
            isBackgroundTask
          )
        if (unattendedResolution?.kind === 'skip') {
          const { outcome } = unattendedResolution
          reportProgress(outcome.progress)
          this.postPersistentErrorNotice(
            outcome.notice.title,
            outcome.notice.body,
            outcome.notice.dedupeKey,
            repository.id
          )
          return {
            pinned: [],
            failures: mergeFailures(outcome.failures),
            commitPaths: [],
            alreadyStoredPaths: alreadyStored,
          }
        }
        encryptionPassword =
          unattendedResolution?.kind === 'credential'
            ? unattendedResolution.password
            : (await this.acquireCheapLfsCommitEncryptionPassword(repository))
                ?.password
      }
      const anchor: ICheapLfsReleaseAnchorOutcome =
        releaseEligibleTargets.length === 0
          ? { failure: null, anchored: false }
          : await this.ensureCheapLfsReleaseAnchor(repository)
      if (anchor.failure !== null) {
        // The commit is about to abort without touching a single file. Leave
        // the reason on every terminal row, in the summary counts, and on a
        // persistent notice so the button never just springs back in silence.
        const abort = buildCheapLfsFirstPublishAbort(
          anchor.failure,
          releaseEligibleTargets,
          repository.id
        )
        reportProgress(abort.progress)
        this.postPersistentErrorNotice(
          abort.notice.title,
          abort.notice.message,
          abort.notice.dedupeKey,
          repository.id
        )
        return {
          pinned: [],
          failures: mergeFailures(abort.failures),
          commitPaths: [],
          alreadyStoredPaths: alreadyStored,
        }
      }
      // GitHub answers the releases API with `[]` for a repository that has no
      // commits, so any inventory read before the anchor is not stale but
      // wrong: the anchor push un-hides every pre-existing bucket mid-flight
      // and the per-mutation review guard then aborts uploads that were
      // reviewed against the empty view. Once — and only once — an anchor has
      // actually run, re-fetch the inventory and take the batch review from
      // that post-anchor snapshot. An already-published repository reviews
      // nothing extra and keeps its existing behavior.
      releaseReview = anchor.anchored
        ? await this.reviewCheapLfsReleaseInventory(repository)
        : null

      try {
        const result = await autoPinLargeFilesForCommit(
          repository,
          pinEligiblePaths,
          CheapLfsPinThresholdBytes,
          dependencies,
          controller.signal,
          reportProgress,
          file => automaticallyPinned.push(file),
          getCheapLfsUploadConcurrency(prefs)
        )
        if (controller.signal.aborted || result.canceled) {
          const canceled = new Error(
            'The cheap LFS commit upload was canceled.'
          )
          canceled.name = 'AbortError'
          throw canceled
        }
        this.cheapLfsCommitCancelRequests.delete(repository.id)
        return {
          pinned: result.pinned,
          failures: mergeFailures(result.failures),
          commitPaths: result.pinned.map(file => file.relativePath),
          annotatablePins: cheapLfsAnnotatablePins(result.pinned),
          retainedPins: handOffRetainedPins(result.pinned),
          alreadyStoredPaths: alreadyStored,
        }
      } catch (error) {
        if (
          (error as Error)?.name !== 'AbortError' ||
          !this.cheapLfsManualUploadRequests.delete(repository.id)
        ) {
          throw error
        }
      }

      controller = new AbortController()
      this.cheapLfsCommitControllers.set(repository.id, controller)
      const remaining = await selectCheapLfsAutoPinTargets(
        repository,
        pinEligiblePaths,
        CheapLfsPinThresholdBytes,
        dependencies,
        controller.signal
      )
      if (controller.signal.aborted) {
        const canceled = new Error('The cheap LFS commit upload was canceled.')
        canceled.name = 'AbortError'
        throw canceled
      }
      if (remaining.length === 0) {
        return {
          pinned: automaticallyPinned,
          failures: mergeFailures([]),
          commitPaths: automaticallyPinned.map(file => file.relativePath),
          annotatablePins: cheapLfsAnnotatablePins(automaticallyPinned),
          retainedPins: handOffRetainedPins(automaticallyPinned),
          alreadyStoredPaths: alreadyStored,
        }
      }
      const completedBytes = automaticallyPinned.reduce(
        (sum, file) => sum + file.sizeInBytes,
        0
      )
      const remainingBytes = remaining.reduce(
        (sum, file) => sum + file.sizeInBytes,
        0
      )
      const manuallyPinned = new Array<ICheapLfsAutoPinnedFile>()
      let manual: ReadonlyArray<ICheapLfsAutoPinnedFile>
      try {
        manual = await manualPinFilesToRelease(
          this.githubReleasesStore,
          repository,
          this.requireCheapLfsAccount(repository),
          remaining.map(
            (target): ICheapLfsPinOptions => ({
              absoluteFilePath: target.absolutePath,
              trackedRelativePath: target.relativePath,
              releaseTag: 'assets',
              ...(releaseReview === null ? {} : { releaseReview }),
              ...(encryptionPassword === undefined
                ? {}
                : {
                    encryptionPassword,
                    ...(prefs.cheapLfsCloudCompression === true
                      ? { compressBeforeEncryption: true }
                      : {}),
                  }),
            })
          ),
          controller.signal,
          {
            onPreparationProgress: progress => {
              const preparationFraction =
                progress.totalBytes <= 0
                  ? 0
                  : Math.min(1, progress.processedBytes / progress.totalBytes)
              reportProgress({
                phase: 'manual-preparing',
                completedFiles: automaticallyPinned.length,
                totalFiles: automaticallyPinned.length + remaining.length,
                currentPath: progress.currentPath,
                transferredBytes:
                  completedBytes + remainingBytes * preparationFraction,
                totalBytes: completedBytes + remainingBytes,
              })
            },
            onStage: stage =>
              reportProgress({
                phase: stage,
                completedFiles: automaticallyPinned.length,
                totalFiles: automaticallyPinned.length + remaining.length,
                currentPath: null,
                transferredBytes: completedBytes,
                totalBytes: completedBytes + remainingBytes,
              }),
            onPinned: file => manuallyPinned.push(file),
            onReady: async (handoff, plan) => {
              if (!this.isTemporaryRepositoryActive(repository)) {
                const inactive = new Error(
                  'The repository was closed during manual cheap LFS upload.'
                )
                inactive.name = 'AbortError'
                throw inactive
              }
              const releaseURL = getCheapLfsReleaseUploadURL(
                repository,
                plan.release
              )
              if (
                !(await shell.openExternal(releaseURL, {
                  reportFailure: false,
                }))
              ) {
                throw new Error(
                  'Could not open the GitHub Release upload page for manual cheap LFS upload.'
                )
              }
              // Leave Explorer in front so the prepared files can be dragged
              // onto the already-open release editor immediately.
              shell.showFolderContents(handoff.uploadDirectoryPath)
            },
          }
        )
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') {
          throw error
        }
        this.emitError(
          error instanceof Error ? error : new Error(String(error))
        )
        const pinned = [...automaticallyPinned, ...manuallyPinned]
        const pinnedPaths = new Set(pinned.map(file => file.relativePath))
        return {
          pinned,
          failures: mergeFailures(
            remaining
              .filter(target => !pinnedPaths.has(target.relativePath))
              .map(target => ({
                relativePath: target.relativePath,
                sizeInBytes: target.sizeInBytes,
                message:
                  'The manual Cheap LFS pointer was not written after upload verification.',
              }))
          ),
          commitPaths: pinned.map(file => file.relativePath),
          annotatablePins: cheapLfsAnnotatablePins(pinned),
          retainedPins: handOffRetainedPins(pinned),
          alreadyStoredPaths: alreadyStored,
        }
      }
      // manualPinFilesToRelease fences cancellation before its pointer commit.
      // A late cancel must not turn a successfully committed batch into a
      // misleading canceled result.
      this.cheapLfsCommitCancelRequests.delete(repository.id)
      return {
        pinned: [...automaticallyPinned, ...manual],
        failures: mergeFailures([]),
        commitPaths: [...automaticallyPinned, ...manual].map(
          file => file.relativePath
        ),
        annotatablePins: cheapLfsAnnotatablePins([
          ...automaticallyPinned,
          ...manual,
        ]),
        retainedPins: handOffRetainedPins([...automaticallyPinned, ...manual]),
        alreadyStoredPaths: alreadyStored,
      }
    } finally {
      encryptionPassword?.fill(0)
      this.cheapLfsManualUploadRequests.delete(repository.id)
      if (this.cheapLfsCommitControllers.get(repository.id) === controller) {
        this.cheapLfsCommitControllers.delete(repository.id)
      }
      // Anything retained but never handed to the caller — an aborted lane, a
      // failed batch, a manual handoff that superseded the automatic result —
      // is deleted here so no verified payload copy is left in the temp dir.
      const handedOff = new Set(handedOffUploadCopies.map(pin => pin.owned))
      await this.discardRetainedCheapLfsPins(
        retainedUploadCopies.filter(pin => !handedOff.has(pin.owned))
      )
    }
  }

  /**
   * Delete retained upload copies, reporting rather than throwing. A leaked or
   * tampered-with temp must never fail an otherwise successful commit, and
   * `cleanupOwned`'s identity check means a replaced temp is preserved and
   * logged instead of deleted.
   */
  private async discardRetainedCheapLfsPins(
    pins: ReadonlyArray<ICheapLfsRetainedPin>
  ): Promise<void> {
    if (pins.length === 0) {
      return
    }
    const failures = await discardCheapLfsRetainedPins(pins)
    for (const failure of failures) {
      log.error(
        `Cheap LFS could not discard the retained upload copy for ${failure.relativePath}: ${failure.message}`
      )
    }
  }

  /**
   * Put the payloads this commit's pins uploaded back over the pointers the
   * commit just recorded, so the files stay on disk instead of being
   * downloaded again by the next materialize detect point (#55).
   *
   * Runs only after every commit batch succeeded, and only touches a path
   * whose on-disk bytes are exactly the committed pointer text. The reinstall
   * re-hashes the retained copy and enforces the pointer's size and SHA-256
   * exactly as a download does, so nothing weaker than the download path can
   * land. Any failure leaves the committed pointer untouched and that file
   * simply materializes later, which is today's behavior.
   */
  private async restorePinnedCheapLfsPayloads(
    repository: Repository,
    pins: ReadonlyArray<ICheapLfsRetainedPin>
  ): Promise<void> {
    if (pins.length === 0) {
      return
    }
    const outcome = await restoreCheapLfsPinnedPayloads(repository, pins)
    for (const failure of outcome.failures) {
      log.error(
        `Cheap LFS could not restore the just-pinned payload for ${failure.relativePath}; it will be downloaded when needed: ${failure.message}`
      )
    }
    if (outcome.restored.length > 0) {
      // The inventory memo still describes these paths as bare pointers.
      this.cheapLfsInventoryCache?.invalidate(repository.path)
    }
  }

  /**
   * Read how far this repository has been published, using only authoritative
   * sources: the GitHub association, the configured push remote, the local tip,
   * and an `ls-remote` read of the branch. A remote-tracking ref is never used
   * — it survives deletion of the remote branch and would wrongly report the
   * release route as usable.
   *
   * The `ls-remote` probe is real network I/O, so every caller must pass a
   * repository already resolved through
   * `repositoryWithCanonicalRemoteForNetwork` — otherwise a transferred or
   * renamed repository is probed at its stale URL and the fail-closed
   * `remoteBranchSha: null` answer wrongly reports a published branch as
   * unpublished. Both entry chains (the release anchor and the workflow
   * publish) canonicalize before their first call here.
   */
  private async readCheapLfsPublicationState(
    repository: Repository,
    exactRemoteBranchName: string | null = null
  ): Promise<ICheapLfsPublicationState> {
    const state = this.repositoryStateCache.get(repository)
    const tip = state.branchesState.tip
    const branchName = tip.kind === TipState.Valid ? tip.branch.name : null
    const localTipSha = tip.kind === TipState.Valid ? tip.branch.tip.sha : null
    const remote = state.remote
    const base: ICheapLfsPublicationState = {
      hasGitHubRepository: repository.gitHubRepository !== null,
      remoteName: remote?.name ?? null,
      branchName,
      localTipSha,
      remoteBranchSha: null,
    }
    if (remote === null || branchName === null) {
      return base
    }

    const remoteBranchName =
      exactRemoteBranchName ??
      (tip.kind === TipState.Valid ? tip.branch.upstreamWithoutRemote : null) ??
      branchName
    try {
      const session = createLocalCommitBatchingGitSession(repository, {
        remote,
        remoteBranchRef: `refs/heads/${remoteBranchName}`,
        accountKey: getRepositoryCredentialAccountKey(
          this.accounts,
          repository
        ),
        // This probe supports app-managed release storage and must fail closed
        // without opening credential or SSH UI.
        isBackgroundTask: true,
      })
      return {
        ...base,
        remoteBranchSha: await session.operations.readRemoteTip({
          remoteName: remote.name,
          remoteBranchRef: `refs/heads/${remoteBranchName}`,
        }),
      }
    } catch {
      // An unreadable remote is not proof the branch exists. Fail closed and
      // let the decision report a blocking, actionable reason.
      return base
    }
  }

  /**
   * Make the Cheap LFS release route usable before its first asset upload.
   *
   * A GitHub Release tag has to point at a commit GitHub already has, so on a
   * repository whose branch has never been pushed `POST /releases` answers
   * `422 Validation Failed` for every file — the chicken-and-egg the release
   * route hit during a first publish. Design chosen: publish the branch tip
   * *before* uploading, matching this app's existing "push, then prove"
   * batching contract, and re-read the remote ref to prove it landed. Deferring
   * uploads to the push phase was rejected: it would have to commit pointers
   * whose bytes exist nowhere remote, so any clone between commit and push
   * would resolve to a dangling pointer.
   *
   * `failure` is `null` when the route is usable; otherwise it carries the
   * localized reason key plus the underlying detail that every affected file
   * row, the commit terminal, and the persistent failure notification must
   * show. Returning only a key used to strand the real cause in a `log.warn`
   * nobody sees. `anchored` reports whether this call actually published
   * something, which is what entitles — and obliges — the caller to re-review
   * the release inventory GitHub was hiding until that moment.
   */
  private async ensureCheapLfsReleaseAnchor(
    repository: Repository
  ): Promise<ICheapLfsReleaseAnchorOutcome> {
    // The `ls-remote` reads and the create-only anchor push below must talk to
    // the proven canonical remote: a repository transferred or renamed on
    // GitHub would otherwise be probed — and its branch created — at whatever
    // the stale URL still resolves to. Fail closed: an unproven destination
    // refuses the anchor instead of publishing to it.
    try {
      repository = await this.repositoryWithCanonicalRemoteForNetwork(
        repository,
        true
      )
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error))
      log.warn(
        'Could not resolve the canonical remote before the Cheap LFS release anchor.',
        failure
      )
      return {
        failure: {
          reasonKey: 'cheapLfs.firstPublish.publishFailed',
          detail: failure.message,
        },
        anchored: false,
      }
    }
    let observed = await this.readCheapLfsPublicationState(repository)
    let decision = decideCheapLfsFirstPublish(observed)
    if (decision === 'ready') {
      return { failure: null, anchored: false }
    }
    if (cheapLfsFirstPublishBlocksUpload(decision)) {
      const reasonKey = cheapLfsFirstPublishReasonKey(decision)
      return {
        failure:
          reasonKey === null
            ? { reasonKey: 'cheapLfs.firstPublish.publishFailed' }
            : { reasonKey },
        anchored: false,
      }
    }

    // `bootstrap-commit`: the repository, remote, and branch all exist but the
    // branch is unborn, so there is nothing to publish yet. One empty commit —
    // never invented file content — makes the remote anchorable, which is also
    // the only thing that makes GitHub reveal the repository's releases at all.
    if (cheapLfsFirstPublishNeedsBootstrapCommit(decision)) {
      const bootstrapFailure = await this.createCheapLfsBootstrapCommit(
        repository
      )
      if (bootstrapFailure !== null) {
        return { failure: bootstrapFailure, anchored: false }
      }
      observed = await this.readCheapLfsPublicationState(repository)
      decision = decideCheapLfsFirstPublish(observed)
      if (decision === 'ready') {
        // Nothing local left to publish and the branch is already remote.
        return { failure: null, anchored: false }
      }
      if (decision !== 'publish-branch') {
        return {
          failure: {
            reasonKey: 'cheapLfs.firstPublish.unbornBranch',
            detail:
              'the bootstrap commit did not leave a branch tip that could be published',
          },
          anchored: false,
        }
      }
    }

    // `publish-branch`: everything needed exists locally. Publish the branch
    // tip so the release has a commitish, then prove it from the remote.
    const remoteName = observed.remoteName
    const branchName = observed.branchName
    const localTipSha = observed.localTipSha
    if (remoteName === null || branchName === null || localTipSha === null) {
      return {
        failure: { reasonKey: 'cheapLfs.firstPublish.publishFailed' },
        anchored: false,
      }
    }
    const remote = this.gitStoreCache
      .get(repository)
      .remotes.find(candidate => candidate.name === remoteName)
    if (remote === undefined) {
      return {
        failure: { reasonKey: 'cheapLfs.firstPublish.publishFailed' },
        anchored: false,
      }
    }
    const remoteBranchRef = `refs/heads/${branchName}`
    try {
      const session = createLocalCommitBatchingGitSession(repository, {
        remote,
        remoteBranchRef,
        accountKey: getRepositoryCredentialAccountKey(
          this.accounts,
          repository
        ),
        isBackgroundTask: true,
        // This anchor is an app-generated, create-only ref publication the user
        // never authored, so it does not run their `pre-push` hook. Their own
        // reviewed push still runs every hook. Without this, any repository
        // carrying the stock `git lfs pre-push` hook could never bootstrap.
        skipPushHooks: true,
      })
      const result = await session.operations.push({
        remoteName,
        localBranchRef: `refs/heads/${branchName}`,
        remoteBranchRef,
        // Null asserts the branch does not exist remotely yet, so this can only
        // ever create it and can never overwrite someone else's work.
        expectedRemoteSha: null,
        headSha: localTipSha,
        force: false,
      })
      if (result !== 'pushed') {
        return {
          failure: {
            reasonKey: 'cheapLfs.firstPublish.publishFailed',
            detail: `git push ${result}`,
          },
          anchored: false,
        }
      }
      const proven = await this.readCheapLfsPublicationState(repository)
      if (!isCheapLfsFirstPublishProven(proven, localTipSha)) {
        return {
          failure: {
            reasonKey: 'cheapLfs.firstPublish.publishFailed',
            detail: 'the remote branch tip did not match the published commit',
          },
          anchored: false,
        }
      }
      // The branch now exists remotely, but the create-only push publishes an
      // exact `<sha>:<ref>` refspec and never sets tracking. Without this the
      // toolbar kept offering "Publish branch" for a branch it had just
      // published, with no ahead/behind at all.
      await this.trackAndRefreshAfterCheapLfsAnchor(
        repository,
        remoteName,
        branchName,
        localTipSha
      )
      return { failure: null, anchored: true }
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error))
      log.warn(
        'Could not publish the branch before a Cheap LFS release upload.',
        failure
      )
      return {
        failure: {
          reasonKey: 'cheapLfs.firstPublish.publishFailed',
          detail: failure.message,
        },
        anchored: false,
      }
    }
  }

  /**
   * Create the one empty commit that makes a completely empty repository
   * anchorable.
   *
   * No file content is ever invented: the commit is `--allow-empty` with an
   * empty index, authored with the app's ordinary identity and carrying a
   * bilingual message that says exactly why it exists. It runs through the same
   * `createCommit` machinery every other commit uses, so hooks, cleanup mode,
   * and HEAD-recovery behave identically, and a hook that refuses aborts the
   * bootstrap instead of hanging on a prompt no one is watching.
   */
  private async createCheapLfsBootstrapCommit(
    repository: Repository
  ): Promise<ICheapLfsFirstPublishFailure | null> {
    try {
      let aborted = false
      const created = await this.gitStoreCache
        .get(repository)
        .performFailableOperation(async () => {
          try {
            return await createCommit(
              repository,
              CheapLfsBootstrapCommitMessage,
              [],
              {
                allowEmpty: true,
                noVerify: true,
                isBackgroundTask: true,
                onHookFailure: async () => {
                  aborted = true
                  return 'abort'
                },
              }
            )
          } catch (error) {
            if (aborted) {
              return undefined
            }
            throw error
          }
        })
      if (created === undefined) {
        return {
          reasonKey: 'cheapLfs.firstPublish.unbornBranch',
          detail: 'the bootstrap commit was refused before it could be created',
        }
      }
      // The tip this bootstrap just created has to be visible to the anchor's
      // own publication read, which is served from the repository state cache.
      // Only the branch state is reloaded: a full refresh here would rebuild
      // the working-directory selection this very commit is still using.
      await this.gitStoreCache.get(repository).loadBranches()
      return null
    } catch (error) {
      const failure = error instanceof Error ? error : new Error(String(error))
      log.warn(
        'Could not create the Cheap LFS bootstrap commit for an empty repository.',
        failure
      )
      return {
        reasonKey: 'cheapLfs.firstPublish.unbornBranch',
        detail: failure.message,
      }
    }
  }

  /**
   * Point the just-published branch at its new remote counterpart and refresh
   * the branch, remote, and upstream state the toolbar reads.
   *
   * Both writes are best effort: the anchor itself already succeeded and was
   * proven from the remote, so a repository whose tracking config cannot be
   * written must not lose its uploads over a cosmetic toolbar state.
   */
  private async trackAndRefreshAfterCheapLfsAnchor(
    repository: Repository,
    remoteName: string,
    branchName: string,
    provenSha: string
  ): Promise<void> {
    try {
      // Proven from `ls-remote` moments ago, so recording it locally states a
      // fact rather than assuming one.
      await git(
        ['update-ref', `refs/remotes/${remoteName}/${branchName}`, provenSha],
        repository.path,
        'cheapLfsAnchorRemoteTrackingRef'
      )
      await git(
        ['branch', `--set-upstream-to=${remoteName}/${branchName}`, branchName],
        repository.path,
        'cheapLfsAnchorSetUpstream'
      )
    } catch (error) {
      log.warn(
        'Could not record upstream tracking after the Cheap LFS anchor push.',
        error
      )
    }
    const gitStore = this.gitStoreCache.get(repository)
    await gitStore.loadRemotes()
    await gitStore.loadBranches()
    // Ahead/behind is read from the branch header of `git status`, so it stays
    // null until the tracking branch written above is visible to a fresh read.
    await gitStore.loadStatus()
    this.emitUpdate()
  }

  /**
   * Read the complete release inventory after an anchor and record the review
   * the batch may act on.
   *
   * A commit-less repository answers the releases API with `[]`, so this read
   * is only meaningful once the anchor has proven a commit exists remotely. A
   * truncated walk is treated as no review at all rather than as proof that the
   * unseen buckets are absent, and an unreadable inventory degrades to the
   * pre-existing behavior instead of failing a commit that could still succeed.
   */
  private async reviewCheapLfsReleaseInventory(
    repository: Repository
  ): Promise<ICheapLfsReleaseReview | null> {
    try {
      const inventory = await this.githubReleasesStore.listAll(repository)
      return inventory.complete
        ? takeCheapLfsReleaseReview(inventory.releases, true)
        : null
    } catch (error) {
      log.warn(
        'Could not review the GitHub release inventory after the Cheap LFS anchor push.',
        error
      )
      return null
    }
  }

  /**
   * Show a persistent, non-blocking notice for a failure the user must see.
   *
   * `emitError` routes through the user's error-presentation preference and can
   * become a modal popup; a background abort must never block the app, and it
   * must never be silent either. This enqueues the same notice stack card the
   * notice style uses and records the same entry in the notification centre.
   */
  private postPersistentErrorNotice(
    title: string,
    message: string,
    dedupeKey: string,
    repositoryId?: number
  ): void {
    this.errorNotices = enqueueErrorNotice(this.errorNotices, {
      title,
      message,
      dedupeKey,
    }).notices
    this.postNotification({
      kind: 'app-error',
      title,
      body: message,
      ...(repositoryId === undefined ? {} : { repositoryId }),
    })
    this.emitUpdate()
  }

  /** Surface a verified post-commit maintenance failure without retrying. */
  private postCommitMaintenanceWarning(repository: Repository): void {
    this.postNotification({
      kind: 'app-error',
      title: t('commit.postCommitMaintenance.title'),
      body: t('commit.postCommitMaintenance.body'),
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
  }

  /** Post a notification listing the files auto-pinned before a commit. */
  private postCheapLfsPinNotification(
    repository: Repository,
    pinned: ICheapLfsCommitPinOutcome['pinned']
  ): void {
    if (pinned.length === 0) {
      return
    }
    const bytes = pinned.reduce((sum, file) => sum + file.sizeInBytes, 0)
    const megabytes = (bytes / (1024 * 1024)).toFixed(1)
    const names = pinned.map(file => file.relativePath).join(', ')
    const provider = getCheapLfsStorageProvider(
      repository.buildRunPreferences ?? defaultBuildRunPreferences
    )
    const destination =
      provider === 'release'
        ? 'a release'
        : provider === 'ghcr'
        ? 'the repository GHCR image'
        : 'the repository Docker Hub image'
    this.postNotification({
      kind: 'cheap-lfs',
      title: __DARWIN__ ? 'Large Files Pinned' : 'Large files pinned',
      body: `Pinned ${pinned.length} ${
        pinned.length === 1 ? 'file' : 'files'
      } (${megabytes} MiB) to ${destination} before committing: ${names}.`,
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
  }

  /**
   * Tell the user which selected large files were left out of the commit
   * because their bytes were already proven identical to the pointer the
   * repository has committed. Nothing was uploaded and nothing was lost, but a
   * file silently vanishing from a commit must never go unexplained.
   */
  private postCheapLfsAlreadyStoredNotification(
    repository: Repository,
    relativePaths: ReadonlyArray<string>
  ): void {
    if (relativePaths.length === 0) {
      return
    }
    const names = relativePaths.slice(0, 3).join(', ')
    const omitted = Math.max(0, relativePaths.length - 3)
    this.postNotification({
      kind: 'cheap-lfs',
      title: t('cheapLfs.alreadyStored.title'),
      body: t(
        relativePaths.length === 1
          ? 'cheapLfs.alreadyStored.one'
          : omitted > 0
          ? 'cheapLfs.alreadyStored.manyOmitted'
          : 'cheapLfs.alreadyStored.many',
        {
          count: relativePaths.length.toString(),
          names,
          omitted: omitted.toString(),
        }
      ),
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
  }

  /** Report bounded automatic-pin failures without echoing provider diagnostics. */
  private postCheapLfsPinFailureNotification(
    repository: Repository,
    failures: ReadonlyArray<ICheapLfsAutoPinFailure>
  ): void {
    if (failures.length === 0) {
      return
    }

    const safeName = (path: string) => {
      const normalized = path
        .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      const characters = Array.from(normalized)
      return characters.length <= 120
        ? normalized
        : `${characters.slice(0, 119).join('')}…`
    }
    const visibleNames = failures
      .slice(0, 3)
      .map(failure => safeName(failure.relativePath))
      .filter(name => name.length > 0)
    const omitted = Math.max(0, failures.length - visibleNames.length)
    const names = visibleNames.join(', ')
    const variables = {
      count: failures.length.toString(),
      names,
      omitted: omitted.toString(),
    }

    this.postNotification({
      kind: 'cheap-lfs',
      title: t('cheapLfs.pinFailures.title'),
      body: `${t(
        failures.length === 1
          ? 'cheapLfs.pinFailures.one'
          : omitted > 0
          ? 'cheapLfs.pinFailures.manyOmitted'
          : 'cheapLfs.pinFailures.many',
        variables
      )}${cheapLfsPinFailureReasonText(failures[0])}`,
      repositoryId: repository.id,
      action: { kind: 'open-repository', repositoryId: repository.id },
    })
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _addSubmodule(
    repository: Repository,
    url: string,
    path: string,
    branch?: string | null,
    options?: IAddSubmoduleOptions
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      addSubmodule(repository, url, path, branch, options)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _updateSubmodules(
    repository: Repository,
    paths?: ReadonlyArray<string>,
    onProgress?: (line: string, percent: number) => void
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      updateSubmodules(repository, paths, onProgress)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _syncSubmodules(
    repository: Repository,
    paths?: ReadonlyArray<string>
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      syncSubmodules(repository, paths)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _removeSubmodule(
    repository: Repository,
    path: string,
    name?: string,
    topology?: SubmoduleTopologyKind
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      removeSubmodule(repository, path, name, topology)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setSubmoduleUrl(
    repository: Repository,
    path: string,
    url: string
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      setSubmoduleUrl(repository, path, url)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setSubmoduleBranch(
    repository: Repository,
    path: string,
    branch: string | null
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      setSubmoduleBranch(repository, path, branch)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setSubmoduleConfigKey(
    repository: Repository,
    name: string,
    key: SubmoduleConfigKey,
    value: string | null
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      setSubmoduleConfigKey(repository, name, key, value)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _initSubmodule(
    repository: Repository,
    path: string
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      initSubmodule(repository, path)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _deinitSubmodule(
    repository: Repository,
    path: string,
    force: boolean
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      deinitSubmodule(repository, path, force)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _isSubtreeAvailable(): Promise<boolean> {
    return isSubtreeAvailable()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _getSubtrees(
    repository: Repository,
    signal?: AbortSignal
  ): Promise<ReadonlyArray<IManagedSubtree>> {
    return discoverSubtrees(repository, 400, signal)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _addSubtree(
    repository: Repository,
    prefix: string,
    source: string,
    ref: string,
    options?: ISubtreeMergeOptions
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      addSubtree(repository, prefix, source, ref, options)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _pullSubtree(
    repository: Repository,
    prefix: string,
    source: string,
    ref: string,
    options?: ISubtreeMergeOptions
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      pullSubtree(repository, prefix, source, ref, options)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _pushSubtree(
    repository: Repository,
    prefix: string,
    source: string,
    ref: string,
    options?: ISubtreeRemoteOptions
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      pushSubtree(repository, prefix, source, ref, options)
    )
    await this._refreshRepository(repository)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _splitSubtree(
    repository: Repository,
    prefix: string,
    options?: ISubtreeSplitOptions
  ): Promise<string> {
    const sha = await this.withTemporaryRepositoryMutationGuard(
      repository,
      () => splitSubtree(repository, prefix, options)
    )
    await this._refreshRepository(repository)
    return sha
  }

  /** Set whether the user has opted out of stats reporting. */
  public async setStatsOptOut(
    optOut: boolean,
    userViewedPrompt: boolean
  ): Promise<void> {
    await this.statsStore.setOptOut(optOut, userViewedPrompt)

    this.emitUpdate()
  }

  public _setUseExternalCredentialHelper(value: boolean) {
    setUseExternalCredentialHelper(value)
    this.useExternalCredentialHelper = value
    this.emitUpdate()
  }

  public _setAskToMoveToApplicationsFolderSetting(
    value: boolean
  ): Promise<void> {
    this.askToMoveToApplicationsFolderSetting = value

    setBoolean(askToMoveToApplicationsFolderKey, value)
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmRepositoryRemovalSetting(
    confirmRepoRemoval: boolean
  ): Promise<void> {
    this.askForConfirmationOnRepositoryRemoval = confirmRepoRemoval
    setBoolean(confirmRepoRemovalKey, confirmRepoRemoval)

    this.updateMenuLabelsForSelectedRepository()

    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmDiscardChangesSetting(value: boolean): Promise<void> {
    this.confirmDiscardChanges = value

    setBoolean(confirmDiscardChangesKey, value)
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmDiscardChangesPermanentlySetting(
    value: boolean
  ): Promise<void> {
    this.confirmDiscardChangesPermanently = value

    setBoolean(confirmDiscardChangesPermanentlyKey, value)
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmDiscardStashSetting(value: boolean): Promise<void> {
    this.confirmDiscardStash = value

    setBoolean(confirmDiscardStashKey, value)
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmCheckoutCommitSetting(value: boolean): Promise<void> {
    this.confirmCheckoutCommit = value

    setBoolean(confirmCheckoutCommitKey, value)
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmForcePushSetting(value: boolean): Promise<void> {
    this.askForConfirmationOnForcePush = value
    setBoolean(confirmForcePushKey, value)

    this.updateMenuLabelsForSelectedRepository()

    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmUndoCommitSetting(value: boolean): Promise<void> {
    this.confirmUndoCommit = value
    setBoolean(confirmUndoCommitKey, value)

    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmCommitFilteredChanges(value: boolean): Promise<void> {
    this.confirmCommitFilteredChanges = value
    setBoolean(confirmCommitFilteredChangesKey, value)

    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmCommitMessageOverrideSetting(
    value: boolean
  ): Promise<void> {
    this.confirmCommitMessageOverride = value
    setBoolean(confirmCommitMessageOverrideKey, value)

    this.emitUpdate()

    return Promise.resolve()
  }

  public _setConfirmWorktreeRemovalSetting(value: boolean): Promise<void> {
    this.confirmWorktreeRemoval = value
    setBoolean(confirmWorktreeRemovalKey, value)

    this.emitUpdate()

    return Promise.resolve()
  }

  public _setAutoSwitchAccountToRepositoryOwnerSetting(
    value: boolean
  ): Promise<void> {
    this.autoSwitchAccountToRepositoryOwner = value
    setBoolean(autoSwitchAccountToRepositoryOwnerKey, value)

    this.emitUpdate()

    return Promise.resolve()
  }

  public _setUncommittedChangesStrategySetting(
    value: UncommittedChangesStrategy
  ): Promise<void> {
    this.uncommittedChangesStrategy = value

    localStorage.setItem(uncommittedChangesStrategyKey, value)

    this.emitUpdate()
    return Promise.resolve()
  }

  public _setExternalEditor(selectedEditor: string) {
    // A user choice always supersedes the optional startup discovery result.
    this.externalEditorDiscoveryLoad.reset(selectedEditor)
    const promise = this.updateSelectedExternalEditor(selectedEditor)
    localStorage.setItem(externalEditorKey, selectedEditor)
    this.emitUpdate()

    this.updateMenuLabelsForSelectedRepository()
    return promise
  }

  public _setShell(shell: Shell): Promise<void> {
    this.selectedShell = shell
    localStorage.setItem(shellKey, shell)
    this.emitUpdate()

    this.updateMenuLabelsForSelectedRepository()

    return Promise.resolve()
  }

  public _changeImageDiffType(type: ImageDiffType): Promise<void> {
    this.imageDiffType = type
    localStorage.setItem(imageDiffTypeKey, JSON.stringify(this.imageDiffType))
    this.emitUpdate()

    return Promise.resolve()
  }

  public _setHideWhitespaceInChangesDiff(
    hideWhitespaceInDiff: boolean,
    repository: Repository
  ): Promise<void> {
    setBoolean(hideWhitespaceInChangesDiffKey, hideWhitespaceInDiff)
    this.hideWhitespaceInChangesDiff = hideWhitespaceInDiff

    return this.refreshChangesSection(repository, {
      includingStatus: true,
      clearPartialState: true,
    })
  }

  public _setHideWhitespaceInHistoryDiff(
    hideWhitespaceInDiff: boolean,
    repository: Repository,
    file: CommittedFileChange | null
  ): Promise<void> {
    setBoolean(hideWhitespaceInHistoryDiffKey, hideWhitespaceInDiff)
    this.hideWhitespaceInHistoryDiff = hideWhitespaceInDiff

    if (file === null) {
      return this.updateChangesWorkingDirectoryDiff(repository)
    } else {
      return this._changeFileSelection(repository, file)
    }
  }

  public _setHideWhitespaceInPullRequestDiff(
    hideWhitespaceInDiff: boolean,
    repository: Repository,
    file: CommittedFileChange | null
  ) {
    setBoolean(hideWhitespaceInPullRequestDiffKey, hideWhitespaceInDiff)
    this.hideWhitespaceInPullRequestDiff = hideWhitespaceInDiff

    if (file !== null) {
      this._changePullRequestFileSelection(repository, file)
    }
  }

  public _setShowSideBySideDiff(showSideBySideDiff: boolean) {
    if (showSideBySideDiff !== this.showSideBySideDiff) {
      setShowSideBySideDiff(showSideBySideDiff)
      this.showSideBySideDiff = showSideBySideDiff
      this.statsStore.increment('diffModeChangeCount')
      this.emitUpdate()
    }
  }

  public _setUpdateBannerVisibility(visibility: boolean) {
    this.isUpdateAvailableBannerVisible = visibility

    this.emitUpdate()
  }

  public _setUpdateShowCaseVisibility(visibility: boolean) {
    this.isUpdateShowcaseVisible = visibility

    this.emitUpdate()
  }

  public _setBanner(state: Banner) {
    this.currentBanner = state
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _clearBanner(bannerType?: BannerType) {
    const { currentBanner } = this
    if (currentBanner === null) {
      return
    }

    if (bannerType !== undefined && currentBanner.type !== bannerType) {
      return
    }

    this.currentBanner = null
    this.emitUpdate()
  }

  public _reportStats() {
    return this.statsStore.reportStats(this.accounts, this.repositories)
  }

  public _recordLaunchStats(stats: ILaunchStats): Promise<void> {
    return this.statsStore.recordLaunchStats(stats)
  }

  public async _appendIgnoreRule(
    repository: Repository,
    pattern: string | string[]
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      appendIgnoreRule(repository, pattern)
    )
    return this._refreshRepository(repository)
  }

  public async _appendIgnoreFile(
    repository: Repository,
    filePath: string | string[]
  ): Promise<void> {
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      appendIgnoreFile(repository, filePath)
    )
    return this._refreshRepository(repository)
  }

  public _resolveOAuthRequest(action: IOAuthAction) {
    return this.signInStore.resolveOAuthRequest(action)
  }

  public _resolveSelfHostedOAuthRequest(action: ISelfHostedOAuthAction) {
    return this.signInStore.resolveSelfHostedOAuthRequest(action)
  }

  public _resetSignInState(): Promise<void> {
    this.signInStore.reset()
    return Promise.resolve()
  }

  public _beginDotComSignIn(resultCallback?: (result: SignInResult) => void) {
    return this.signInStore.beginDotComSignIn(resultCallback)
  }

  public _beginSelfHostedSignIn(
    publicOrigin: string,
    resultCallback?: (result: SignInResult) => void
  ) {
    return this.signInStore.beginSelfHostedSignIn(publicOrigin, resultCallback)
  }

  public _beginEnterpriseSignIn(
    resultCallback?: (result: SignInResult) => void
  ) {
    return this.signInStore.beginEnterpriseSignIn(resultCallback)
  }

  public _authenticateProviderWithToken(
    provider: 'gitlab' | 'bitbucket',
    endpoint: string,
    token: string
  ) {
    return this.signInStore.authenticateProviderWithToken(
      provider,
      endpoint,
      token
    )
  }

  public _setSignInEndpoint(url: string): Promise<void> {
    return this.signInStore.setEndpoint(url)
  }

  public _requestBrowserAuthentication() {
    return this.signInStore.authenticateWithBrowser()
  }

  public _isBrowserAuthenticationActive() {
    return this.signInStore.isBrowserAuthenticationActive()
  }

  public async _setAppFocusState(isFocused: boolean): Promise<void> {
    if (this.appIsFocused !== isFocused) {
      this.appIsFocused = isFocused
      this.emitUpdate()
    }

    if (this.appIsFocused) {
      this.repositoryIndicatorUpdater.resume()
      if (this.selectedRepository instanceof Repository) {
        this.startPullRequestUpdater(this.selectedRepository)
        // if we're in the tutorial and we don't have an editor yet, check for one!
        if (this.currentOnboardingTutorialStep === TutorialStep.PickEditor) {
          await this._resolveCurrentEditor()
        }
      }
    } else {
      this.repositoryIndicatorUpdater.pause()
      this.stopPullRequestUpdater()
    }
  }

  /**
   * Start an Open in Desktop flow. This will return a new promise which will
   * resolve when `_completeOpenInDesktop` is called.
   */
  public _startOpenInDesktop(fn: () => void): Promise<Repository | null> {
    const p = new Promise<Repository | null>(
      resolve => (this.resolveOpenInDesktop = resolve)
    )
    fn()
    return p
  }

  /**
   * Complete any active Open in Desktop flow with the repository returned by
   * the given function.
   */
  public async _completeOpenInDesktop(
    fn: () => Promise<Repository | null>
  ): Promise<Repository | null> {
    const resolve = this.resolveOpenInDesktop
    this.resolveOpenInDesktop = null

    const result = await fn()
    if (resolve) {
      resolve(result)
    }

    return result
  }

  public async _removeAccount(account: Account) {
    log.info(
      `[AppStore] removing account ${account.login} (${account.name}) from store`
    )
    await this.accountsStore.removeAccount(account)
    await deleteToken(account)
  }

  /** Make the given signed-in account the active identity. */
  public async _promoteAccount(account: Account) {
    log.info(
      `[AppStore] promoting account ${account.login} to the active identity`
    )
    await this.accountsStore.promoteAccount(account)

    // A repository that has already been auto-bound keeps using its stable
    // account key for network work. A deliberate Make active action must also
    // align the selected same-host repository, otherwise the rail changes
    // while the next push still authenticates as the previous account.
    const activeAccount = this.accounts.find(
      candidate => getAccountKey(candidate) === getAccountKey(account)
    )
    const selectedRepository = this.selectedRepository
    if (
      activeAccount === undefined ||
      !(selectedRepository instanceof Repository)
    ) {
      return
    }

    const accountKey = getRepositoryAccountKeyForActiveAccount(
      activeAccount,
      selectedRepository
    )
    if (accountKey === null || selectedRepository.accountKey === accountKey) {
      return
    }

    await this._updateRepositoryAccount(selectedRepository, accountKey)
  }

  private async _addAccount(account: Account): Promise<void> {
    log.info(
      `[AppStore] adding account ${account.login} (${account.name}) to store`
    )
    const storedAccount = await this.accountsStore.addAccount(account)

    // If we're in the welcome flow and a user signs in we want to trigger
    // a refresh of the repositories available for cloning straight away
    // in order to have the list of repositories ready for them when they
    // get to the blankslate.
    if (this.showWelcomeFlow && storedAccount !== null) {
      this.apiRepositoriesStore.loadAll(storedAccount)
    }
  }

  public _updateRepositoryMissing(
    repository: Repository,
    missing: boolean
  ): Promise<Repository> {
    // On the transition into "missing", post a single persistent notification
    // (the centre coalesces by title+body) instead of the app looping repeated
    // "ENOENT: Could not list worktrees" error toasts for a deleted directory.
    // Its open-repository action takes the user to the built-in missing screen
    // where the locate/remove actions live.
    if (missing && !repository.missing) {
      const notification = buildMissingRepositoryNotification(
        repository.id,
        t('largeRepo.missing.title'),
        t('largeRepo.missing.body', {
          name: repository.name,
        })
      )
      this.notificationCentreStore
        .post(notification)
        .catch(error =>
          log.debug(`Could not post missing-repository notification: ${error}`)
        )
    }

    return this.repositoriesStore.updateRepositoryMissing(repository, missing)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _updateRepositoryWorkflowPreferences(
    repository: Repository,
    workflowPreferences: WorkflowPreferences
  ): Promise<void> {
    await this.repositoriesStore.updateRepositoryWorkflowPreferences(
      repository,
      workflowPreferences
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _updateRepositoryBuildRunPreferences(
    repository: Repository,
    buildRunPreferences: IBuildRunPreferences
  ): Promise<void> {
    await this.repositoriesStore.updateRepositoryBuildRunPreferences(
      repository,
      buildRunPreferences
    )
  }

  private async persistRepositoryAccountBinding(
    repository: Repository,
    accountKey: string | null
  ): Promise<Repository> {
    const updatedRepository =
      await this.repositoriesStore.updateRepositoryAccount(
        repository,
        accountKey
      )

    // Account binding participates in Repository.hash. Rekey the shared state
    // so the rebound identity keeps the current surface and operation locks,
    // while older operations can still settle through their original identity.
    this.repositoryStateCache.rekeyStateForAccountBinding(
      repository,
      updatedRepository
    )

    return updatedRepository
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _updateRepositoryAccount(
    repository: Repository,
    accountKey: string | null
  ): Promise<Repository> {
    const updatedRepository = await this.persistRepositoryAccountBinding(
      repository,
      accountKey
    )

    // Refresh repository metadata under the newly selected identity so
    // permissions and organization access are not left over from the previous
    // account. Suppress automatic binding here so an explicit request to
    // restore endpoint-based selection remains observable to the caller.
    return this.repositoryWithRefreshedGitHubRepository(
      updatedRepository,
      false
    )
  }

  /**
   * Add a tutorial repository.
   *
   * This method differs from the `_addRepositories` method in that it
   * requires that the repository has been created on the remote and
   * set up to track it. Given that tutorial repositories are created
   * from the no-repositories blank slate it shouldn't be possible for
   * another repository with the same path to exist in the repositories
   * table but in case that hangs in the future this method will set
   * the tutorial flag on the existing repository at the given path.
   */
  public async _addTutorialRepository(
    path: string,
    endpoint: string,
    apiRepository: IAPIFullRepository
  ) {
    const type = await getRepositoryType(path)
    if (type.kind === 'regular') {
      const validatedPath = type.topLevelWorkingDirectory
      log.info(
        `[AppStore] adding tutorial repository at ${validatedPath} to store`
      )

      await this.repositoriesStore.addTutorialRepository(
        validatedPath,
        endpoint,
        apiRepository,
        type.gitDir
      )
      this.tutorialAssessor.onNewTutorialRepository()
    } else {
      const error = new Error(`${path} isn't a git repository.`)
      this.emitError(error)
    }
  }

  public async _addRepositories(
    paths: ReadonlyArray<string>,
    accountKeysByPath: ReadonlyMap<string, string> = new Map(),
    /**
     * Reported once per path with the number already settled, the total, and
     * the path about to be registered. Feeds the in-dialog bar; the app-level
     * bar is published from here too.
     */
    onProgress?: (completed: number, total: number, path: string) => void
  ): Promise<ReadonlyArray<Repository>> {
    const addedRepositories = new Array<Repository>()
    const lfsRepositories = new Array<Repository>()
    const invalidPaths = new Array<string>()
    let settled = 0

    try {
      for (const path of paths) {
        // Publish before the work so the very first (slowest) path is named
        // rather than the batch sitting silent until it settles.
        this.updateAddRepositoriesProgress({
          completed: settled,
          total: paths.length,
          current: Path.basename(path) || path,
        })
        onProgress?.(settled, paths.length, path)
        await this.addOneRepository(
          path,
          accountKeysByPath,
          addedRepositories,
          lfsRepositories,
          invalidPaths
        )
        settled++
      }
    } finally {
      this.updateAddRepositoriesProgress(null)
    }

    if (invalidPaths.length > 0) {
      this.emitError(new Error(this.getInvalidRepoPathsMessage(invalidPaths)))
    }

    if (lfsRepositories.length > 0) {
      this._showPopup({
        type: PopupType.InitializeLFS,
        repositories: lfsRepositories,
      })
    }

    return addedRepositories
  }

  private updateBatchCloneFinalizing(
    batchCloneFinalizing: IBatchCloneFinalizingState | null
  ) {
    this.batchCloneFinalizing = batchCloneFinalizing
    this.emitUpdate()
  }

  private updateCheapLfsRestore(cheapLfsRestore: ICheapLfsRestoreState | null) {
    this.cheapLfsRestore = cheapLfsRestore
    this.emitUpdate()
  }

  private beginCheapLfsRestoreRun(): number {
    const id = ++this.cheapLfsRestoreRunSequence
    this.cheapLfsRestoreRuns.set(id, { id, progress: null })
    return id
  }

  private publishCheapLfsRestoreRun(
    id: number,
    progress: ICheapLfsRestoreState
  ): void {
    const run = this.cheapLfsRestoreRuns.get(id)
    if (run === undefined) {
      return
    }

    run.progress = progress
    const visible = this.latestCheapLfsRestoreRun()
    if (visible?.id === id) {
      this.updateCheapLfsRestore(progress)
    }
  }

  private finishCheapLfsRestoreRun(id: number): void {
    if (!this.cheapLfsRestoreRuns.delete(id)) {
      return
    }

    const next = this.latestCheapLfsRestoreRun()?.progress ?? null
    if (this.cheapLfsRestore !== next) {
      this.updateCheapLfsRestore(next)
    }
  }

  private replaceCheapLfsRestoreRunProgress(
    current: ICheapLfsRestoreState,
    replacement: ICheapLfsRestoreState
  ): void {
    for (const run of this.cheapLfsRestoreRuns.values()) {
      if (run.progress === current) {
        run.progress = replacement
        break
      }
    }
    this.updateCheapLfsRestore(replacement)
  }

  private latestCheapLfsRestoreRun(): ICheapLfsRestoreRun | null {
    let latest: ICheapLfsRestoreRun | null = null
    for (const run of this.cheapLfsRestoreRuns.values()) {
      if (run.progress !== null && (latest === null || run.id > latest.id)) {
        latest = run
      }
    }
    return latest
  }

  private updateAddRepositoriesProgress(
    addRepositoriesProgress: IAddRepositoriesProgress | null
  ) {
    this.addRepositoriesProgress = addRepositoriesProgress
    this.emitUpdate()
  }

  /** Register one path. Extracted so the batch loop can report progress. */
  private async addOneRepository(
    path: string,
    accountKeysByPath: ReadonlyMap<string, string>,
    addedRepositories: Array<Repository>,
    lfsRepositories: Array<Repository>,
    invalidPaths: Array<string>
  ): Promise<void> {
    const repositoryType = await getRepositoryType(path).catch(e => {
      log.error('Could not determine repository type', e)
      return { kind: 'missing' } as RepositoryType
    })

    if (repositoryType.kind === 'unsafe') {
      const repository = await this.repositoriesStore.addRepository(
        path,
        undefined,
        { missing: true }
      )

      addedRepositories.push(repository)
      return
    }

    if (repositoryType.kind === 'regular') {
      const validatedPath = repositoryType.topLevelWorkingDirectory
      log.info(`[AppStore] adding repository at ${validatedPath} to store`)

      const repositories = this.repositories
      const existing = matchExistingRepository(repositories, validatedPath)

      // We don't have to worry about repositoryWithRefreshedGitHubRepository
      // and isUsingLFS if the repo already exists in the app.
      if (existing !== undefined) {
        addedRepositories.push(existing)
        return
      }

      const addedRepo = await this.repositoriesStore.addRepository(
        validatedPath,
        repositoryType.gitDir,
        {
          accountKey:
            accountKeysByPath.get(path) ??
            accountKeysByPath.get(validatedPath) ??
            null,
          mainWorktreePath: await this.findMainWorktreePath(validatedPath),
        }
      )

      // initialize the remotes for this new repository to ensure it can fetch
      // it's GitHub-related details using the GitHub API (if applicable)
      const gitStore = this.gitStoreCache.get(addedRepo)
      await gitStore.loadRemotes()

      const [refreshedRepo, usingLFS] = await Promise.all([
        this.repositoryWithRefreshedGitHubRepository(addedRepo),
        this.isUsingLFS(addedRepo),
      ])
      addedRepositories.push(refreshedRepo)

      if (usingLFS) {
        lfsRepositories.push(refreshedRepo)
      }
    } else {
      invalidPaths.push(path)
    }
  }

  public async _relocateRepository(repository: Repository): Promise<void> {
    const path = await showOpenDialog({ properties: ['openDirectory'] })

    if (path === null) {
      return
    }

    const rt = await getRepositoryType(path)

    if (rt.kind === 'regular') {
      await this.repositoriesStore.updateRepositoryPath(
        repository,
        rt.topLevelWorkingDirectory,
        rt.gitDir,
        await this.findMainWorktreePath(rt.topLevelWorkingDirectory)
      )
    } else if (rt.kind === 'unsafe') {
      await this.repositoriesStore.updateRepositoryPath(
        repository,
        path,
        undefined,
        undefined,
        true
      )
    } else {
      this.emitError(new Error(this.getInvalidRepoPathsMessage([path])))
    }
  }

  public async _removeRepository(
    repository: Repository | CloningRepository,
    moveToTrash: boolean,
    forceDelete: boolean = false
  ): Promise<RemoveRepositoryResult> {
    if (isSubmoduleRepository(repository)) {
      this.emitError(
        new Error(
          'This submodule is open temporarily and is not in the repository list. Return to the main repository to remove or deinitialize it.'
        )
      )
      return 'error'
    }

    try {
      if (moveToTrash) {
        if (forceDelete) {
          // Last-resort fallback for when the Recycle Bin/Trash move is
          // impossible (locked files, unsupported volumes, network/exFAT
          // paths). The main process validates and contains the path before
          // permanently deleting it.
          try {
            await shell.forceDeleteDirectory(repository.path)
          } catch (error) {
            log.error('Failed permanently deleting repository', error)

            this.emitError(
              new Error(
                `Failed to permanently delete the repository directory.\n\n${
                  error instanceof Error ? error.message : String(error)
                }`
              )
            )
            return 'error'
          }
        } else {
          try {
            await shell.moveItemToTrash(repository.path)
          } catch (error) {
            // Do not surface a terminal global error here. Instead report that
            // the Recycle Bin/Trash step failed so the confirmation flow can
            // offer an explicit, clearly-warned "Force delete permanently"
            // fallback. The repository is left untouched.
            log.error('Failed moving repository to trash', error)
            return 'trash-failed'
          }
        }
      }

      if (repository instanceof CloningRepository) {
        this._removeCloningRepository(repository)
      } else {
        await this.repositoriesStore.removeRepository(repository)
        // Filesystem and repository-store removal can fail. Delete credentials
        // only after both irreversible steps succeeded, so a failed removal
        // never strands an encrypted checkout without its remembered key.
        const forgotten = await forgetSavedCheapLfsPayloadPassword(repository)
        if (forgotten === 'unavailable') {
          log.warn(
            'Could not reach the credential vault after removing a repository; a saved Cheap LFS password may remain until startup cleanup retries.'
          )
          // The repository is already removed. Keep a non-secret persistent
          // notice and let the main-process startup sweep retry both app-owned
          // vault services without sending credential values to the renderer.
          this.postPersistentErrorNotice(
            t('cheapLfs.encryption.title'),
            t('cheapLfs.encryption.forgetUnavailable'),
            `cheap-lfs-password-cleanup-pending:${repository.id}`
          )
        }
      }
    } catch (err) {
      this.emitError(err)
      return 'error'
    }

    const allRepositories = await this.repositoriesStore.getAll()
    if (allRepositories.length === 0) {
      this._closeFoldout(FoldoutType.Repository)
    } else {
      this._showFoldout({ type: FoldoutType.Repository })
    }
    return 'removed'
  }

  public async _cloneAgain(
    url: string,
    path: string,
    accountKey: string | null = null
  ): Promise<void> {
    const { promise, repository } = this._clone(url, path, {
      ...(accountKey !== null ? { accountKey } : {}),
    })
    await this._selectRepository(repository)
    const success = await promise
    if (!success) {
      return
    }

    const repositories = this.repositories
    const found = repositories.find(r => r.path === path)

    if (found) {
      const accountBoundRepository =
        repository.accountKey === null
          ? found
          : await this.repositoriesStore.updateRepositoryAccount(
              found,
              repository.accountKey
            )
      const updatedRepository = await this._updateRepositoryMissing(
        accountBoundRepository,
        false
      )
      await this._selectRepository(updatedRepository)
    }
  }

  private getInvalidRepoPathsMessage(
    invalidPaths: ReadonlyArray<string>
  ): string {
    if (invalidPaths.length === 1) {
      return `${invalidPaths} isn't a Git repository.`
    }

    return `The following paths aren't Git repositories:\n\n${invalidPaths
      .slice(0, MaxInvalidFoldersToDisplay)
      .map(path => `- ${path}`)
      .join('\n')}${
      invalidPaths.length > MaxInvalidFoldersToDisplay
        ? `\n\n(and ${invalidPaths.length - MaxInvalidFoldersToDisplay} more)`
        : ''
    }`
  }

  private async withRefreshedGitHubRepository<T>(
    repository: Repository,
    fn: (repository: Repository) => Promise<T>
  ): Promise<T> {
    if (isSubmoduleRepository(repository)) {
      await this.assertTemporaryRepositoryIsSafe(repository)
      if (!this.isTemporaryRepositoryActive(repository)) {
        throw new Error(
          'The temporary submodule workspace is no longer selected.'
        )
      }
      return fn(repository)
    }

    let updatedRepository = repository
    const account: Account | null = getAccountForRepository(
      this.accounts,
      updatedRepository
    )

    // If we don't have a user association, it might be because we haven't yet
    // tried to associate the repository with a GitHub repository, or that
    // association is out of date. So try again before we bail on providing an
    // authenticating user.
    if (!account) {
      updatedRepository = await this.repositoryWithRefreshedGitHubRepository(
        repository
      )
    }

    return fn(updatedRepository)
  }

  /**
   * Resolve provider metadata before Git talks to a remote. This is deliberately
   * separate from withRefreshedGitHubRepository: that older helper also wraps
   * local-only actions, where an API round trip would be surprising and wasteful.
   */
  private async repositoryWithCanonicalRemoteForNetwork(
    repository: Repository,
    isBackgroundTask: boolean,
    allowUnverifiedRemote: boolean = false
  ): Promise<Repository> {
    if (isSubmoduleRepository(repository)) {
      return repository
    }

    const latestRepository =
      this.repositories.find(
        candidate =>
          candidate.id === repository.id &&
          candidate.path.toLowerCase() === repository.path.toLowerCase()
      ) ?? repository
    const defaultRemote = this.gitStoreCache.get(latestRepository).defaultRemote
    const key = JSON.stringify([
      latestRepository.id,
      latestRepository.path.toLowerCase(),
      defaultRemote?.name ?? null,
      defaultRemote?.url ?? null,
    ])
    const refreshedAt = this.remoteCanonicalizedAt.get(key)
    if (
      isBackgroundTask &&
      allowUnverifiedRemote &&
      refreshedAt !== undefined &&
      Date.now() - refreshedAt < BackgroundRemoteCanonicalizationInterval
    ) {
      return latestRepository
    }

    const existing = this.remoteCanonicalizationRefreshes.get(key)
    if (existing !== undefined) {
      try {
        return await existing
      } catch (error) {
        if (!allowUnverifiedRemote) {
          throw error
        }
        log.warn(
          `Could not refresh the canonical remote for background check '${latestRepository.name}'. Continuing without a remote mutation.`,
          error
        )
        return latestRepository
      }
    }

    const refresh = this.repositoryWithRefreshedGitHubRepository(
      latestRepository,
      true,
      false,
      true
    )
      .then(result => {
        this.remoteCanonicalizedAt.set(key, Date.now())
        return result
      })
      .finally(() => {
        if (this.remoteCanonicalizationRefreshes.get(key) === refresh) {
          this.remoteCanonicalizationRefreshes.delete(key)
        }
      })

    this.remoteCanonicalizationRefreshes.set(key, refresh)
    try {
      return await refresh
    } catch (error) {
      if (!allowUnverifiedRemote) {
        throw error
      }
      // Only non-mutating background checks are fail-soft. Pushes, pulls, and
      // explicit operations must stop when the destination is not proven.
      log.warn(
        `Could not refresh the canonical remote for background check '${latestRepository.name}'. Continuing without a remote mutation.`,
        error
      )
      return latestRepository
    }
  }

  private async withCanonicalRemoteForNetwork<T>(
    repository: Repository,
    isBackgroundTask: boolean,
    fn: (repository: Repository) => Promise<T>,
    allowUnverifiedRemote: boolean = false
  ): Promise<T> {
    if (isSubmoduleRepository(repository)) {
      return this.withRefreshedGitHubRepository(repository, fn)
    }

    const refreshedRepository =
      await this.repositoryWithCanonicalRemoteForNetwork(
        repository,
        isBackgroundTask,
        allowUnverifiedRemote
      )
    return fn(refreshedRepository)
  }

  private updateRevertProgress(
    repository: Repository,
    progress: IRevertProgress | null
  ) {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    this.repositoryStateCache.update(repository, () => ({
      revertProgress: progress,
    }))

    if (this.selectedRepository === repository) {
      this.emitUpdate()
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _revertCommit(
    repository: Repository,
    commit: Commit
  ): Promise<void> {
    return this.withRefreshedGitHubRepository(repository, async repository => {
      const gitStore = this.gitStoreCache.get(repository)

      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        gitStore.revertCommit(repository, commit, progress => {
          this.updateRevertProgress(repository, progress)
        })
      )

      this.updateRevertProgress(repository, null)
      await this._refreshRepository(repository)
    })
  }

  public async _installGlobalLFSFilters(force: boolean): Promise<void> {
    try {
      await installGlobalLFSFilters(force)
    } catch (error) {
      this.emitError(error)
    }
  }

  private async isUsingLFS(repository: Repository): Promise<boolean> {
    try {
      return await isUsingLFS(repository)
    } catch (error) {
      return false
    }
  }

  public async _installLFSHooks(
    repositories: ReadonlyArray<Repository>
  ): Promise<void> {
    for (const repo of repositories) {
      try {
        // At this point we've asked the user if we should install them, so
        // force installation.
        await installLFSHooks(repo, true)
      } catch (error) {
        this.emitError(error)
      }
    }
  }

  public _changeCloneRepositoriesTab(tab: CloneRepositoryTab): Promise<void> {
    this.selectedCloneRepositoryTab = tab

    this.emitUpdate()

    return Promise.resolve()
  }

  /**
   * Request a refresh of the list of repositories that
   * the provided account has explicit permissions to access.
   * See ApiRepositoriesStore for more details.
   */
  public _refreshApiRepositories(account: Account) {
    return this.apiRepositoriesStore.loadAll(account)
  }

  public _refreshApiOrganizationRepositories(
    account: Account,
    organization: IAPIOrganization
  ) {
    return this.apiRepositoriesStore.loadOrganizationRepositories(
      account,
      organization
    )
  }

  public _changeBranchesTab(tab: BranchesTab): Promise<void> {
    this.selectedBranchesTab = tab

    this.emitUpdate()

    return Promise.resolve()
  }

  public async _showGitHubExplore(repository: Repository): Promise<void> {
    const { gitHubRepository } = repository
    if (!gitHubRepository || gitHubRepository.htmlURL === null) {
      return
    }

    const url = new URL(gitHubRepository.htmlURL)
    url.pathname = '/explore'

    await this._openInBrowser(url.toString())
  }

  public async _createPullRequest(
    repository: Repository,
    baseBranch?: Branch
  ): Promise<void> {
    const gitHubRepository = repository.gitHubRepository
    if (!gitHubRepository) {
      return
    }

    const state = this.repositoryStateCache.get(repository)
    const tip = state.branchesState.tip

    if (tip.kind !== TipState.Valid) {
      return
    }

    const compareBranch = tip.branch
    const aheadBehind = state.aheadBehind

    if (aheadBehind == null) {
      this._showPopup({
        type: PopupType.PushBranchCommits,
        repository,
        branch: compareBranch,
        baseBranch,
      })
    } else if (aheadBehind.ahead > 0) {
      this._showPopup({
        type: PopupType.PushBranchCommits,
        repository,
        branch: compareBranch,
        unPushedCommits: aheadBehind.ahead,
        baseBranch,
      })
    } else {
      await this._continueCreatePullRequest(
        repository,
        compareBranch,
        baseBranch
      )
    }
  }

  /** Continue the publish/push prerequisite flow on the exact host provider. */
  public async _continueCreatePullRequest(
    repository: Repository,
    requestedBranch: Branch,
    initialBaseBranch?: Branch
  ): Promise<void> {
    const route = getPullRequestInteractionRoute(repository, this.accounts)
    if (route === 'github-native') {
      this._showCreateGitHubPullRequest(
        repository,
        requestedBranch,
        initialBaseBranch
      )
      return
    }
    if (route === 'gitlab-native') {
      this._showCreateGitLabMergeRequest(
        repository,
        requestedBranch,
        initialBaseBranch
      )
      return
    }
    if (route === 'provider-browser') {
      await this._openCreateProviderPullRequestInBrowser(repository)
    }
  }

  /** Open the provider-native browser composer when no native workspace exists. */
  private async _openCreateProviderPullRequestInBrowser(
    repository: Repository
  ): Promise<void> {
    const url = getPullRequestCreationBrowserURL(repository, this.accounts)
    if (url !== null) {
      await this._openInBrowser(url)
    }
  }

  /** Open a native GitLab composer for an already published non-fork branch. */
  public _showCreateGitLabMergeRequest(
    repository: Repository,
    requestedBranch: Branch,
    initialBaseBranch?: Branch
  ): void {
    if (
      !isRepositoryWithGitHubRepository(repository) ||
      repository.gitHubRepository.parent !== null ||
      this.popupManager.areTherePopupsOfType(PopupType.GitLabMergeRequest)
    ) {
      return
    }
    const route = getGitLabMergeRequestWorkspaceRoute(repository, this.accounts)
    if (route === null) {
      return
    }
    const repositoryState = this.repositoryStateCache.get(repository)
    const { branchesState, remote } = repositoryState
    const refreshedBranch = resolveRefreshedGitHubPullRequestBranch(
      requestedBranch,
      branchesState.tip.kind === TipState.Valid
        ? branchesState.tip.branch
        : null
    )
    if (refreshedBranch === null) {
      return
    }
    const branchContext = buildGitLabMergeRequestBranchContext(
      refreshedBranch,
      branchesState.allBranches,
      branchesState.defaultBranch,
      remote?.name ?? null,
      initialBaseBranch
    )
    this._showPopup({
      type: PopupType.GitLabMergeRequest,
      repository,
      route,
      branchContext,
      contextVersion: getGitLabMergeRequestWorkspaceVersion(
        repository,
        refreshedBranch,
        remote,
        route
      ),
      intent: { kind: 'create' },
    })
  }

  /**
   * Open the native pull request composer for an already published branch.
   * Target repositories and base branches are derived from the exact remotes
   * Desktop uses for self and parent-fork contribution flows.
   */
  public _showCreateGitHubPullRequest(
    repository: Repository,
    requestedBranch: Branch,
    initialBaseBranch?: Branch
  ): void {
    if (
      !isRepositoryWithGitHubRepository(repository) ||
      this.popupManager.areTherePopupsOfType(PopupType.CreateGitHubPullRequest)
    ) {
      return
    }

    const repositoryState = this.repositoryStateCache.get(repository)
    const { branchesState } = repositoryState
    const refreshedBranch = resolveRefreshedGitHubPullRequestBranch(
      requestedBranch,
      branchesState.tip.kind === TipState.Valid
        ? branchesState.tip.branch
        : null
    )
    if (refreshedBranch === null) {
      return
    }

    const { allBranches, defaultBranch, upstreamDefaultBranch } = branchesState
    const sourceRemote = repositoryState.remote
    const source = repository.gitHubRepository
    const targets = buildGitHubPullRequestTargets(
      source,
      allBranches,
      defaultBranch,
      upstreamDefaultBranch,
      sourceRemote?.name ?? null,
      UpstreamRemoteName
    )

    const configuredTarget = getNonForkGitHubRepository(repository)
    const configuredTargetRemoteName =
      configuredTarget.hash === source.hash
        ? sourceRemote?.name ?? null
        : configuredTarget.hash === source.parent?.hash
        ? UpstreamRemoteName
        : null
    this._showPopup({
      type: PopupType.CreateGitHubPullRequest,
      repository,
      currentBranch: refreshedBranch,
      sourceRemote,
      providerHTMLURL: getHTMLURL(source.endpoint),
      targets,
      initialTargetHash: configuredTarget.hash,
      initialBaseBranchName:
        initialBaseBranch === undefined || configuredTargetRemoteName === null
          ? null
          : getGitHubPullRequestBaseBranchName(
              initialBaseBranch,
              configuredTargetRemoteName
            ),
      contextVersion: getGitHubPullRequestContextVersion(
        repository,
        refreshedBranch,
        sourceRemote
      ),
    })
  }

  /** Reject stale non-modal PR composers after repository or tip changes. */
  public _isGitHubPullRequestContextCurrent(
    repository: Repository,
    contextVersion: string
  ): boolean {
    const selected = this.selectedRepository
    if (
      !(selected instanceof Repository) ||
      selected.id !== repository.id ||
      selected.hash !== repository.hash
    ) {
      return false
    }

    const { branchesState, remote: sourceRemote } =
      this.repositoryStateCache.get(selected)
    const { tip } = branchesState
    return (
      tip.kind === TipState.Valid &&
      getGitHubPullRequestContextVersion(selected, tip.branch, sourceRemote) ===
        contextVersion
    )
  }

  /** Reject stale GitLab workspaces after repository, account, or tip changes. */
  public _isGitLabMergeRequestContextCurrent(
    repository: Repository,
    route: IGitLabMergeRequestWorkspaceRoute,
    contextVersion: string,
    intent:
      | { readonly kind: 'create' }
      | { readonly kind: 'manage'; readonly mergeRequestIID: number }
  ): boolean {
    const selected = this.selectedRepository
    if (
      !(selected instanceof Repository) ||
      !isRepositoryWithGitHubRepository(selected) ||
      selected.id !== repository.id ||
      selected.path !== repository.path ||
      selected.gitHubRepository.parent !== null
    ) {
      return false
    }
    const currentRoute = getGitLabMergeRequestWorkspaceRoute(
      selected,
      this.accounts
    )
    if (
      currentRoute === null ||
      currentRoute.repositoryId !== route.repositoryId ||
      currentRoute.accountKey !== route.accountKey ||
      currentRoute.accountUserId !== route.accountUserId ||
      currentRoute.providerHTMLURL !== route.providerHTMLURL ||
      currentRoute.projectPath !== route.projectPath
    ) {
      return false
    }
    if (intent.kind === 'manage') {
      return (
        getGitLabMergeRequestManageVersion(
          selected,
          currentRoute,
          intent.mergeRequestIID
        ) === contextVersion
      )
    }
    const { branchesState, remote } = this.repositoryStateCache.get(selected)
    return (
      branchesState.tip.kind === TipState.Valid &&
      getGitLabMergeRequestWorkspaceVersion(
        selected,
        branchesState.tip.branch,
        remote,
        currentRoute
      ) === contextVersion
    )
  }

  public _showGitHubPullRequestLifecycle(
    repository: Repository,
    pullRequest: PullRequest
  ): void {
    if (
      !isRepositoryWithGitHubRepository(repository) ||
      this.popupManager.areTherePopupsOfType(
        PopupType.GitHubPullRequestLifecycle
      )
    ) {
      return
    }
    const target = pullRequest.base.gitHubRepository
    if (getNonForkGitHubRepository(repository).hash !== target.hash) {
      return
    }
    const repositoryState = this.repositoryStateCache.get(repository)
    const source = repository.gitHubRepository
    const remoteName =
      target.hash === source.hash
        ? repositoryState.remote?.name ?? null
        : target.hash === source.parent?.hash
        ? UpstreamRemoteName
        : null
    const names = new Set<string>([pullRequest.base.ref])
    if (remoteName !== null) {
      for (const branch of repositoryState.branchesState.allBranches) {
        const name = getGitHubPullRequestBaseBranchName(branch, remoteName)
        if (name !== null) {
          names.add(name)
        }
      }
    }
    this._showPopup({
      type: PopupType.GitHubPullRequestLifecycle,
      repository,
      pullRequest,
      baseBranchNames: [...names],
    })
  }

  private _showGitLabMergeRequestLifecycle(
    repository: Repository,
    pullRequest: PullRequest
  ): void {
    if (
      !isRepositoryWithGitHubRepository(repository) ||
      repository.gitHubRepository.parent !== null ||
      !Number.isSafeInteger(pullRequest.pullRequestNumber) ||
      pullRequest.pullRequestNumber < 1 ||
      this.popupManager.areTherePopupsOfType(PopupType.GitLabMergeRequest) ||
      getPullRequestBrowserURL(repository, this.accounts, pullRequest) === null
    ) {
      return
    }
    const route = getGitLabMergeRequestWorkspaceRoute(repository, this.accounts)
    if (route === null) {
      return
    }
    const { branchesState, remote } = this.repositoryStateCache.get(repository)
    const branchContext = buildGitLabMergeRequestManageBranchContext(
      branchesState.allBranches,
      branchesState.defaultBranch,
      remote?.name ?? null
    )
    const mergeRequestIID = pullRequest.pullRequestNumber
    this._showPopup({
      type: PopupType.GitLabMergeRequest,
      repository,
      route,
      branchContext,
      contextVersion: getGitLabMergeRequestManageVersion(
        repository,
        route,
        mergeRequestIID
      ),
      intent: { kind: 'manage', mergeRequestIID },
    })
  }

  /** Route lifecycle management through the exact repository provider. */
  public async _showPullRequestLifecycle(
    repository: Repository,
    pullRequest: PullRequest
  ): Promise<void> {
    const route = getPullRequestInteractionRoute(repository, this.accounts)
    if (route === 'github-native') {
      this._showGitHubPullRequestLifecycle(repository, pullRequest)
    } else if (route === 'gitlab-native') {
      this._showGitLabMergeRequestLifecycle(repository, pullRequest)
    } else if (route === 'provider-browser') {
      await this._showPullRequestByPR(repository, pullRequest)
    }
  }

  public async _showPullRequest(repository: Repository): Promise<void> {
    // no pull requests from non github repos
    if (repository.gitHubRepository === null) {
      return
    }

    const currentPullRequest =
      this.repositoryStateCache.get(repository).branchesState.currentPullRequest

    if (currentPullRequest === null) {
      return
    }

    return this._showPullRequestByPR(repository, currentPullRequest)
  }

  public async _showPullRequestByPR(
    repository: Repository,
    pr: PullRequest
  ): Promise<void> {
    const url = getPullRequestBrowserURL(repository, this.accounts, pr)
    if (url !== null) {
      await this._openInBrowser(url)
    }
  }

  public _getGitLabMergeRequestAvailability(
    repository: Repository
  ): GitLabMergeRequestAvailability {
    return this.gitLabMergeRequestStore.availability(repository)
  }

  public _listGitLabMergeRequestMembers(
    repository: Repository,
    signal?: AbortSignal
  ): Promise<IGitLabMergeRequestMemberList> {
    return this.gitLabMergeRequestStore.listMembers(repository, signal)
  }

  public _getGitLabMergeRequest(
    repository: Repository,
    mergeRequestIID: number,
    signal?: AbortSignal
  ): Promise<IGitLabMergeRequest> {
    return this.gitLabMergeRequestStore.get(repository, mergeRequestIID, signal)
  }

  public _createGitLabMergeRequest(
    repository: Repository,
    draft: IGitLabMergeRequestDraft,
    signal?: AbortSignal
  ): Promise<IGitLabMergeRequest> {
    return this.gitLabMergeRequestStore.create(repository, draft, signal)
  }

  public _createGitLabMergeRequestMutationReview(
    repository: Repository,
    mergeRequest: IGitLabMergeRequest
  ): IGitLabMergeRequestMutationReview {
    return this.gitLabMergeRequestStore.createMutationReview(
      repository,
      mergeRequest
    )
  }

  public _updateGitLabMergeRequest(
    repository: Repository,
    review: IGitLabMergeRequestMutationReview,
    update: IGitLabMergeRequestUpdate,
    signal?: AbortSignal
  ): Promise<IGitLabMergeRequest> {
    return this.gitLabMergeRequestStore.update(
      repository,
      review,
      update,
      signal
    )
  }

  public _setGitLabMergeRequestState(
    repository: Repository,
    review: IGitLabMergeRequestMutationReview,
    state: 'close' | 'reopen',
    signal?: AbortSignal
  ): Promise<IGitLabMergeRequest> {
    return this.gitLabMergeRequestStore.setState(
      repository,
      review,
      state,
      signal
    )
  }

  public _approveGitLabMergeRequest(
    repository: Repository,
    review: IGitLabMergeRequestMutationReview,
    signal?: AbortSignal
  ): Promise<IGitLabMergeRequestApprovalState> {
    return this.gitLabMergeRequestStore.approve(repository, review, signal)
  }

  public _unapproveGitLabMergeRequest(
    repository: Repository,
    review: IGitLabMergeRequestMutationReview,
    signal?: AbortSignal
  ): Promise<IGitLabMergeRequestApprovalState> {
    return this.gitLabMergeRequestStore.unapprove(repository, review, signal)
  }

  public async _refreshPullRequests(repository: Repository): Promise<void> {
    if (isRepositoryWithGitHubRepository(repository)) {
      const account = getAccountForRepository(this.accounts, repository)
      if (account !== null) {
        await this.pullRequestCoordinator.refreshPullRequests(
          repository,
          account
        )
      }
    }
  }

  private async onPullRequestChanged(
    repository: Repository,
    openPullRequests: ReadonlyArray<PullRequest>
  ) {
    this.repositoryStateCache.updateBranchesState(repository, () => {
      return { openPullRequests }
    })

    this.updateCurrentPullRequest(repository)
    this.gitStoreCache.get(repository).pruneForkedRemotes(openPullRequests)

    const selectedState = this.getSelectedState()

    // Update menu labels if the currently selected repository is the
    // repository for which we received an update.
    if (selectedState && selectedState.type === SelectionType.Repository) {
      if (selectedState.repository.id === repository.id) {
        this.updateMenuLabelsForSelectedRepository()
      }
    }
    this.emitUpdate()
  }

  private updateCurrentPullRequest(repository: Repository) {
    const gitHubRepository = repository.gitHubRepository

    if (!gitHubRepository) {
      return
    }

    this.repositoryStateCache.updateBranchesState(repository, state => {
      let currentPullRequest: PullRequest | null = null

      const { remote } = this.repositoryStateCache.get(repository)

      if (state.tip.kind === TipState.Valid && remote) {
        currentPullRequest = findAssociatedPullRequest(
          state.tip.branch,
          state.openPullRequests,
          remote
        )
      }

      return { currentPullRequest }
    })

    this.emitUpdate()
  }

  public async _openCreatePullRequestInBrowser(
    repository: Repository,
    compareBranch: Branch,
    sourceRemote: IRemote | null,
    baseBranchName?: string,
    targetOverride?: GitHubRepository
  ): Promise<boolean> {
    if (
      !isRepositoryWithGitHubRepository(repository) ||
      repository.gitHubRepository.htmlURL === null
    ) {
      return false
    }

    const gitHubRepository = repository.gitHubRepository
    const target = targetOverride ?? getNonForkGitHubRepository(repository)
    const targetIsAllowed =
      target.hash === gitHubRepository.hash ||
      target.hash === gitHubRepository.parent?.hash
    if (
      !targetIsAllowed ||
      target.endpoint !== gitHubRepository.endpoint ||
      target.htmlURL === null ||
      !remoteEquals(
        this.repositoryStateCache.get(repository).remote,
        sourceRemote
      )
    ) {
      return false
    }
    const url = getGitHubPullRequestCreationURL(
      gitHubRepository,
      target,
      compareBranch,
      sourceRemote,
      getHTMLURL(target.endpoint),
      baseBranchName
    )
    return url === null ? false : this._openInBrowser(url)
  }

  public async _updateExistingUpstreamRemote(
    repository: Repository
  ): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)
    await gitStore.updateExistingUpstreamRemote()

    return this._refreshRepository(repository)
  }

  private getIgnoreExistingUpstreamRemoteKey(repository: Repository): string {
    return `repository/${repository.id}/ignoreExistingUpstreamRemote`
  }

  public _ignoreExistingUpstreamRemote(repository: Repository): Promise<void> {
    const key = this.getIgnoreExistingUpstreamRemoteKey(repository)
    setBoolean(key, true)

    return Promise.resolve()
  }

  private getIgnoreExistingUpstreamRemote(
    repository: Repository
  ): Promise<boolean> {
    const key = this.getIgnoreExistingUpstreamRemoteKey(repository)
    return Promise.resolve(getBoolean(key, false))
  }

  private async addUpstreamRemoteIfNeeded(repository: Repository) {
    const gitStore = this.gitStoreCache.get(repository)
    const ignored = await this.getIgnoreExistingUpstreamRemote(repository)
    if (ignored) {
      return
    }

    return gitStore.addUpstreamRemoteIfNeeded()
  }

  private assertForkNetworkRepositoryContext(repository: Repository): void {
    const selected = this.selectedRepository
    if (
      !(selected instanceof Repository) ||
      selected.id !== repository.id ||
      selected.path !== repository.path ||
      getForkNetworkRepositoryIdentity(selected) !==
        getForkNetworkRepositoryIdentity(repository)
    ) {
      throw new ForkBranchCheckoutError('repository-context-changed')
    }
  }

  private getForkNetworkAPI(repository: Repository): API {
    if (!isRepositoryWithGitHubRepository(repository)) {
      throw new ForkBranchCheckoutError('unsupported-repository')
    }
    const account = getAccountForRepository(this.accounts, repository)
    if (
      account === null ||
      account.provider !== 'github' ||
      account.token.length === 0
    ) {
      throw new ForkBranchCheckoutError('sign-in-required')
    }
    return API.fromAccount(account)
  }

  private async wrapForkNetworkRequest<T>(
    request: () => Promise<T>
  ): Promise<T> {
    try {
      return await request()
    } catch (error) {
      if (
        error instanceof ForkBranchCheckoutError ||
        (error instanceof Error && error.name === 'AbortError')
      ) {
        throw error
      }
      throw new ForkBranchCheckoutError('network-or-permission')
    }
  }

  /** Load the first bounded, authenticated fork-network review stage. */
  public async _loadForkNetworkRepositories(
    repository: Repository,
    signal?: AbortSignal
  ): Promise<IForkNetworkCatalog> {
    this.assertForkNetworkRepositoryContext(repository)
    if (!isRepositoryWithGitHubRepository(repository)) {
      throw new ForkBranchCheckoutError('unsupported-repository')
    }
    const root =
      repository.gitHubRepository.parent ?? repository.gitHubRepository
    const page = await this.wrapForkNetworkRequest(() =>
      this.getForkNetworkAPI(repository).fetchForkNetworkRepositories(
        root.owner.login,
        root.name,
        signal
      )
    )
    this.assertForkNetworkRepositoryContext(repository)
    return createForkNetworkCatalog(repository, page)
  }

  /** Load and verify branches only for the exact fork selected in stage one. */
  public async _loadForkNetworkBranches(
    repository: Repository,
    catalog: IForkNetworkCatalog,
    fork: IForkNetworkRepository,
    signal?: AbortSignal
  ): Promise<IForkNetworkBranchCatalog> {
    this.assertForkNetworkRepositoryContext(repository)
    if (
      catalog.repositoryIdentity !==
        getForkNetworkRepositoryIdentity(repository) ||
      !catalog.forks.some(
        candidate =>
          candidate.id === fork.id && candidate.cloneURL === fork.cloneURL
      )
    ) {
      throw new ForkBranchCheckoutError('stale-review')
    }
    const api = this.getForkNetworkAPI(repository)
    const [liveFork, branches] = await this.wrapForkNetworkRequest(() =>
      Promise.all([
        api.fetchForkNetworkRepository(fork.owner, fork.name, signal),
        api.fetchForkNetworkBranches(fork.owner, fork.name, signal),
      ])
    )
    this.assertForkNetworkRepositoryContext(repository)
    return createForkNetworkBranchCatalog(repository, fork, liveFork, branches)
  }

  /** Capture remotes and local-ref absence for the confirmation surface. */
  public async _reviewForkBranchCheckout(
    repository: Repository,
    catalog: IForkNetworkBranchCatalog,
    branch: IForkNetworkBranch,
    localBranchName: string
  ): Promise<IForkBranchCheckoutPlan> {
    this.assertForkNetworkRepositoryContext(repository)
    return reviewForkBranchCheckout(
      repository,
      catalog,
      branch,
      localBranchName
    )
  }

  /** Revalidate GitHub, atomically prepare exact refs, and start checkout. */
  public async _checkoutReviewedForkBranch(
    repository: Repository,
    plan: IForkBranchCheckoutPlan
  ): Promise<IForkBranchCheckoutResult> {
    this.assertForkNetworkRepositoryContext(repository)
    const api = this.getForkNetworkAPI(repository)
    const [liveFork, liveBranch] = await this.wrapForkNetworkRequest(() =>
      Promise.all([
        api.fetchForkNetworkRepository(plan.fork.owner, plan.fork.name),
        api.fetchForkNetworkBranch(
          plan.fork.owner,
          plan.fork.name,
          plan.branch.name
        ),
      ])
    )
    this.assertForkNetworkRepositoryContext(repository)
    assertCheckoutPlanSelection(repository, plan, liveFork, liveBranch)

    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      applyForkBranchCheckoutPlan(repository, plan)
    )
    const gitStore = this.gitStoreCache.get(repository)
    await gitStore.loadBranches()
    const localBranch = gitStore.allBranches.find(
      branch =>
        branch.type === BranchType.Local &&
        branch.name === plan.localBranchName &&
        branch.tip.sha.toLowerCase() === plan.branch.headSha
    )
    if (localBranch === undefined) {
      throw new ForkBranchCheckoutError('git-failed')
    }
    await this._checkoutBranch(repository, localBranch)
    return {
      localBranchName: plan.localBranchName,
      remoteName: plan.remoteName,
      headSha: plan.branch.headSha,
      checkoutStarted: true,
    }
  }

  public async _checkoutPullRequest(
    repository: RepositoryWithGitHubRepository,
    prNumber: number,
    headRepoOwner: string,
    headCloneUrl: string,
    headRefName: string
  ): Promise<void> {
    const prBranch = await this._findPullRequestBranch(
      repository,
      prNumber,
      headRepoOwner,
      headCloneUrl,
      headRefName
    )
    if (prBranch !== undefined) {
      await this._checkoutBranch(repository, prBranch)
      this.statsStore.increment('prBranchCheckouts')
    }
  }

  public async _findPullRequestBranch(
    repository: RepositoryWithGitHubRepository,
    prNumber: number,
    headRepoOwner: string,
    headCloneUrl: string,
    headRefName: string
  ): Promise<Branch | undefined> {
    const gitStore = this.gitStoreCache.get(repository)
    const remotes = await getRemotes(repository)

    // Find an existing remote (regardless if set up by us or outside of
    // Desktop).
    let remote = remotes.find(r => urlMatchesRemote(headCloneUrl, r))

    // If we can't find one we'll create a Desktop fork remote.
    if (remote === undefined) {
      try {
        const forkRemoteName = forkPullRequestRemoteName(headRepoOwner)
        remote = await addRemote(repository, forkRemoteName, headCloneUrl)
      } catch (e) {
        this.emitError(
          new Error(
            `Couldn't find PR branch, adding remote failed: ${e.message}`
          )
        )
        return
      }
    }

    const remoteRef = `${remote.name}/${headRefName}`

    // Start by trying to find a local branch that is tracking the remote ref.
    let existingBranch = gitStore.allBranches.find(
      x => x.type === BranchType.Local && x.upstream === remoteRef
    )

    // If we found one, let's check it out and get out of here, quick
    if (existingBranch !== undefined) {
      return existingBranch
    }

    const findRemoteBranch = (name: string) =>
      gitStore.allBranches.find(
        x => x.type === BranchType.Remote && x.name === name
      )

    // No such luck, let's see if we can at least find the remote branch then
    existingBranch = findRemoteBranch(remoteRef)

    // It's quite possible that the PR was created after our last fetch of the
    // remote so let's fetch it and then try again.
    if (existingBranch === undefined) {
      try {
        await this._fetchRemote(repository, remote, FetchType.UserInitiatedTask)
        existingBranch = findRemoteBranch(remoteRef)
      } catch (e) {
        log.error(`Failed fetching remote ${remote?.name}`, e)
      }
    }

    if (existingBranch === undefined) {
      this.emitError(
        new Error(
          `Couldn't find branch '${headRefName}' in remote '${remote.name}'. ` +
            `A common reason for this is that the PR author has deleted their ` +
            `branch or their forked repository.`
        )
      )
      return
    }

    // For fork remotes we checkout the ref as pr/[123] instead of using the
    // head ref name since many PRs from forks are created from their default
    // branch so we'll have a very high likelihood of a conflicting local branch
    const isForkRemote =
      remote.name !== gitStore.defaultRemote?.name &&
      remote.name !== gitStore.upstreamRemote?.name

    if (isForkRemote) {
      return await this._createBranch(
        repository,
        `pr/${prNumber}`,
        remoteRef,
        false
      )
    }

    return existingBranch
  }

  /**
   * Set whether the user has chosen to hide or show the
   * co-authors field in the commit message component
   */
  public _setShowCoAuthoredBy(
    repository: Repository,
    showCoAuthoredBy: boolean
  ) {
    this.gitStoreCache.get(repository).setShowCoAuthoredBy(showCoAuthoredBy)
    return Promise.resolve()
  }

  /**
   * Update the per-repository co-authors list
   *
   * @param repository Co-author settings are per-repository
   * @param coAuthors  Zero or more authors
   */
  public _setCoAuthors(
    repository: Repository,
    coAuthors: ReadonlyArray<Author>
  ) {
    this.gitStoreCache.get(repository).setCoAuthors(coAuthors)
    return Promise.resolve()
  }

  /**
   * Re-read every setting managed by the active profile from localStorage.
   *
   * Profile history operations restore the allowlisted settings.json snapshot
   * first, then call this method so the running renderer reflects that snapshot
   * immediately without requiring a window reload. Keep this list aligned with
   * profile-settings-registry.ts.
   */
  public async _reloadProfileBackedSettings(): Promise<void> {
    const previousHideWhitespaceInChangesDiff = this.hideWhitespaceInChangesDiff
    const previousHideWhitespaceInHistoryDiff = this.hideWhitespaceInHistoryDiff
    const previousHideWhitespaceInPullRequestDiff =
      this.hideWhitespaceInPullRequestDiff

    this.sidebarWidth = constrain(
      getNumber(sidebarWidthConfigKey, defaultSidebarWidth)
    )
    this.commitSummaryWidth = constrain(
      getNumber(commitSummaryWidthConfigKey, defaultCommitSummaryWidth)
    )
    this.stashedFilesWidth = constrain(
      getNumber(stashedFilesWidthConfigKey, defaultStashedFilesWidth)
    )
    this.pullRequestFileListWidth = constrain(
      getNumber(pullRequestFileListConfigKey, defaultPullRequestFileListWidth)
    )
    this.branchDropdownWidth = constrain(
      getNumber(branchDropdownWidthConfigKey, defaultBranchDropdownWidth)
    )
    this.worktreeDropdownWidth = constrain(
      getNumber(worktreeDropdownWidthConfigKey, defaultWorktreeDropdownWidth)
    )
    this.pushPullButtonWidth = constrain(
      getNumber(pushPullButtonWidthConfigKey, defaultPushPullButtonWidth)
    )
    this.updateResizableConstraints()
    this.updatePullRequestResizableConstraints()

    this.askToMoveToApplicationsFolderSetting = getBoolean(
      askToMoveToApplicationsFolderKey,
      askToMoveToApplicationsFolderDefault
    )
    this.askForConfirmationOnRepositoryRemoval = getBoolean(
      confirmRepoRemovalKey,
      confirmRepoRemovalDefault
    )
    this.showCommitLengthWarning = getBoolean(
      showCommitLengthWarningKey,
      showCommitLengthWarningDefault
    )
    this.confirmDiscardChanges = getBoolean(
      confirmDiscardChangesKey,
      confirmDiscardChangesDefault
    )
    this.confirmDiscardChangesPermanently = getBoolean(
      confirmDiscardChangesPermanentlyKey,
      confirmDiscardChangesPermanentlyDefault
    )
    this.confirmDiscardStash = getBoolean(
      confirmDiscardStashKey,
      confirmDiscardStashDefault
    )
    this.confirmCheckoutCommit = getBoolean(
      confirmCheckoutCommitKey,
      confirmCheckoutCommitDefault
    )
    this.askForConfirmationOnForcePush = getBoolean(
      confirmForcePushKey,
      askForConfirmationOnForcePushDefault
    )
    this.confirmUndoCommit = getBoolean(
      confirmUndoCommitKey,
      confirmUndoCommitDefault
    )
    this.confirmCommitFilteredChanges = getBoolean(
      confirmCommitFilteredChangesKey,
      confirmCommitFilteredChangesDefault
    )
    this.confirmCommitMessageOverride = getBoolean(
      confirmCommitMessageOverrideKey,
      confirmCommitMessageOverrideDefault
    )
    this.confirmWorktreeRemoval = getBoolean(
      confirmWorktreeRemovalKey,
      confirmWorktreeRemovalDefault
    )
    this.autoSwitchAccountToRepositoryOwner = getBoolean(
      autoSwitchAccountToRepositoryOwnerKey,
      autoSwitchAccountToRepositoryOwnerDefault
    )
    this.errorPresentationStyle = getErrorPresentationStyle()

    const imageDiffTypeValue = localStorage.getItem(imageDiffTypeKey)
    this.imageDiffType =
      imageDiffTypeValue === null
        ? imageDiffTypeDefault
        : parseInt(imageDiffTypeValue)
    this.hideWhitespaceInChangesDiff = getBoolean(
      hideWhitespaceInChangesDiffKey,
      false
    )
    this.hideWhitespaceInHistoryDiff = getBoolean(
      hideWhitespaceInHistoryDiffKey,
      false
    )
    this.hideWhitespaceInPullRequestDiff = getBoolean(
      hideWhitespaceInPullRequestDiffKey,
      false
    )
    this.commitSpellcheckEnabled = getBoolean(
      commitSpellcheckEnabledKey,
      commitSpellcheckEnabledDefault
    )
    this.showSideBySideDiff = getShowSideBySideDiff()

    this.selectedTheme = getPersistedThemeName()
    setPersistedTheme(this.selectedTheme)
    this.currentTheme = await getCurrentlyAppliedTheme()
    const elementAppearanceState = this.elementAppearanceCoordinator?.getState()
    this.appearanceCustomization =
      elementAppearanceState?.initialized === true
        ? elementAppearanceState.appearance
        : getAppearanceCustomization()
    this.scheduledBaseAppearanceCustomization = this.appearanceCustomization
    await this.scheduledSettingsRuntime.reloadFromStorage()
    this.selectedTabSize = getNumber(tabSizeKey, tabSizeDefault)
    this.zoomBaseFactor = clampZoom(getFloatNumber(zoomFactorKey, 1))
    this.autoFitZoomEnabled = getBoolean(autoFitZoomEnabledKey, true)
    this.recomputeAutoFit()
    this.showRecentRepositories = getBoolean(showRecentRepositoriesKey) ?? true
    this.showBranchNameInRepoList =
      getEnum(showBranchNameInRepoListKey, ShowBranchNameInRepoListSetting) ??
      defaultShowBranchNameInRepoListSetting
    this.branchSortOrder =
      getEnum(branchSortOrderKey, BranchSortOrder) ?? DefaultBranchSortOrder
    this.preferAbsoluteDates = getPreferAbsoluteDates()

    const repositoryIndicatorsEnabled =
      getBoolean(repositoryIndicatorsEnabledKey) ?? true
    if (repositoryIndicatorsEnabled !== this.repositoryIndicatorsEnabled) {
      this.repositoryIndicatorsEnabled = repositoryIndicatorsEnabled
      if (repositoryIndicatorsEnabled) {
        this.repositoryIndicatorUpdater.start()
      } else {
        this.repositoryIndicatorUpdater.stop()
      }
    }

    this.pullRequestSuggestedNextAction =
      getEnum(
        pullRequestSuggestedNextActionKey,
        PullRequestSuggestedNextAction
      ) ?? defaultPullRequestSuggestedNextAction
    this.underlineLinks = getBoolean(underlineLinksKey, underlineLinksDefault)
    this.showDiffCheckMarks = getBoolean(
      showDiffCheckMarksKey,
      showDiffCheckMarksDefault
    )

    const repository = this.selectedRepository
    if (repository instanceof Repository) {
      const state = this.repositoryStateCache.get(repository)
      const refreshes = new Array<Promise<unknown>>()

      if (
        previousHideWhitespaceInChangesDiff !== this.hideWhitespaceInChangesDiff
      ) {
        refreshes.push(
          this.refreshChangesSection(repository, {
            includingStatus: true,
            clearPartialState: true,
          })
        )
      }

      if (
        previousHideWhitespaceInHistoryDiff !== this.hideWhitespaceInHistoryDiff
      ) {
        const file = state.commitSelection.file
        refreshes.push(
          file === null
            ? this.updateChangesWorkingDirectoryDiff(repository)
            : this._changeFileSelection(repository, file)
        )
      }

      if (
        previousHideWhitespaceInPullRequestDiff !==
        this.hideWhitespaceInPullRequestDiff
      ) {
        const file = state.pullRequestState?.commitSelection?.file ?? null
        if (file !== null) {
          refreshes.push(
            Promise.resolve(
              this._changePullRequestFileSelection(repository, file)
            )
          )
        }
      }

      await Promise.all(
        refreshes.map(refresh =>
          refresh.catch(error =>
            log.error('Failed to refresh a restored profile diff', error)
          )
        )
      )
    }

    this.emitUpdate()
  }

  /**
   * Set the application-wide theme
   */
  public _setSelectedTheme(theme: ApplicationTheme) {
    setPersistedTheme(theme)
    this.selectedTheme = theme
    this.applyScheduledSettingsValue(this.scheduledSettingsValue)

    return Promise.resolve()
  }

  /**
   * Keep the user's stored appearance underneath a live schedule overlay.
   * Settings controls receive the effective appearance, so blindly persisting
   * that object would turn a temporary scheduled accent or language into the
   * user's permanent profile when they edit an unrelated property.
   */
  private getBaseAppearanceAfterUserChange(
    customization: IAppearanceCustomization
  ): IAppearanceCustomization {
    const next = { ...customization } as Record<string, unknown>
    const base = {
      ...this.scheduledBaseAppearanceCustomization,
    } as Record<string, unknown>
    const scheduledAppearance = this.scheduledSettingsValue?.appearance ?? {}

    for (const key of Object.keys(scheduledAppearance)) {
      if (
        JSON.stringify(next[key]) ===
        JSON.stringify(
          this.appearanceCustomization[key as keyof IAppearanceCustomization]
        )
      ) {
        next[key] = base[key]
      }
    }

    if (
      this.scheduledSettingsValue?.languageMode !== undefined &&
      customization.languageMode === this.appearanceCustomization.languageMode
    ) {
      next.languageMode = this.scheduledBaseAppearanceCustomization.languageMode
    }

    return normalizeAppearanceCustomization(next)
  }

  /** Set the application-wide appearance customization. */
  public async _setAppearanceCustomization(
    customization: IAppearanceCustomization
  ): Promise<void> {
    const baseCustomization =
      this.getBaseAppearanceAfterUserChange(customization)
    if (this.elementAppearanceCoordinator === undefined) {
      this.scheduledBaseAppearanceCustomization =
        setAppearanceCustomization(baseCustomization)
      this.applyScheduledSettingsValue(this.scheduledSettingsValue)
      return
    }

    const version = ++this.appearanceCustomizationMutationVersion
    this.scheduledBaseAppearanceCustomization = baseCustomization
    this.applyScheduledSettingsValue(this.scheduledSettingsValue)

    try {
      const persisted =
        await this.elementAppearanceCoordinator.setAppearanceProjection(
          this.scheduledBaseAppearanceCustomization
        )
      if (version === this.appearanceCustomizationMutationVersion) {
        this.scheduledBaseAppearanceCustomization = persisted
        this.applyScheduledSettingsValue(this.scheduledSettingsValue)
      }
    } catch (error) {
      if (version === this.appearanceCustomizationMutationVersion) {
        const state = this.elementAppearanceCoordinator.getState()
        this.scheduledBaseAppearanceCustomization = state.appearance
        this.applyScheduledSettingsValue(this.scheduledSettingsValue)
      }
      const appearanceError =
        error instanceof Error ? error : new Error(String(error))
      this.emitError(appearanceError)
      throw appearanceError
    }
  }

  /** Persist the local-time schedule and refresh its external sources. */
  public _setScheduledSettings(settings: IScheduledSettingsConfig) {
    this.scheduledSettingsRuntime.setConfig(settings)
    this.emitUpdate()
    return Promise.resolve()
  }

  public stopScheduledSettingsRuntime() {
    this.scheduledSettingsRuntime.stop()
  }

  /** Persist appearance overrides in a repository's local Git config. */
  public async _setRepositoryAppearanceOverrides(
    repository: Repository,
    overrides: IRepositoryAppearanceOverrides
  ): Promise<void> {
    const normalized = await this.withTemporaryRepositoryMutationGuard(
      repository,
      () => setRepositoryAppearanceOverrides(repository, overrides)
    )
    if (this.selectedRepository === repository) {
      this.repositoryAppearanceOverrides = normalized
      this.emitUpdate()
    }
  }

  /**
   * Set the application-wide tab indentation
   */
  public _setSelectedTabSize(tabSize: number) {
    if (!isNaN(tabSize)) {
      this.selectedTabSize = tabSize
      setNumber(tabSizeKey, tabSize)
      this.emitUpdate()
    }

    return Promise.resolve()
  }

  public async _resolveCurrentEditor() {
    const requestedEditor = this.selectedExternalEditor
    const generation = ++this.externalEditorResolutionGeneration
    const match = await findEditorOrDefault(requestedEditor)
    if (
      generation !== this.externalEditorResolutionGeneration ||
      requestedEditor !== this.selectedExternalEditor
    ) {
      return
    }
    const resolvedExternalEditor = match != null ? match.editor : null
    if (this.resolvedExternalEditor !== resolvedExternalEditor) {
      this.resolvedExternalEditor = resolvedExternalEditor

      // Make sure we let the tutorial assessor know that we have a new editor
      // in case it's stuck waiting for one to be selected.
      if (this.currentOnboardingTutorialStep === TutorialStep.PickEditor) {
        if (this.selectedRepository instanceof Repository) {
          this.updateCurrentTutorialStep(this.selectedRepository)
        }
      }

      this.emitUpdate()
    }
  }

  public getResolvedExternalEditor = () => {
    return this.resolvedExternalEditor
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _updateManualConflictResolution(
    repository: Repository,
    path: string,
    manualResolution: ManualConflictResolution | null
  ) {
    this.repositoryStateCache.updateChangesState(repository, state => {
      const { conflictState } = state

      if (conflictState === null) {
        // not currently in a conflict, whatever
        return { conflictState }
      }

      const updatedManualResolutions = new Map(conflictState.manualResolutions)

      if (manualResolution !== null) {
        updatedManualResolutions.set(path, manualResolution)
      } else {
        updatedManualResolutions.delete(path)
      }

      return {
        conflictState: {
          ...conflictState,
          manualResolutions: updatedManualResolutions,
        },
      }
    })

    this.updateMultiCommitOperationStateAfterManualResolution(repository)

    this.emitUpdate()
  }

  /**
   * Updates the multi commit operation conflict step state as the manual
   * resolutions have been changed.
   */
  private updateMultiCommitOperationStateAfterManualResolution(
    repository: Repository
  ): void {
    const currentState = this.repositoryStateCache.get(repository)

    const { changesState, multiCommitOperationState } = currentState

    if (
      changesState.conflictState === null ||
      multiCommitOperationState === null ||
      (multiCommitOperationState.step.kind !==
        MultiCommitOperationStepKind.ShowConflicts &&
        multiCommitOperationState.step.kind !==
          MultiCommitOperationStepKind.ShowCopilotConflicts)
    ) {
      return
    }
    const { step } = multiCommitOperationState

    const { manualResolutions } = changesState.conflictState
    const conflictState = { ...step.conflictState, manualResolutions }
    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        step: { ...step, conflictState },
      })
    )
  }

  private async createStashEntryForBranch(
    repository: Repository,
    branch: Branch
  ) {
    const gitStore = this.gitStoreCache.get(repository)

    const createdStash = await gitStore.performFailableOperation(() =>
      this.createStashEntry(repository, branch)
    )

    return createdStash === true
  }

  private async createStashEntry(repository: Repository, branch: Branch) {
    const { changesState } = this.repositoryStateCache.get(repository)
    const { workingDirectory } = changesState
    const untrackedFiles = getUntrackedFiles(workingDirectory)

    return this.withTemporaryRepositoryMutationGuard(repository, () =>
      createDesktopStashEntry(repository, branch, untrackedFiles, null)
    )
  }

  private async createSelectedFilesStash(
    repository: Repository,
    branch: Branch,
    files: ReadonlyArray<WorkingDirectoryFileChange>
  ): Promise<boolean> {
    // Git stash includes staged changes even when pathspecs are present. Reset
    // the index first, then refresh so deleted paths and untracked files are
    // represented accurately before passing an explicit pathspec.
    await this.withTemporaryRepositoryMutationGuard(repository, () =>
      unstageAll(repository)
    )
    await this._loadStatus(repository)

    if (!this.isTemporaryRepositoryActive(repository)) {
      return false
    }
    const { workingDirectory } =
      this.repositoryStateCache.get(repository).changesState
    const selectedPaths = files.map(file => file.path)
    return this.withTemporaryRepositoryMutationGuard(repository, () =>
      createDesktopStashEntry(
        repository,
        branch,
        getUntrackedFiles(workingDirectory),
        selectedPaths
      )
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _popStashEntry(
    repository: Repository,
    stashEntry: IStashEntry,
    signal?: AbortSignal
  ) {
    try {
      await this.withTemporaryRepositoryMutationGuard(repository, () =>
        popStashEntry(repository, stashEntry.stashSha, signal)
      )
      log.info(
        `[AppStore. _popStashEntry] popped stash with commit id ${stashEntry.stashSha}`
      )
      this.statsStore.increment('stashRestoreCount')
    } finally {
      // A failed apply may have left conflicts to resolve. Always refresh the
      // exact repository while retaining the stash as recovery material.
      await this._refreshRepository(repository)
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _dropStashEntry(
    repository: Repository,
    stashEntry: IStashEntry
  ) {
    const gitStore = this.gitStoreCache.get(repository)
    await gitStore.performFailableOperation(() => {
      return this.withTemporaryRepositoryMutationGuard(repository, () =>
        clearReviewedDesktopStashes(repository, [stashEntry.stashSha]).then(
          () => undefined
        )
      )
    })
    log.info(
      `[AppStore. _dropStashEntry] dropped stash with commit id ${stashEntry.stashSha}`
    )

    this.statsStore.increment('stashDiscardCount')
    await gitStore.loadStashEntries()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _setStashedFilesWidth(width: number): Promise<void> {
    this.stashedFilesWidth = { ...this.stashedFilesWidth, value: width }
    setNumber(stashedFilesWidthConfigKey, width)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _resetStashedFilesWidth(): Promise<void> {
    this.stashedFilesWidth = {
      ...this.stashedFilesWidth,
      value: defaultStashedFilesWidth,
    }
    localStorage.removeItem(stashedFilesWidthConfigKey)
    this.updateResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public async _testPruneBranches() {
    if (this.currentBranchPruner === null) {
      return
    }

    await this.currentBranchPruner.testPrune()
  }

  public async _showCreateForkDialog(
    repository: RepositoryWithGitHubRepository
  ) {
    const eligibility = getForkRepositoryEligibility(this.accounts, repository)
    if (!eligibility.canFork) {
      log.warn(
        `Create fork dialog suppressed because the repository is not eligible: ${eligibility.reason}`
      )
      return
    }
    await this._showPopup({
      type: PopupType.CreateFork,
      repository: eligibility.repository,
      account: eligibility.account,
    })
  }

  /**
   * Converts a local repository to use the given fork
   * as its default remote and associated `GitHubRepository`.
   */
  public async _convertRepositoryToFork(
    repository: RepositoryWithGitHubRepository,
    fork: IAPIFullRepository
  ): Promise<Repository> {
    const gitStore = this.gitStoreCache.get(repository)
    const defaultRemoteName = gitStore.defaultRemote?.name
    const remoteUrl = gitStore.defaultRemote?.url
    const { endpoint } = repository.gitHubRepository

    // make sure there is a default remote (there should be)
    if (defaultRemoteName !== undefined && remoteUrl !== undefined) {
      // update default remote
      if (await gitStore.setRemoteURL(defaultRemoteName, fork.clone_url)) {
        await gitStore.ensureUpstreamRemoteURL(remoteUrl)
        // update associated github repo
        return this.repositoriesStore.setGitHubRepository(
          repository,
          await this.repositoriesStore.upsertGitHubRepository(endpoint, fork)
        )
      }
    }
    return repository
  }

  /**
   * Create a tutorial repository using the given account. The account
   * determines which host (i.e. GitHub.com or a GHES instance) that
   * the tutorial repository should be created on.
   *
   * @param account The account (and thereby the GitHub host) under
   *                which the repository is to be created created
   */
  public async _createTutorialRepository(account: Account) {
    try {
      await this.statsStore.recordTutorialStarted()

      const name = 'desktop-tutorial'
      const path = Path.resolve(await getDefaultDir(), name)

      const apiRepository = await createTutorialRepository(
        account,
        name,
        path,
        (title, value, description) => {
          if (
            this.popupManager.currentPopup?.type ===
            PopupType.CreateTutorialRepository
          ) {
            this.popupManager.updatePopup({
              ...this.popupManager.currentPopup,
              progress: { kind: 'generic', title, value, description },
            })
            this.emitUpdate()
          }
        }
      )

      await this._addTutorialRepository(path, account.endpoint, apiRepository)
      await this.statsStore.recordTutorialRepoCreated()
    } catch (err) {
      sendNonFatalException('tutorialRepoCreation', err)

      if (err instanceof GitError) {
        this.emitError(err)
      } else {
        this.emitError(
          new Error(
            `Failed creating the tutorial repository.\n\n${err.message}`
          )
        )
      }
    } finally {
      this._closePopup(PopupType.CreateTutorialRepository)
    }
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _initializeCherryPickProgress(
    repository: Repository,
    commits: ReadonlyArray<CommitOneLine>
  ) {
    // This shouldn't happen... but in case throw error.
    const lastCommit = forceUnwrap(
      'Unable to initialize cherry-pick progress. No commits provided.',
      commits.at(-1)
    )

    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        progress: {
          kind: 'multiCommitOperation',
          value: 0,
          position: 1,
          totalCommitCount: commits.length,
          currentCommitSummary: lastCommit.summary,
        },
      })
    )

    this.emitUpdate()
  }

  private getMultiCommitOperationProgressCallBack(repository: Repository) {
    return (progress: IMultiCommitOperationProgress) => {
      if (!this.isTemporaryRepositoryActive(repository)) {
        return
      }
      this.repositoryStateCache.updateMultiCommitOperationState(
        repository,
        () => ({
          progress,
        })
      )
      this.emitUpdate()
    }
  }

  /**
   * Multi selection on the commit list can give an order of 1, 5, 3 if that is
   * how the user selected them. However, we want to main chronological ordering
   * of the commits to reduce the chance of conflicts during interact rebasing.
   * Thus, assuming 1 is the first commit made by the user and 5 is the last. We
   * want the order to be, 1, 3, 5.
   */
  private orderCommitsByHistory(
    repository: Repository,
    commits: ReadonlyArray<CommitOneLine>
  ) {
    const { compareState } = this.repositoryStateCache.get(repository)
    const { commitSHAs } = compareState
    const commitIndexBySha = new Map(commitSHAs.map((sha, i) => [sha, i]))

    return commits.toSorted((a, b) =>
      compare(commitIndexBySha.get(b.sha), commitIndexBySha.get(a.sha))
    )
  }

  /**
   * Multi selection on the commit list can give an order of 1, 5, 3 if that is
   * how the user selected them. However, sometimes we want them in
   * chronological ordering of the commits such as when get a range files
   * changed. Thus, assuming 1 is the first commit made by the user and 5 is the
   * last. We want the order to be, 1, 3, 5.
   */
  private orderShasByHistory(
    repository: Repository,
    commits: ReadonlyArray<string>
  ) {
    const { compareState } = this.repositoryStateCache.get(repository)
    const { commitSHAs } = compareState
    const commitIndexBySha = new Map(commitSHAs.map((sha, i) => [sha, i]))

    return commits.toSorted((a, b) =>
      compare(commitIndexBySha.get(b), commitIndexBySha.get(a))
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _cherryPick(
    repository: Repository,
    commits: ReadonlyArray<CommitOneLine>
  ): Promise<CherryPickResult> {
    if (commits.length === 0) {
      log.error('[_cherryPick] - Unable to cherry-pick. No commits provided.')
      return CherryPickResult.UnableToStart
    }

    const orderedCommits = this.orderCommitsByHistory(repository, commits)

    await this._refreshRepository(repository)
    if (!this.isTemporaryRepositoryActive(repository)) {
      return CherryPickResult.UnableToStart
    }

    const progressCallback =
      this.getMultiCommitOperationProgressCallBack(repository)
    const gitStore = this.gitStoreCache.get(repository)
    const result = await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        cherryPick(repository, orderedCommits, progressCallback)
      )
    )

    return result || CherryPickResult.Error
  }

  /**
   * Checks for uncommitted changes
   *
   * If uncommitted changes exist, ask user to stash, retry provided retry
   * action and return true.
   *
   * If no uncommitted changes, return false.
   *
   * This shouldn't be called directly. See `Dispatcher`.
   */
  public _checkForUncommittedChanges(
    repository: Repository,
    retryAction: RetryAction
  ): boolean {
    const { changesState } = this.repositoryStateCache.get(repository)
    const hasChanges = changesState.workingDirectory.files.length > 0
    if (!hasChanges) {
      return false
    }

    this._showPopup({
      type: PopupType.LocalChangesOverwritten,
      repository,
      retryAction,
      files: changesState.workingDirectory.files.map(f => f.path),
    })

    return true
  }

  /**
   * Attempts to checkout target branch and return it's name after checkout.
   * This is useful if you want the local name when checking out a potentially
   * remote branch during an operation.
   *
   * Note: This does not do any existing changes checking like _checkout does.
   *
   * This shouldn't be called directly. See `Dispatcher`.
   */
  public async _checkoutBranchReturnName(
    repository: Repository,
    targetBranch: Branch
  ): Promise<string | undefined> {
    const gitStore = this.gitStoreCache.get(repository)

    const checkoutSuccessful = await this.withRefreshedGitHubRepository(
      repository,
      repository => {
        return gitStore.performFailableOperation(() =>
          this.withTemporaryRepositoryMutationGuard(repository, () =>
            checkoutBranch(repository, targetBranch, gitStore.currentRemote)
          )
        )
      }
    )

    if (checkoutSuccessful !== true) {
      return
    }

    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const status = await gitStore.loadStatus()
    return status?.currentBranch
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _abortCherryPick(
    repository: Repository,
    sourceBranch: Branch | null
  ): Promise<void> {
    const gitStore = this.gitStoreCache.get(repository)

    await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        abortCherryPick(repository)
      )
    )

    await this.checkoutBranchIfNotNull(repository, sourceBranch)
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _setCherryPickBranchCreated(
    repository: Repository,
    branchCreated: boolean
  ): void {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return
    }
    const { multiCommitOperationState: opState } =
      this.repositoryStateCache.get(repository)

    if (
      opState === null ||
      opState.operationDetail.kind !== MultiCommitOperationKind.CherryPick
    ) {
      log.error(
        '[setCherryPickBranchCreated] - Not in cherry-pick operation state'
      )
      return
    }

    // An update is not emitted here because there is no need
    // to trigger a re-render at this point. (storing for later)
    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        operationDetail: { ...opState.operationDetail, branchCreated },
      })
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _continueCherryPick(
    repository: Repository,
    files: ReadonlyArray<WorkingDirectoryFileChange>,
    manualResolutions: ReadonlyMap<string, ManualConflictResolution>
  ): Promise<CherryPickResult> {
    const progressCallback =
      this.getMultiCommitOperationProgressCallBack(repository)

    const gitStore = this.gitStoreCache.get(repository)
    const result = await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        continueCherryPick(
          repository,
          files,
          manualResolutions,
          progressCallback
        )
      )
    )

    return result || CherryPickResult.Error
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setCherryPickProgressFromState(repository: Repository) {
    const snapshot = await getCherryPickSnapshot(repository)
    if (snapshot === null || !this.isTemporaryRepositoryActive(repository)) {
      return
    }

    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        progress: snapshot.progress,
      })
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _clearCherryPickingHead(
    repository: Repository,
    sourceBranch: Branch | null
  ): Promise<void> {
    if (!isCherryPickHeadFound(repository)) {
      return
    }

    const gitStore = this.gitStoreCache.get(repository)
    await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        abortCherryPick(repository)
      )
    )

    await this.checkoutBranchIfNotNull(repository, sourceBranch)

    return this._refreshRepository(repository)
  }

  private async checkoutBranchIfNotNull(
    repository: Repository,
    sourceBranch: Branch | null
  ) {
    if (sourceBranch === null) {
      return
    }

    const gitStore = this.gitStoreCache.get(repository)
    await this.withRefreshedGitHubRepository(repository, async repository => {
      await gitStore.performFailableOperation(() =>
        this.withTemporaryRepositoryMutationGuard(repository, () =>
          checkoutBranch(repository, sourceBranch, gitStore.currentRemote)
        )
      )
    })
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setDragElement(dragElement: DragElement | null): Promise<void> {
    this.currentDragElement = dragElement
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _getBranchAheadBehind(
    repository: Repository,
    branch: Branch
  ): Promise<IAheadBehind | null> {
    return getBranchAheadBehind(repository, branch)
  }

  public _setLastThankYou(lastThankYou: ILastThankYou) {
    // don't update if same length and same version (assumption
    // is that update will be either adding a user or updating version)
    const sameVersion =
      this.lastThankYou !== undefined &&
      this.lastThankYou.version === lastThankYou.version

    const sameNumCheckedUsers =
      this.lastThankYou !== undefined &&
      this.lastThankYou.checkedUsers.length === lastThankYou.checkedUsers.length

    if (sameVersion && sameNumCheckedUsers) {
      return
    }

    setObject(lastThankYouKey, lastThankYou)
    this.lastThankYou = lastThankYou

    this.emitUpdate()
  }

  public _setUseCustomEditor(useCustomEditor: boolean) {
    setBoolean(useCustomEditorKey, useCustomEditor)
    this.useCustomEditor = useCustomEditor
    this.emitUpdate()
  }

  public _setCustomEditor(customEditor: ICustomIntegration) {
    setObject(customEditorKey, customEditor)
    this.customEditor = customEditor
    this.emitUpdate()
  }

  public _setUseCustomShell(useCustomShell: boolean) {
    setBoolean(useCustomShellKey, useCustomShell)
    this.useCustomShell = useCustomShell
    this.emitUpdate()
  }

  public _setCustomShell(customShell: ICustomIntegration) {
    setObject(customShellKey, customShell)
    this.customShell = customShell
    this.emitUpdate()
  }

  public _setBranchPresetScript(branchPresetScript: ICustomIntegration) {
    setObject(branchPresetScriptKey, branchPresetScript)
    this.branchPresetScript = branchPresetScript
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _reorderCommits(
    repository: Repository,
    commitsToReorder: ReadonlyArray<Commit>,
    beforeCommit: Commit | null,
    lastRetainedCommitRef: string | null
  ): Promise<RebaseResult> {
    if (commitsToReorder.length === 0) {
      log.error('[_reorder] - Unable to reorder. No commits provided.')
      return RebaseResult.Error
    }

    const progressCallback =
      this.getMultiCommitOperationProgressCallBack(repository)
    const gitStore = this.gitStoreCache.get(repository)
    const result = await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        reorder(
          repository,
          commitsToReorder,
          beforeCommit,
          lastRetainedCommitRef,
          progressCallback
        )
      )
    )

    return result || RebaseResult.Error
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _squash(
    repository: Repository,
    toSquash: ReadonlyArray<Commit>,
    squashOnto: Commit,
    lastRetainedCommitRef: string | null,
    commitContext: ICommitContext
  ): Promise<RebaseResult> {
    if (toSquash.length === 0) {
      log.error('[_squash] - Unable to squash. No commits provided.')
      return RebaseResult.Error
    }

    const progressCallback =
      this.getMultiCommitOperationProgressCallBack(repository)
    const commitMessage = await formatCommitMessage(repository, commitContext)
    if (!this.isTemporaryRepositoryActive(repository)) {
      return RebaseResult.Error
    }
    const gitStore = this.gitStoreCache.get(repository)
    const result = await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        squash(
          repository,
          toSquash,
          squashOnto,
          lastRetainedCommitRef,
          commitMessage,
          progressCallback
        )
      )
    )

    return result || RebaseResult.Error
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _undoMultiCommitOperation(
    mcos: IMultiCommitOperationState,
    repository: Repository,
    commitsCount: number
  ): Promise<boolean> {
    if (!this.isTemporaryRepositoryActive(repository)) {
      return false
    }
    const {
      branchesState,
      multiCommitOperationUndoState,
      changesState: { workingDirectory },
    } = this.repositoryStateCache.get(repository)
    const { operationDetail } = mcos
    const { kind } = operationDetail

    if (multiCommitOperationUndoState === null) {
      log.error(
        `[_undoMultiCommitOperation] - Could not undo ${kind}. There is no undo info available.`
      )
      return false
    }

    const { undoSha, branchName } = multiCommitOperationUndoState

    if (workingDirectory.files.length > 0) {
      log.error(
        `[_undoMultiCommitOperation] - Could not undo ${kind}. This would delete the local changes that exist on the branch.`
      )
      return false
    }

    const { tip } = branchesState
    if (tip.kind !== TipState.Valid || tip.branch.name !== branchName) {
      log.error(
        `[_undoMultiCommitOperation] - Could not undo ${kind}.  User no longer on branch the ${kind} occurred on.`
      )
      return false
    }

    if (undoSha === null) {
      log.error('[_undoMultiCommitOperation] - Could not determine undo sha')
      return false
    }

    // If a new branch is created as part of the cherry-pick,
    // We just want to delete it, no need to reset it.
    if (
      operationDetail.kind === MultiCommitOperationKind.CherryPick &&
      operationDetail.branchCreated
    ) {
      this._deleteBranch(
        repository,
        tip.branch,
        false,
        operationDetail.sourceBranch
      )
      return true
    }

    const gitStore = this.gitStoreCache.get(repository)
    const result = await gitStore.performFailableOperation(() =>
      this.withTemporaryRepositoryMutationGuard(repository, () =>
        reset(repository, GitResetMode.Hard, undoSha)
      )
    )

    if (result !== true || !this.isTemporaryRepositoryActive(repository)) {
      return false
    }

    let banner: Banner

    switch (kind) {
      case MultiCommitOperationKind.Squash:
        banner = {
          type: BannerType.SquashUndone,
          commitsCount,
        }
        break
      case MultiCommitOperationKind.Reorder:
        banner = {
          type: BannerType.ReorderUndone,
          commitsCount,
        }
        break
      case MultiCommitOperationKind.CherryPick:
        const sourceBranch =
          operationDetail.kind === MultiCommitOperationKind.CherryPick
            ? operationDetail.sourceBranch
            : null
        await this.checkoutBranchIfNotNull(repository, sourceBranch)
        if (!this.isTemporaryRepositoryActive(repository)) {
          return false
        }
        banner = {
          type: BannerType.CherryPickUndone,
          targetBranchName: branchName,
          countCherryPicked: commitsCount,
        }
        break
      case MultiCommitOperationKind.Rebase:
      case MultiCommitOperationKind.Merge:
        throw new Error(
          `Unexpected multi commit operation kind to undo ${kind}`
        )
      default:
        assertNever(kind, `Unsupported multi operation kind to undo ${kind}`)
    }

    this._setBanner(banner)

    await this._loadStatus(repository)

    if (!this.isTemporaryRepositoryActive(repository)) {
      return false
    }
    const stateAfter = this.repositoryStateCache.get(repository)
    // Cherry-pick doesn't require a force push but squash and reorder may. (rebase, merge not supported)
    if (
      stateAfter.branchesState.tip.kind === TipState.Valid &&
      kind !== MultiCommitOperationKind.CherryPick
    ) {
      this._addBranchToForcePushList(
        repository,
        stateAfter.branchesState.tip,
        tip.branch.tip.sha
      )
    }

    await this._refreshRepository(repository)

    return true
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _addBranchToForcePushList = (
    repository: Repository,
    tipWithBranch: IValidBranch,
    beforeChangeSha: string
  ) => {
    // if the commit id of the branch is unchanged, it can be excluded from
    // this list
    if (tipWithBranch.branch.tip.sha === beforeChangeSha) {
      return
    }

    const currentState = this.repositoryStateCache.get(repository)
    const { forcePushBranches } = currentState.branchesState

    const updatedMap = new Map<string, string>(forcePushBranches)
    updatedMap.set(
      tipWithBranch.branch.nameWithoutRemote,
      tipWithBranch.branch.tip.sha
    )

    this.repositoryStateCache.updateBranchesState(repository, () => ({
      forcePushBranches: updatedMap,
    }))
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _setMultiCommitOperationUndoState(
    repository: Repository,
    tip: IValidBranch
  ): void {
    // An update is not emitted here because there is no need
    // to trigger a re-render at this point. (storing for later)
    this.repositoryStateCache.updateMultiCommitOperationUndoState(
      repository,
      () => ({
        undoSha: getTipSha(tip),
        branchName: tip.branch.name,
      })
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _handleConflictsDetectedOnError(
    repository: Repository,
    currentBranch: string,
    theirBranch: string
  ): Promise<void> {
    const { multiCommitOperationState } =
      this.repositoryStateCache.get(repository)

    if (multiCommitOperationState === null) {
      const gitStore = this.gitStoreCache.get(repository)

      const targetBranch = gitStore.allBranches.find(
        branch => branch.name === currentBranch
      )

      if (targetBranch === undefined) {
        return
      }

      const sourceBranch = gitStore.allBranches.find(
        branch => branch.name === theirBranch
      )

      this._initializeMultiCommitOperation(
        repository,
        {
          kind: MultiCommitOperationKind.Merge,
          isSquash: false,
          sourceBranch: sourceBranch ?? null,
        },
        targetBranch,
        [],
        targetBranch.tip.sha
      )
    }

    this._setMultiCommitOperationStep(repository, {
      kind: MultiCommitOperationStepKind.ShowConflicts,
      conflictState: {
        kind: 'multiCommitOperation',
        manualResolutions: new Map<string, ManualConflictResolution>(),
        ourBranch: currentBranch,
        theirBranch,
      },
    })

    return this._showPopup({
      type: PopupType.MultiCommitOperation,
      repository,
    })
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public async _setMultiCommitOperationStep(
    repository: Repository,
    step: MultiCommitOperationStep
  ): Promise<void> {
    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        step,
      })
    )

    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _setMultiCommitOperationStepWithCopilotResolution(
    repository: Repository,
    step: MultiCommitOperationStep,
    useCopilotConflictResolution: boolean
  ): void {
    if (!useCopilotConflictResolution) {
      this.statsStore.increment('copilotConflictResolutionSwitchToManualCount')
    }

    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        step,
        useCopilotConflictResolution,
      })
    )

    this.emitUpdate()
  }

  public _setMultiCommitOperationTargetBranch(
    repository: Repository,
    targetBranch: Branch
  ): void {
    this.repositoryStateCache.updateMultiCommitOperationState(
      repository,
      () => ({
        targetBranch,
      })
    )
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _endMultiCommitOperation(repository: Repository): void {
    this.repositoryStateCache.clearMultiCommitOperationState(repository)
    this.emitUpdate()
  }

  /** This shouldn't be called directly. See `Dispatcher`. */
  public _initializeMultiCommitOperation(
    repository: Repository,
    operationDetail: MultiCommitOperationDetail,
    targetBranch: Branch | null,
    commits: ReadonlyArray<Commit | CommitOneLine>,
    originalBranchTip: string | null,
    emitUpdate: boolean = true
  ): void {
    this.repositoryStateCache.initializeMultiCommitOperationState(repository, {
      step: {
        kind: MultiCommitOperationStepKind.ShowProgress,
      },
      operationDetail,
      progress: {
        kind: 'multiCommitOperation',
        currentCommitSummary: commits.length > 0 ? commits[0].summary : '',
        position: 1,
        totalCommitCount: commits.length,
        value: 0,
      },
      userHasResolvedConflicts: false,
      useCopilotConflictResolution: false,
      copilotResolutions: null,
      copilotResolutionSummary: null,
      copilotSkippedFiles: null,
      copilotResolutionProgress: null,
      copilotResolutionAbortController: null,
      copilotResolutionModel: null,
      originalBranchTip,
      targetBranch,
    })

    if (!emitUpdate) {
      return
    }

    this.emitUpdate()
  }

  public _setShowCIStatusPopover(showCIStatusPopover: boolean) {
    if (this.showCIStatusPopover !== showCIStatusPopover) {
      this.showCIStatusPopover = showCIStatusPopover
      this.emitUpdate()
    }
  }

  public _toggleCIStatusPopover() {
    this.showCIStatusPopover = !this.showCIStatusPopover
    this.emitUpdate()
  }

  public onChecksFailedNotification = async (
    repository: RepositoryWithGitHubRepository,
    pullRequest: PullRequest,
    checks: ReadonlyArray<IRefCheck>
  ) => {
    this.postNotification({
      kind: 'pr-checks-failed',
      title: `Checks failed on #${pullRequest.pullRequestNumber}`,
      body: `${checks.length} check${
        checks.length === 1 ? '' : 's'
      } failed on "${pullRequest.title}".`,
      repositoryId: repository.id,
    })

    const selectedRepository =
      this.selectedRepository ?? (await this._selectRepository(repository))

    const popup: Popup = {
      type: PopupType.PullRequestChecksFailed,
      pullRequest,
      repository,
      shouldChangeRepository: true,
      checks,
    }

    // If the repository doesn't match the one from the notification, just show
    // the popup which will suggest to switch to that repo.
    if (
      selectedRepository === null ||
      selectedRepository.hash !== repository.hash
    ) {
      this.statsStore.increment('checksFailedDialogOpenCount')
      return this._showPopup(popup)
    }

    const state = this.repositoryStateCache.get(repository)

    const { branchesState } = state
    const { tip } = branchesState
    const currentBranch = tip.kind === TipState.Valid ? tip.branch : null

    if (currentBranch !== null && currentBranch.name === pullRequest.head.ref) {
      // If it's the same branch, just show the existing CI check run popover
      this._setShowCIStatusPopover(true)
    } else {
      this.statsStore.increment('checksFailedDialogOpenCount')

      // If there is no current branch or it's different than the PR branch,
      // show the checks failed dialog, but it won't offer to switch to the
      // repository.
      return this._showPopup({
        ...popup,
        shouldChangeRepository: false,
      })
    }
  }

  private onPullRequestReviewSubmitNotification = async (
    repository: RepositoryWithGitHubRepository,
    pullRequest: PullRequest,
    review: ValidNotificationPullRequestReview
  ) => {
    this.postNotification({
      kind: 'pr-review-submit',
      title: `New review on #${pullRequest.pullRequestNumber}`,
      body: `${review.user.login} reviewed "${pullRequest.title}".`,
      repositoryId: repository.id,
    })

    const selectedRepository =
      this.selectedRepository ?? (await this._selectRepository(repository))

    const state = this.repositoryStateCache.get(repository)

    const { branchesState } = state
    const { tip } = branchesState
    const currentBranch = tip.kind === TipState.Valid ? tip.branch : null

    return this._showPopup({
      type: PopupType.PullRequestReview,
      shouldCheckoutBranch:
        currentBranch !== null && currentBranch.name !== pullRequest.head.ref,
      shouldChangeRepository:
        selectedRepository === null ||
        selectedRepository.hash !== repository.hash,
      review,
      pullRequest,
      repository,
    })
  }

  private onPullRequestCommentNotification = async (
    repository: RepositoryWithGitHubRepository,
    pullRequest: PullRequest,
    comment: IAPIComment
  ) => {
    this.postNotification({
      kind: 'pr-comment',
      title: `New comment on #${pullRequest.pullRequestNumber}`,
      body: `${comment.user.login} commented on "${pullRequest.title}".`,
      repositoryId: repository.id,
    })

    const selectedRepository =
      this.selectedRepository ?? (await this._selectRepository(repository))

    const state = this.repositoryStateCache.get(repository)

    const { branchesState } = state
    const { tip } = branchesState
    const currentBranch = tip.kind === TipState.Valid ? tip.branch : null

    return this._showPopup({
      type: PopupType.PullRequestComment,
      shouldCheckoutBranch:
        currentBranch !== null && currentBranch.name !== pullRequest.head.ref,
      shouldChangeRepository:
        selectedRepository === null ||
        selectedRepository.hash !== repository.hash,
      comment,
      pullRequest,
      repository,
    })
  }

  public async _startPullRequest(repository: Repository) {
    const { tip, defaultBranch } =
      this.repositoryStateCache.get(repository).branchesState

    if (tip.kind !== TipState.Valid) {
      // Shouldn't even be able to get here if so - just a type check
      return
    }

    const currentBranch = tip.branch
    this._initializePullRequestPreview(repository, defaultBranch, currentBranch)
  }

  private async _initializePullRequestPreview(
    repository: Repository,
    baseBranch: Branch | null,
    currentBranch: Branch
  ) {
    if (baseBranch === null) {
      this.showPullRequestPopupNoBaseBranch(repository, currentBranch)
      return
    }

    const gitStore = this.gitStoreCache.get(repository)

    const pullRequestCommits = await gitStore.getCommitsBetweenBranches(
      baseBranch,
      currentBranch
    )

    const commitsBetweenBranches = pullRequestCommits.map(c => c.sha)

    // A user may compare two branches with no changes between them.
    const emptyChangeSet = { files: [], linesAdded: 0, linesDeleted: 0 }
    const changesetData =
      commitsBetweenBranches.length > 0
        ? await gitStore.performFailableOperation(() =>
            getBranchMergeBaseChangedFiles(
              repository,
              baseBranch.name,
              currentBranch.name,
              commitsBetweenBranches[0]
            )
          )
        : emptyChangeSet

    if (changesetData === undefined) {
      return
    }

    const hasMergeBase = changesetData !== null
    // We don't care how many commits exist on the unrelated history that
    // can't be merged.
    const commitSHAs = hasMergeBase ? commitsBetweenBranches : []

    this.repositoryStateCache.initializePullRequestState(repository, {
      baseBranch,
      commitSHAs,
      commitSelection: {
        shas: commitSHAs,
        shasInDiff: commitSHAs,
        isContiguous: true,
        changesetData: changesetData ?? emptyChangeSet,
        file: null,
        diff: null,
      },
      mergeStatus:
        commitSHAs.length > 0 || !hasMergeBase
          ? {
              kind: hasMergeBase
                ? ComputedAction.Loading
                : ComputedAction.Invalid,
            }
          : null,
    })

    this.emitUpdate()

    if (commitSHAs.length > 0) {
      this.setupPRMergeTreePromise(repository, baseBranch, currentBranch)
    }

    if (changesetData !== null && changesetData.files.length > 0) {
      await this._changePullRequestFileSelection(
        repository,
        changesetData.files[0]
      )
    }

    this.showPullRequestPopup(repository, currentBranch, commitSHAs)
  }

  public showPullRequestPopupNoBaseBranch(
    repository: Repository,
    currentBranch: Branch
  ) {
    this.repositoryStateCache.initializePullRequestState(repository, {
      baseBranch: null,
      commitSHAs: null,
      commitSelection: null,
      mergeStatus: null,
    })

    this.emitUpdate()

    this.showPullRequestPopup(repository, currentBranch, [])
  }

  public showPullRequestPopup(
    repository: Repository,
    currentBranch: Branch,
    commitSHAs: ReadonlyArray<string>
  ) {
    if (this.popupManager.areTherePopupsOfType(PopupType.StartPullRequest)) {
      return
    }

    this.statsStore.increment('previewedPullRequestCount')

    const { branchesState, localCommitSHAs } =
      this.repositoryStateCache.get(repository)
    const { allBranches, recentBranches, defaultBranch, currentPullRequest } =
      branchesState
    const gitStore = this.gitStoreCache.get(repository)
    /*  We only want branches that are also on dotcom such that, when we ask a
     *  user to create a pull request, the base branch also exists on dotcom.
     */
    const remote = isForkedRepositoryContributingToParent(repository)
      ? UpstreamRemoteName
      : gitStore.defaultRemote?.name
    const prBaseBranches = allBranches.filter(
      b => b.upstreamRemoteName === remote || b.remoteName === remote
    )
    const prRecentBaseBranches = recentBranches.filter(
      b => b.upstreamRemoteName === remote || b.remoteName === remote
    )
    const { imageDiffType, selectedExternalEditor, showSideBySideDiff } =
      this.getState()

    const nonLocalCommitSHA =
      commitSHAs.length > 0 && !localCommitSHAs.includes(commitSHAs[0])
        ? commitSHAs[0]
        : null

    this._showPopup({
      type: PopupType.StartPullRequest,
      prBaseBranches,
      prRecentBaseBranches,
      currentBranch,
      defaultBranch,
      imageDiffType,
      repository,
      externalEditorLabel: selectedExternalEditor ?? undefined,
      nonLocalCommitSHA,
      showSideBySideDiff,
      currentBranchHasPullRequest: currentPullRequest !== null,
    })
  }

  public async _changePullRequestFileSelection(
    repository: Repository,
    file: CommittedFileChange
  ): Promise<void> {
    const { branchesState, pullRequestState } =
      this.repositoryStateCache.get(repository)

    if (
      branchesState.tip.kind !== TipState.Valid ||
      pullRequestState === null
    ) {
      return
    }

    const currentBranch = branchesState.tip.branch
    const { baseBranch, commitSHAs } = pullRequestState
    if (commitSHAs === null || baseBranch === null) {
      return
    }

    this.repositoryStateCache.updatePullRequestCommitSelection(
      repository,
      () => ({
        file,
        diff: null,
      })
    )

    this.emitUpdate()

    if (commitSHAs.length === 0) {
      // Shouldn't happen at this point, but if so moving forward doesn't
      // make sense
      return
    }

    const diff =
      (await this.gitStoreCache
        .get(repository)
        .performFailableOperation(() =>
          getBranchMergeBaseDiff(
            repository,
            file,
            baseBranch.name,
            currentBranch.name,
            this.hideWhitespaceInPullRequestDiff,
            commitSHAs[0]
          )
        )) ?? null

    const { pullRequestState: stateAfterLoad } =
      this.repositoryStateCache.get(repository)
    const selectedFileAfterDiffLoad = stateAfterLoad?.commitSelection?.file

    if (selectedFileAfterDiffLoad?.id !== file.id) {
      // this means user has clicked on another file since loading the diff
      return
    }

    this.repositoryStateCache.updatePullRequestCommitSelection(
      repository,
      () => ({
        diff,
      })
    )

    this.emitUpdate()
  }

  public _setPullRequestFileListWidth(width: number): Promise<void> {
    this.pullRequestFileListWidth = {
      ...this.pullRequestFileListWidth,
      value: width,
    }
    setNumber(pullRequestFileListConfigKey, width)
    this.updatePullRequestResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _resetPullRequestFileListWidth(): Promise<void> {
    this.pullRequestFileListWidth = {
      ...this.pullRequestFileListWidth,
      value: defaultPullRequestFileListWidth,
    }
    localStorage.removeItem(pullRequestFileListConfigKey)
    this.updatePullRequestResizableConstraints()
    this.emitUpdate()

    return Promise.resolve()
  }

  public _updatePullRequestBaseBranch(
    repository: Repository,
    baseBranch: Branch
  ) {
    const { branchesState, pullRequestState } =
      this.repositoryStateCache.get(repository)
    const { tip } = branchesState

    if (tip.kind !== TipState.Valid) {
      return
    }

    if (pullRequestState === null) {
      // This would mean the user submitted PR after requesting base branch
      // update.
      return
    }

    this._initializePullRequestPreview(repository, baseBranch, tip.branch)
  }

  private setupPRMergeTreePromise(
    repository: Repository,
    baseBranch: Branch,
    compareBranch: Branch
  ) {
    this.setupMergabilityPromise(repository, baseBranch, compareBranch).then(
      (mergeStatus: MergeTreeResult | null) => {
        this.repositoryStateCache.updatePullRequestState(repository, () => ({
          mergeStatus,
        }))
        this.emitUpdate()
      }
    )
  }

  /** Stop background producers and durably drain this store's clone journal. */
  public flushForShutdown(): Promise<void> {
    // Reassert shutdown even when a previous generation's pause/flush is still
    // in flight. A cancel followed immediately by another quit must invalidate
    // the old resume before it can restart either producer.
    this.deferredStartupShutdown = true
    this.deferredStartupGeneration++
    const batchCloneState = this.batchCloneStore.getState()
    this.resumeBatchCloneAfterCancelledShutdown =
      this.resumeBatchCloneAfterCancelledShutdown ||
      (batchCloneState?.isRunning === true && !batchCloneState.isPaused)
    this.externalEditorDiscoveryLoad.reset(this.selectedExternalEditor)
    this.autoCloneStore.stop()

    if (this.rendererShutdownFlush === null) {
      // If cancellation already reached an asynchronous batch resume, request
      // its pause first. `BatchCloneStore.resume()` owns the full clone run, so
      // awaiting that promise before pausing would make a retried quit wait for
      // the clone to finish instead of interrupting it. The new generation has
      // already stopped auto-clone and invalidated the cancellation flight.
      const pendingResume = this.rendererShutdownResume?.promise
      const preparation = (async () => {
        // A renderer-owned Git child must not outlive the renderer. Persist the
        // paused/interrupted transition and await process-tree teardown before
        // the final journal drain; recovery can then restart only app-owned
        // staging.
        await this.batchCloneStore.requestPause()
        await pendingResume?.catch(() => undefined)
        await this.batchCloneStore.flush()
      })()
      this.rendererShutdownFlush = preparation
      void preparation
        .finally(() => {
          if (this.rendererShutdownFlush === preparation) {
            this.rendererShutdownFlush = null
          }
        })
        .catch(() => undefined)
    }
    return this.rendererShutdownFlush
  }

  public async _quitApp(evenIfUpdating: boolean): Promise<void> {
    await runAfterRendererShutdown(() => {
      quitApp(evenIfUpdating)
    })
  }

  /**
   * Resume every renderer-owned producer after main rejects a prepared quit.
   * If the bounded shutdown coordinator returned before a clone pause settled,
   * wait for that real operation before attempting a safe resume.
   */
  public resumeAfterCancelledShutdown(): Promise<void> {
    const currentResume = this.rendererShutdownResume
    if (
      currentResume !== null &&
      currentResume.generation === this.deferredStartupGeneration
    ) {
      return currentResume.promise
    }

    if (
      !this.deferredStartupShutdown &&
      !this.resumeBatchCloneAfterCancelledShutdown
    ) {
      return Promise.resolve()
    }

    resetRendererShutdown()
    this.deferredStartupShutdown = false
    const generation = ++this.deferredStartupGeneration
    const shutdownFlush = this.rendererShutdownFlush
    const resume = (async () => {
      await shutdownFlush?.catch(() => undefined)
      if (!this.isDeferredStartupCurrent(generation)) {
        return
      }

      if (this.resumeBatchCloneAfterCancelledShutdown) {
        await this.batchCloneStore.resume()
        // A new quit may have started while the asynchronous resume was
        // settling. Preserve ownership so cancellation of that generation can
        // restore the batch again after its new pause.
        if (!this.isDeferredStartupCurrent(generation)) {
          return
        }
        this.resumeBatchCloneAfterCancelledShutdown = false
      }

      this.autoCloneStore.start()
    })()
    const flight: IRendererShutdownResumeFlight = {
      generation,
      promise: resume,
    }
    this.rendererShutdownResume = flight
    void resume
      .finally(() => {
        if (this.rendererShutdownResume === flight) {
          this.rendererShutdownResume = null
        }
      })
      .catch(() => undefined)
    return resume
  }

  public _cancelQuittingApp() {
    sendCancelQuittingSync()
  }

  public _setPullRequestSuggestedNextAction(
    value: PullRequestSuggestedNextAction
  ) {
    this.pullRequestSuggestedNextAction = value

    localStorage.setItem(pullRequestSuggestedNextActionKey, value)

    this.emitUpdate()
  }

  private isResizePaneActive() {
    if (document.activeElement === null) {
      return false
    }

    const appMenuBar = document.getElementById('app-menu-bar')

    // Don't track windows menu items as focused elements for keeping
    // track of recently focused elements we want to act upon
    if (appMenuBar?.contains(document.activeElement)) {
      return this.resizablePaneActive
    }

    return (
      document.activeElement.closest(`.${resizableComponentClass}`) !== null
    )
  }

  public _appFocusedElementChanged() {
    const resizablePaneActive = this.isResizePaneActive()

    if (resizablePaneActive !== this.resizablePaneActive) {
      this.resizablePaneActive = resizablePaneActive
      this.emitUpdate()
    }
  }

  public _updateUnderlineLinks(underlineLinks: boolean) {
    if (underlineLinks !== this.underlineLinks) {
      this.underlineLinks = underlineLinks
      setBoolean(underlineLinksKey, underlineLinks)
      this.emitUpdate()
    }
  }

  public _updateShowDiffCheckMarks(showDiffCheckMarks: boolean) {
    if (showDiffCheckMarks !== this.showDiffCheckMarks) {
      this.showDiffCheckMarks = showDiffCheckMarks
      setBoolean(showDiffCheckMarksKey, showDiffCheckMarks)
      this.emitUpdate()
    }
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public _setAlwaysShowWorktreeList(alwaysShowWorktreeList: boolean) {
    if (alwaysShowWorktreeList !== this.alwaysShowWorktreeList) {
      this.alwaysShowWorktreeList = alwaysShowWorktreeList
      setBoolean(alwaysShowWorktreeListKey, alwaysShowWorktreeList)
      this.updateResizableConstraints()
      this.emitUpdate()
    }
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public _setSelectedCopilotModel(
    account: Account,
    feature: CopilotFeature,
    model: string | null
  ) {
    const accountKey = getCopilotAccountCacheKey(account)
    const currentSelections =
      this.selectedCopilotModelsByAccount.get(accountKey) ?? {}
    const current = currentSelections[feature] ?? null
    if (model !== current) {
      const updatedSelections = { ...currentSelections }
      if (model === null) {
        delete updatedSelections[feature]
      } else {
        updatedSelections[feature] = model
      }
      const updatedByAccount = new Map(this.selectedCopilotModelsByAccount)
      if (Object.keys(updatedSelections).length === 0) {
        updatedByAccount.delete(accountKey)
      } else {
        updatedByAccount.set(accountKey, updatedSelections)
      }
      this.selectedCopilotModelsByAccount = updatedByAccount
      this.saveCopilotModelSelectionsByAccount()
      this.emitUpdate()
    }
  }

  private loadCopilotModelSelections(): CopilotModelSelections {
    const raw = localStorage.getItem(selectedCopilotModelsKey)
    if (raw !== null) {
      try {
        const parsed: unknown = JSON.parse(raw)
        if (typeof parsed === 'object' && parsed !== null) {
          return parsed as CopilotModelSelections
        }
      } catch {
        // fall through to migration
      }
    }

    // Migrate from the old single-model key
    const legacy = localStorage.getItem('selected-copilot-model')
    if (legacy !== null) {
      localStorage.removeItem('selected-copilot-model')
      const selections: CopilotModelSelections = {
        'commit-message-generation': legacy,
      }
      localStorage.setItem(selectedCopilotModelsKey, JSON.stringify(selections))
      return selections
    }

    return {}
  }

  private saveCopilotModelSelections() {
    const keys = Object.keys(this.selectedCopilotModels)
    if (keys.length === 0) {
      localStorage.removeItem(selectedCopilotModelsKey)
    } else {
      localStorage.setItem(
        selectedCopilotModelsKey,
        JSON.stringify(this.selectedCopilotModels)
      )
    }
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public _setSelectedCopilotModels(models: CopilotModelSelections) {
    this.selectedCopilotModels = { ...models }
    const byAccount = new Map(this.selectedCopilotModelsByAccount)
    for (const account of this.accounts) {
      const key = getCopilotAccountCacheKey(account)
      byAccount.set(key, { ...models, ...byAccount.get(key) })
    }
    this.selectedCopilotModelsByAccount = byAccount
    this.selectedCopilotModels = {}
    // The Preferences dialog keeps its own copy of the selections in
    // component state. If the user deletes/edits a BYOK provider through
    // the popup stack while the dialog is open, that local copy can still
    // reference a model that no longer exists; scrub on save so we never
    // resurrect a stale selection.
    this.scrubMissingCopilotModelSelections()
    this.saveCopilotModelSelections()
    this.saveCopilotModelSelectionsByAccount()
    this.emitUpdate()
  }

  /**
   * Resolves a stored Copilot model selection (the composite key persisted in
   * `selectedCopilotModels`) into a {@link CopilotModelRequest} suitable for
   * {@link CopilotStore.generateCommitMessage}. BYOK provider secrets are
   * read from the OS keychain at call time.
   */
  private async resolveCopilotModelRequest(
    selection: string | null
  ): Promise<CopilotModelRequest> {
    if (selection === null) {
      return { kind: 'copilot', modelId: null }
    }

    const key = parseModelKey(selection)
    if (key.kind === 'copilot') {
      return {
        kind: 'copilot',
        modelId: key.modelId === '' ? null : key.modelId,
      }
    }

    const provider = this.byokProviders.find(p => p.id === key.providerId)
    const model = provider?.models.find(m => m.id === key.modelId)
    if (provider === undefined || model === undefined) {
      // Selection points at a deleted provider/model; fall back to default.
      return { kind: 'copilot', modelId: null }
    }

    let secret: string | null = null
    if (provider.authKind !== 'none') {
      try {
        secret = await getBYOKSecret(provider.id)
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e)
        throw new Error(
          `Could not read the credential for the custom Copilot provider ` +
            `'${provider.name}' from the OS keychain: ${message}`
        )
      }
    }

    if (provider.authKind !== 'none' && (secret === null || secret === '')) {
      throw new Error(
        `No ${
          provider.authKind === 'bearer' ? 'bearer token' : 'API key'
        } is stored for the custom Copilot provider '${provider.name}'. ` +
          `Open Settings → Copilot → Providers and re-enter the credential.`
      )
    }

    const providerConfig: CopilotProviderConfig = {
      type: provider.type,
      baseUrl: provider.baseUrl,
      ...(provider.wireApi ? { wireApi: provider.wireApi } : {}),
      ...(provider.type === 'azure' && provider.azureApiVersion
        ? { azure: { apiVersion: provider.azureApiVersion } }
        : {}),
      ...(secret !== null && provider.authKind === 'apiKey'
        ? { apiKey: secret }
        : {}),
      ...(secret !== null && provider.authKind === 'bearer'
        ? { bearerToken: secret }
        : {}),
    }

    return {
      kind: 'byok',
      modelId: model.id,
      provider: providerConfig,
      ...(model.reasoningEffort !== undefined
        ? { reasoningEffort: model.reasoningEffort }
        : {}),
      ...(provider.requestTimeoutSeconds !== undefined &&
      provider.requestTimeoutSeconds > 0
        ? { timeoutMs: provider.requestTimeoutSeconds * 1000 }
        : {}),
    }
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public async _addCopilotBYOKProvider(
    provider: IBYOKProvider,
    secret: string | null
  ): Promise<void> {
    // Write the secret first so a keychain failure doesn't leave a provider
    // in localStorage without its credentials.
    if (secret !== null && secret.length > 0) {
      await setBYOKSecret(provider.id, secret)
    }

    this.byokProviders = [...this.byokProviders, provider]
    saveBYOKProviders(this.byokProviders)

    this.emitUpdate()
  }

  /**
   * Updates a BYOK provider in place. Pass `secret = undefined` to leave the
   * stored secret untouched, `null` to clear it, or a string to overwrite it.
   *
   * This shouldn't be called directly. See 'Dispatcher'.
   */
  public async _updateCopilotBYOKProvider(
    provider: IBYOKProvider,
    secret: string | null | undefined
  ): Promise<void> {
    const idx = this.byokProviders.findIndex(p => p.id === provider.id)
    if (idx === -1) {
      // Treat as add to keep the call idempotent from the UI's perspective.
      return this._addCopilotBYOKProvider(provider, secret ?? null)
    }

    // Apply the keychain change first; if it throws, the persisted provider
    // and its in-memory copy stay consistent with the existing secret.
    if (secret === null) {
      await deleteBYOKSecret(provider.id)
    } else if (secret !== undefined && secret.length > 0) {
      await setBYOKSecret(provider.id, secret)
    }

    const updated = [...this.byokProviders]
    updated[idx] = provider
    saveBYOKProviders(updated)
    this.byokProviders = updated

    // If the user removed the model that was selected for any feature, fall
    // back to the default for that feature.
    this.scrubMissingCopilotModelSelections()

    this.emitUpdate()
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public async _deleteCopilotBYOKProvider(id: string): Promise<void> {
    if (!this.byokProviders.some(p => p.id === id)) {
      return
    }

    // Purge the secret first; on failure we keep the provider visible so the
    // user can retry rather than ending up with an orphaned keychain entry
    // and no UI to manage it.
    await deleteBYOKSecret(id)

    this.byokProviders = this.byokProviders.filter(p => p.id !== id)
    saveBYOKProviders(this.byokProviders)

    this.scrubMissingCopilotModelSelections()

    this.emitUpdate()
  }

  /**
   * Drops any per-feature model selection that points at a BYOK
   * provider/model that no longer exists, or at a Copilot model that is
   * no longer offered by the loaded model list. Copilot selections are
   * only scrubbed once we have a definitive model list (i.e. the list has
   * been fetched at least once); while still loading we leave them alone
   * so a transient empty list doesn't downgrade valid selections.
   */
  private scrubMissingCopilotModelSelections(): void {
    const scrub = (
      selections: CopilotModelSelections,
      models: ReadonlyArray<Model> | null
    ): CopilotModelSelections => {
      const updated: CopilotModelSelections = {}
      for (const [feature, raw] of Object.entries(selections)) {
        if (raw === undefined) continue
        const key = parseModelKey(raw)
        if (key.kind === 'byok') {
          const provider = this.byokProviders.find(p => p.id === key.providerId)
          if (
            provider === undefined ||
            !provider.models.some(m => m.id === key.modelId)
          ) {
            continue
          }
        } else if (
          key.modelId !== '' &&
          models !== null &&
          !models.some(m => m.id === key.modelId)
        ) {
          continue
        }
        updated[feature as CopilotFeature] = raw
      }
      return updated
    }

    const legacy = scrub(this.selectedCopilotModels, this.copilotModels)
    if (
      Object.keys(legacy).length !==
      Object.keys(this.selectedCopilotModels).length
    ) {
      this.selectedCopilotModels = legacy
      this.saveCopilotModelSelections()
    }

    const updatedByAccount = new Map<string, CopilotModelSelections>()
    for (const [accountKey, selections] of this
      .selectedCopilotModelsByAccount) {
      const updated = scrub(
        selections,
        this.copilotModelsByAccount.get(accountKey) ?? null
      )
      if (Object.keys(updated).length > 0)
        updatedByAccount.set(accountKey, updated)
    }
    this.selectedCopilotModelsByAccount = updatedByAccount
    this.saveCopilotModelSelectionsByAccount()
  }

  /** This shouldn't be called directly. See 'Dispatcher'. */
  public async _fetchCopilotModels(): Promise<void> {
    return this.fetchCopilotModelsForCurrentAccounts()
  }

  private loadCopilotModelSelectionsByAccount(): ReadonlyMap<
    string,
    CopilotModelSelections
  > {
    return readCopilotModelSelectionsByAccount()
  }

  private saveCopilotModelSelectionsByAccount(): void {
    writeCopilotModelSelectionsByAccount(this.selectedCopilotModelsByAccount)
  }

  private migrateCopilotModelSelections(): void {
    const migrated = migrateCopilotModelSelectionsStorage(this.accounts)
    this.selectedCopilotModelsByAccount = migrated
    this.selectedCopilotModels = {}
    this.saveCopilotModelSelections()
    this.selectedCopilotModelsByAccount = migrated
  }

  private getSelectedCopilotModels(account: Account): CopilotModelSelections {
    return {
      ...this.selectedCopilotModels,
      ...this.selectedCopilotModelsByAccount.get(
        getCopilotAccountCacheKey(account)
      ),
    }
  }

  public _setSelectedCopilotModelsByAccount(
    modelsByAccount: ReadonlyMap<string, CopilotModelSelections>
  ) {
    this.selectedCopilotModelsByAccount = new Map(
      [...modelsByAccount].map(([key, models]) => [key, { ...models }])
    )
    this.scrubMissingCopilotModelSelections()
    this.saveCopilotModelSelectionsByAccount()
    this.emitUpdate()
  }

  private async fetchCopilotModelsForCurrentAccounts(): Promise<void> {
    const accounts = this.getCopilotSettingsAccounts()
    if (accounts.length === 0) {
      this.copilotModels = null
      this.copilotModelsByAccount = new Map()
      this.emitUpdate()
      return
    }

    const byAccount = new Map(this.copilotModelsByAccount)
    const generations = accounts.map(account => {
      const accountKey = getCopilotAccountCacheKey(account)
      const generation =
        (this.copilotModelsRequestGeneration.get(accountKey) ?? 0) + 1
      this.copilotModelsRequestGeneration.set(accountKey, generation)
      return { accountKey, generation }
    })
    const results = await runBoundedCopilotAccountRefreshes(
      accounts,
      account => this.copilotStore.listModels(account),
      2
    )
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        log.warn(
          'AppStore: Copilot model refresh failed for one account',
          result.reason
        )
        return
      }
      const { accountKey, generation } = generations[index]
      const models = result.value
      if (
        this.copilotModelsRequestGeneration.get(accountKey) !== generation ||
        !this.accounts.some(
          current => getCopilotAccountCacheKey(current) === accountKey
        )
      )
        return
      byAccount.set(accountKey, models === null ? null : [...models])
      this.copilotModelsByAccount = new Map(byAccount)
      this.emitUpdate()
    })
    const currentModelsByAccount = this.copilotModelsByAccount
    this.copilotModels =
      currentModelsByAccount.get(getCopilotAccountCacheKey(accounts[0])) ?? null
    if (this.copilotModels !== null) this.scrubMissingCopilotModelSelections()
    this.emitUpdate()
  }

  public async _fetchCopilotQuotaSnapshots(): Promise<void> {
    return this.fetchCopilotQuotaSnapshotsForCurrentAccounts()
  }

  private async fetchCopilotQuotaSnapshotsForCurrentAccounts(): Promise<void> {
    const accounts = this.getCopilotSettingsAccounts()
    if (accounts.length === 0) {
      this.copilotQuotaSnapshots = null
      this.copilotQuotaSnapshotsByAccount = new Map()
      this.emitUpdate()
      return
    }

    const byAccount = new Map(this.copilotQuotaSnapshotsByAccount)
    const generations = accounts.map(account => {
      const accountKey = getCopilotAccountCacheKey(account)
      const generation =
        (this.copilotQuotaRequestGeneration.get(accountKey) ?? 0) + 1
      this.copilotQuotaRequestGeneration.set(accountKey, generation)
      return { accountKey, generation }
    })
    const results = await runBoundedCopilotAccountRefreshes(
      accounts,
      account => this.copilotStore.getQuotaSnapshots(account),
      2
    )
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        log.warn(
          'AppStore: Copilot quota refresh failed for one account',
          result.reason
        )
        return
      }
      const { accountKey, generation } = generations[index]
      const snapshots = result.value
      if (
        this.copilotQuotaRequestGeneration.get(accountKey) !== generation ||
        !this.accounts.some(
          current => getCopilotAccountCacheKey(current) === accountKey
        )
      )
        return
      byAccount.set(accountKey, snapshots)
      this.copilotQuotaSnapshotsByAccount = new Map(byAccount)
      this.emitUpdate()
    })
    const currentQuotaByAccount = this.copilotQuotaSnapshotsByAccount
    this.copilotQuotaSnapshots =
      currentQuotaByAccount.get(getCopilotAccountCacheKey(accounts[0])) ?? null
    this.emitUpdate()
  }

  public _setPreferAbsoluteDates(value: boolean) {
    if (value !== this.preferAbsoluteDates) {
      this.preferAbsoluteDates = value
      setPreferAbsoluteDates(value)
      this.emitUpdate()
    }
  }

  public _setBranchSortOrder(branchSortOrder: BranchSortOrder) {
    if (branchSortOrder === this.branchSortOrder) {
      return
    }

    this.branchSortOrder = branchSortOrder
    localStorage.setItem(branchSortOrderKey, branchSortOrder)
    this.emitUpdate()
  }

  public _updateFileListFilter(
    repository: Repository,
    filterUpdate: Partial<IFileListFilterState>
  ) {
    this.repositoryStateCache.updateChangesState(repository, state => ({
      fileListFilter: {
        ...state.fileListFilter,
        ...filterUpdate,
      },
    }))
    this.emitUpdate()
  }

  public _setChangesListFilterText(repository: Repository, filterText: string) {
    this._updateFileListFilter(repository, { filterText })
  }

  public _setIncludedChangesInCommitFilter(
    repository: Repository,
    isIncludedInCommit: boolean
  ) {
    this._updateFileListFilter(repository, { isIncludedInCommit })
  }

  public _setFilterNewFiles(repository: Repository, isNewFile: boolean) {
    this._updateFileListFilter(repository, { isNewFile })
  }

  public _setFilterModifiedFiles(
    repository: Repository,
    isModifiedFile: boolean
  ) {
    this._updateFileListFilter(repository, { isModifiedFile })
  }

  public _setFilterDeletedFiles(
    repository: Repository,
    isDeletedFile: boolean
  ) {
    this._updateFileListFilter(repository, { isDeletedFile })
  }

  public _setFilterCheapLfsCandidates(
    repository: Repository,
    isCheapLfsCandidate: boolean
  ) {
    this._updateFileListFilter(repository, { isCheapLfsCandidate })
  }

  public _setFilterExcludedFiles(
    repository: Repository,
    isExcludedFromCommit: boolean
  ) {
    this._updateFileListFilter(repository, { isExcludedFromCommit })
  }

  public async _createPushProtectionBypass(
    reason: BypassReasonType,
    placeholderId: string,
    bypassURL: string
  ): Promise<IAPICreatePushProtectionBypassResponse | null> {
    const repository = this.selectedRepository
    if (
      repository === null ||
      repository instanceof CloningRepository ||
      isRepositoryWithGitHubRepository(repository) === false
    ) {
      log.error('[_createPushProtectionBypass] - No GitHub repository selected')
      return null
    }

    const { endpoint, name, owner } = repository.gitHubRepository

    const account = getAccountForEndpoint(this.accounts, endpoint)

    if (account === null) {
      log.error(
        `[_createPushProtectionBypass] - No account found for endpoint - ${endpoint}`
      )
      return null
    }

    const api = API.fromAccount(account)

    return api.createPushProtectionBypass(
      owner.login,
      name,
      reason,
      placeholderId,
      bypassURL
    )
  }

  public _toggleChangesFilterVisibility() {
    this.showChangesFilter = !this.showChangesFilter
    setBoolean(showChangesFilterKey, this.showChangesFilter)
    this.updateMenuLabelsForSelectedRepository()
    this.emitUpdate()
  }
}

/**
 * Map the cached state of the compare view to an action
 * to perform which is then used to compute the compare
 * view contents.
 */
function getInitialAction(
  cachedState: IDisplayHistory | ICompareBranch
): CompareAction {
  if (cachedState.kind === HistoryTabMode.History) {
    return {
      kind: HistoryTabMode.History,
    }
  }

  const { comparisonMode, comparisonBranch } = cachedState

  return {
    kind: HistoryTabMode.Compare,
    comparisonMode,
    branch: comparisonBranch,
  }
}

function userIsStartingMultiCommitOperation(
  currentPopup: Popup | null,
  state: IMultiCommitOperationState | null
) {
  if (currentPopup === null || state === null) {
    return false
  }

  if (currentPopup.type !== PopupType.MultiCommitOperation) {
    return false
  }

  if (
    state.step.kind === MultiCommitOperationStepKind.ChooseBranch ||
    state.step.kind === MultiCommitOperationStepKind.WarnForcePush ||
    state.step.kind === MultiCommitOperationStepKind.ShowProgress
  ) {
    return true
  }

  return false
}

function isLocalChangesOverwrittenError(error: Error): boolean {
  if (error instanceof ErrorWithMetadata) {
    return isLocalChangesOverwrittenError(error.underlyingError)
  }

  return (
    error instanceof GitError &&
    error.result.gitError === DugiteError.LocalChangesOverwritten
  )
}

function constrain(
  value: IConstrainedValue | number,
  min = -Infinity,
  max = Infinity
): IConstrainedValue {
  // Match CSS's behavior where min-width takes precedence over max-width
  // See https://stackoverflow.com/a/16063871
  const constrainedMax = max < min ? min : max
  return {
    value: typeof value === 'number' ? value : value.value,
    min,
    max: constrainedMax,
  }
}

function getDeletedSideFromStatus(
  file: WorkingDirectoryFileChange
): 'ours' | 'theirs' | undefined {
  if (!isConflictedFileStatus(file.status)) {
    return undefined
  }
  const { us, them } = file.status.entry
  if (us === GitStatusEntry.Deleted && them !== GitStatusEntry.Deleted) {
    return 'ours'
  }
  if (them === GitStatusEntry.Deleted && us !== GitStatusEntry.Deleted) {
    return 'theirs'
  }
  return undefined
}
