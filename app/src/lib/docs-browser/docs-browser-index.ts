/**
 * Offline documentation titles, without their bodies.
 *
 * GENERATED FILE — do not edit by hand.
 * Regenerate with: yarn generate-docs-browser-bundle
 *
 * Built from the real Markdown tree under `docs/features`.
 * `app/test/unit/docs-browser-bundle-test.ts` fails when this file has
 * drifted from the files on disk, so an article added, renamed, retitled or
 * reworded without a regeneration is caught before it ships.
 */

import {
  IDocsBrowserArticleSummary,
  IDocsBrowserCategory,
} from './docs-browser-types'

/**
 * One summary per bundled article, ordered by article id.
 *
 * The command palette offers a row per article and must not drag a megabyte
 * of prose into every module that imports the palette catalog, so it reads
 * this rather than the bundle itself.
 */
export const DocsBrowserArticleSummaries: ReadonlyArray<IDocsBrowserArticleSummary> =
  [
    {
      id: 'agent-api/local-agent-http-api',
      category: 'agent-api',
      title: 'Local Agent HTTP API',
      description:
        'Desktop Material ships an opt-in Agent API for trusted automation. The main process owns one versioned command contract and publishes it through a REST compatibility surface…',
      sourcePath: 'docs/features/agent-api/local-agent-http-api.md',
    },
    {
      id: 'agent-api/README',
      category: 'agent-api',
      title: 'Agent API / Agent API',
      description:
        "Desktop Material's Agent API is the product-owned HTTP surface for trusted automation clients. It exposes the same versioned command contract through REST and MCP, with a…",
      sourcePath: 'docs/features/agent-api/README.md',
    },
    {
      id: 'collaboration/fork-branch-checkout',
      category: 'collaboration',
      title: 'Checkout branches from other forks',
      description:
        "Desktop Material's Branches side sheet includes Checkout from another fork… for authenticated GitHub repositories. The workflow discovers visible forks in the repository…",
      sourcePath: 'docs/features/collaboration/fork-branch-checkout.md',
    },
    {
      id: 'collaboration/formatted-markdown-passages',
      category: 'collaboration',
      title: 'Compose a formatted passage',
      description:
        'When writing an issue description or comment, a pull or merge request description, release notes, or a review comment or reply, place the cursor in the Markdown field and…',
      sourcePath: 'docs/features/collaboration/formatted-markdown-passages.md',
    },
    {
      id: 'collaboration/offline-github-projects',
      category: 'collaboration',
      title: 'Offline GitHub Projects workspace',
      description:
        'Desktop Material exposes GitHub Projects inside the repository Tools hub for repositories associated with a GitHub account. The workspace is deliberately read-only: it can…',
      sourcePath: 'docs/features/collaboration/offline-github-projects.md',
    },
    {
      id: 'collaboration/pull-request-activity-notifications',
      category: 'collaboration',
      title: 'Pull-request activity notifications',
      description:
        'Desktop Material raises operating-system notifications for relevant pull request review submissions, issue/review comments, and failed checks received through its live provider…',
      sourcePath:
        'docs/features/collaboration/pull-request-activity-notifications.md',
    },
    {
      id: 'collaboration/pull-request-context-and-actions',
      category: 'collaboration',
      title: 'Rich pull-request context and actions',
      description:
        'The pull-request workspace keeps the exact base/head repository, branch, head object ID, author, draft/state, mergeability, checks, files, commits, reviews, issue comments, and…',
      sourcePath:
        'docs/features/collaboration/pull-request-context-and-actions.md',
    },
    {
      id: 'collaboration/pull-request-creation',
      category: 'collaboration',
      title: 'Native pull request creation',
      description:
        'Desktop Material can compose and create a GitHub pull request without exposing a raw REST editor or handing reviewed content to a browser form. The dialog is bound to the…',
      sourcePath: 'docs/features/collaboration/pull-request-creation.md',
    },
    {
      id: 'collaboration/pull-request-review-workspace',
      category: 'collaboration',
      title: 'Native pull request review workspace',
      description:
        "Open a pull request's context menu and choose Manage Pull Request… to load a single account-bound workspace. A fixed header names the current pull request, shows an Open,…",
      sourcePath:
        'docs/features/collaboration/pull-request-review-workspace.md',
    },
    {
      id: 'collaboration/README',
      category: 'collaboration',
      title: 'Collaboration features / 協作功能',
      description:
        'This category documents provider-backed workflows that let contributors review and manage collaboration state without leaving Desktop Material.',
      sourcePath: 'docs/features/collaboration/README.md',
    },
    {
      id: 'collaboration/self-hosted-server-wizard',
      category: 'collaboration',
      title: 'Self-hosted server wizard',
      description:
        "The Windows Preferences wizard provisions the repository's own services/desktop-material-server container. The main process owns the Docker and filesystem operations; the…",
      sourcePath: 'docs/features/collaboration/self-hosted-server-wizard.md',
    },
    {
      id: 'design-system/attention-accommodations',
      category: 'design-system',
      title: 'Attention accommodations',
      description:
        'Desktop Material provides five independently toggleable interface accommodations in Settings → Attention accommodations. They are all off by default, persist locally, and do…',
      sourcePath: 'docs/features/design-system/attention-accommodations.md',
    },
    {
      id: 'design-system/audio-system',
      category: 'design-system',
      title: 'Audio system (narrator, sound effects, per-repository music)',
      description:
        'An optional, settings-gated audio layer. Every part is off by default and designed never to become annoying. Three cooperating parts:',
      sourcePath: 'docs/features/design-system/audio-system.md',
    },
    {
      id: 'design-system/choose-colors-and-logo',
      category: 'design-system',
      title: 'Choose colors and a profile logo / 揀顏色同個人檔案標誌',
      description:
        'Open Settings → App identity to choose a built-in logo or select Custom image. The logo shown in the title bar belongs to the active profile. To remove your local image, use…',
      sourcePath: 'docs/features/design-system/choose-colors-and-logo.md',
    },
    {
      id: 'design-system/command-palette-appearance',
      category: 'design-system',
      title: 'Command palette rows and appearance',
      description:
        "The Ctrl+Shift+F command palette lists every named app function; that is the accelerator the application menu registers for command-palette, and the MD3 shell header's palette…",
      sourcePath: 'docs/features/design-system/command-palette-appearance.md',
    },
    {
      id: 'design-system/command-palette-coverage-gaps',
      category: 'design-system',
      title: 'Command palette coverage',
      description:
        'The shipped catalog currently contains 268 unique commands. The R5 command-palette expansion (see below) added 21 of those: tab management…',
      sourcePath:
        'docs/features/design-system/command-palette-coverage-gaps.md',
    },
    {
      id: 'design-system/command-palette-full-coverage',
      category: 'design-system',
      title: 'Command palette: full-app coverage, rich controls and teleport',
      description:
        "The Ctrl+Shift+P master command palette is Material Design 3's full-screen search view. That is the accelerator the application menu actually registers for the command-palette…",
      sourcePath:
        'docs/features/design-system/command-palette-full-coverage.md',
    },
    {
      id: 'design-system/destructive-action-gate',
      category: 'design-system',
      title: 'Destructive-action super confirmation / 破壞性操作嘅雙匙閘',
      description:
        'Every action in Desktop Material that destroys something, or that cannot be taken back from inside the app, is authorized through one shared gate:…',
      sourcePath: 'docs/features/design-system/destructive-action-gate.md',
    },
    {
      id: 'design-system/dialog-emoji-decoration',
      category: 'design-system',
      title: 'Show emojis in dialogs and message boxes',
      description:
        "A persisted, per-profile switch on Settings → Appearance that puts one decorative emoji beside a dialog's title. Turn it off and the same dialog says exactly the same words…",
      sourcePath: 'docs/features/design-system/dialog-emoji-decoration.md',
    },
    {
      id: 'design-system/dialog-wheel-scrolling',
      category: 'design-system',
      title: 'Dialog wheel and trackpad scrolling',
      description:
        "Desktop Material's floating dialogs accept vertical mouse-wheel and trackpad gestures anywhere over their scrollable content. Users no longer need to aim at the narrow…",
      sourcePath: 'docs/features/design-system/dialog-wheel-scrolling.md',
    },
    {
      id: 'design-system/dim-sum-surprise',
      category: 'design-system',
      title: 'The dim sum surprise',
      description:
        'Roughly one launch in ten, Desktop Material puts a small photograph of a Hong Kong dim sum dish in the bottom-left corner, names it in English and Traditional Chinese, and…',
      sourcePath: 'docs/features/design-system/dim-sum-surprise.md',
    },
    {
      id: 'design-system/documentation-pdf-edition',
      category: 'design-system',
      title: 'Read the documentation PDF / 閱讀 PDF 文件',
      description:
        'The documentation PDF is a phone-sized edition of the documentation and published wiki from one source revision. Its table of contents and bookmarks open articles directly, and…',
      sourcePath: 'docs/features/design-system/documentation-pdf-edition.md',
    },
    {
      id: 'design-system/documentation-reading-paths',
      category: 'design-system',
      title: 'Find the right feature guide / 搵啱功能指南',
      description:
        'Start with the task you need to finish. The public documentation groups feature guides by workflow and links to the complete wiki alongside them.',
      sourcePath: 'docs/features/design-system/documentation-reading-paths.md',
    },
    {
      id: 'design-system/editor-starting-points',
      category: 'design-system',
      title: 'Starting an editable draft',
      description:
        'Merge-conflict and interactive-rebase editors open with the actual conflict or commit list. Appearance and motion controls open with active values. These are existing-record…',
      sourcePath: 'docs/features/design-system/editor-starting-points.md',
    },
    {
      id: 'design-system/live-charts',
      category: 'design-system',
      title: 'Live charts / 即時圖表',
      description:
        'A reusable line chart for values that change while you watch, and its first use: Repository tools → Live memory chart, which shows the memory this window is using.',
      sourcePath: 'docs/features/design-system/live-charts.md',
    },
    {
      id: 'design-system/material-design-3-site',
      category: 'design-system',
      title: 'The Material Design 3 site',
      description:
        'The published site at is a full Material Design 3 rebuild of the landing page, the Cheap LFS guide, the Cheap LFS versus Git LFS atlas, and the documentation front end. It is a',
      sourcePath: 'docs/features/design-system/material-design-3-site.md',
    },
    {
      id: 'design-system/material-ripple-and-theme-reveal',
      category: 'design-system',
      title: 'Material ripple state layer and theme reveal pulse',
      description:
        "Desktop Material mirrors the Desktop Material v2.dc.html prototype's two app-wide motion primitives:",
      sourcePath:
        'docs/features/design-system/material-ripple-and-theme-reveal.md',
    },
    {
      id: 'design-system/md3-shell',
      category: 'design-system',
      title: 'The Material Design 3 shell — removed',
      description:
        'This article is a record of something that is not in the application. It is kept so the removal reads as a decision rather than an oversight, and so the next person who finds a…',
      sourcePath: 'docs/features/design-system/md3-shell.md',
    },
    {
      id: 'design-system/motion-settings',
      category: 'design-system',
      title: 'Motion settings / 動態設定',
      description:
        "Motion is an appearance value. A person chooses a level, a speed and which surfaces animate, and the calmer of that choice and the operating system's reduced-motion setting…",
      sourcePath: 'docs/features/design-system/motion-settings.md',
    },
    {
      id: 'design-system/narration-assets',
      category: 'design-system',
      title: 'Recorded narration + melody assets',
      description:
        'Wires the 244 pre-generated audio assets in app/static/audio/ into the optional audio runtime, so meaningful events can play a recorded human-style voice line and a composed…',
      sourcePath: 'docs/features/design-system/narration-assets.md',
    },
    {
      id: 'design-system/narrator-voice',
      category: 'design-system',
      title: 'Narrator voice',
      description:
        'Which voice reads app events aloud, chosen per language on Settings → Sound → Narrator. English and Cantonese pick separately, and either can be left to the app.',
      sourcePath: 'docs/features/design-system/narrator-voice.md',
    },
    {
      id: 'design-system/october-2026-contract-review',
      category: 'design-system',
      title: 'October 2026 feature contract review',
      description:
        'Reviewed on October 11, 2026 against Desktop Material source e20a3c8357bfdb2a1837f80b5a37ee5244d713cc. This review records required implementation and acceptance work. It does…',
      sourcePath: 'docs/features/design-system/october-2026-contract-review.md',
    },
    {
      id: 'design-system/offline-documentation-browser',
      category: 'design-system',
      title: 'Offline documentation browser',
      description:
        'The public documentation under docs, including every feature article and the published wiki snapshot, ships inside the desktop application. Help → Feature documentation (or the…',
      sourcePath:
        'docs/features/design-system/offline-documentation-browser.md',
    },
    {
      id: 'design-system/personal-vocabulary',
      category: 'design-system',
      title: 'Personal vocabulary',
      description:
        'A local JSON file that renames the words this app shows you. Load it from Settings → Appearance → Personal vocabulary. Nothing ships with it, nothing is uploaded, and until you…',
      sourcePath: 'docs/features/design-system/personal-vocabulary.md',
    },
    {
      id: 'design-system/provider-markup-renderer',
      category: 'design-system',
      title: 'Isolated provider-authored markup rendering',
      description:
        'Provider-authored Markdown is rendered as formatted content rather than printed as source text. One shared renderer serves release notes, pull request content, comments,…',
      sourcePath: 'docs/features/design-system/provider-markup-renderer.md',
    },
    {
      id: 'design-system/README',
      category: 'design-system',
      title: 'Design-system features / 設計系統功能',
      description: 'Choose colors and a profile logo / 揀顏色同個人檔案標誌',
      sourcePath: 'docs/features/design-system/README.md',
    },
    {
      id: 'design-system/repository-theme-music',
      category: 'design-system',
      title: 'Repository-themed music',
      description:
        "Every repository gets its own recognizable, looping background theme — without shipping or downloading a single audio file. A stable hash of the repository's identity seeds a…",
      sourcePath: 'docs/features/design-system/repository-theme-music.md',
    },
    {
      id: 'design-system/school-mode',
      category: 'design-system',
      title: 'School mode',
      description:
        'School mode is a persisted, user-renamable presentation lock in Settings → Appearance. It keeps the application in English and temporarily removes the language, playfulness,…',
      sourcePath: 'docs/features/design-system/school-mode.md',
    },
    {
      id: 'design-system/settings-explanations',
      category: 'design-system',
      title: 'Progressive settings explanations and provenance',
      description:
        'Desktop Material is adding one shared presentation contract for settings: every setting needs a full behavioral explanation behind progressive disclosure and a factual…',
      sourcePath: 'docs/features/design-system/settings-explanations.md',
    },
    {
      id: 'design-system/sfx-event-mapping',
      category: 'design-system',
      title: 'Distinct sound-effect event mapping',
      description:
        'Builds on the audio system to give each meaningful app event its own recognizable sound effect instead of routing everything through the shared commit / auto-commit cue. It…',
      sourcePath: 'docs/features/design-system/sfx-event-mapping.md',
    },
    {
      id: 'design-system/shared-link-embed',
      category: 'design-system',
      title: 'Shared-link preview graphic',
      description:
        'Desktop Material publishes one product-specific social preview at the repository root and one byte-identical served copy for the documentation site. The image shows the real…',
      sourcePath: 'docs/features/design-system/shared-link-embed.md',
    },
    {
      id: 'design-system/status-hub',
      category: 'design-system',
      title: 'Status Hub projection',
      description:
        "The existing Agents sidebar is the desktop surface for the current repository's agent-session fleet. It shows a compact status line supplied by a main-process Status Hub…",
      sourcePath: 'docs/features/design-system/status-hub.md',
    },
    {
      id: 'design-system/surface-locks',
      category: 'design-system',
      title: 'Surface locks / 版面鎖',
      description:
        'A for-fun password or one-time-password speed bump on a tab, a tab group, or any appearance value. Off by default, opt-in per surface, and never described as security.',
      sourcePath: 'docs/features/design-system/surface-locks.md',
    },
    {
      id: 'design-system/tone-funny-level',
      category: 'design-system',
      title: 'Tone: the per-language funny-level sliders',
      description:
        "Two independent sliders — one for English, one for Cantonese — set how playful the app's copy reads, from 1 (fully serious) to 5 (maximum playfulness). They live on Settings →…",
      sourcePath: 'docs/features/design-system/tone-funny-level.md',
    },
    {
      id: 'design-system/universal-feature-completeness-inventory',
      category: 'design-system',
      title: 'Universal-feature completeness inventory',
      description:
        "The universal-feature completeness inventory is the repository's explicit map from each required user-facing feature to each user-facing surface that must ship it. It prevents…",
      sourcePath:
        'docs/features/design-system/universal-feature-completeness-inventory.md',
    },
    {
      id: 'design-system/unlock-ladder',
      category: 'design-system',
      title: 'Unlock ladder / 解鎖梯',
      description:
        'The lockout ladder is a wait-recovery surface. It gives a locked-out person a bounded activity that may clear the current waiting state, while leaving the credential and the…',
      sourcePath: 'docs/features/design-system/unlock-ladder.md',
    },
    {
      id: 'design-system/use-menus-and-overlays',
      category: 'design-system',
      title:
        'Use keyboard shortcuts and contextual controls / 用快捷鍵同情境控制項',
      description:
        'Open a menu from the control or item that owns the action. Read the shortcut shown beside the command when one is available. The command palette can find named actions and take…',
      sourcePath: 'docs/features/design-system/use-menus-and-overlays.md',
    },
    {
      id: 'design-system/wiki-documentation-sync',
      category: 'design-system',
      title: 'Find and verify the published wiki / 搵同驗證已發佈 Wiki',
      description:
        'The complete wiki snapshot brings each published wiki article into the documentation. Open the index to find the source articles and their corresponding rendered guides. The…',
      sourcePath: 'docs/features/design-system/wiki-documentation-sync.md',
    },
    {
      id: 'github-desktop-demand-backlog',
      category: 'root',
      title: 'GitHub Desktop demand backlog coverage',
      description:
        'This ledger maps the 30 user-demand statements in the supplied research brief to their Desktop Material implementation and feature contract. Complete means the behavior is…',
      sourcePath: 'docs/features/github-desktop-demand-backlog.md',
    },
    {
      id: 'identity-and-workspace/about-build-provenance',
      category: 'identity-and-workspace',
      title:
        'About: build commit, code name and the free note / 關於：組建來源、代號同免費聲明',
      description:
        'Help → About Desktop Material now says which commit the running build was made from, and states that the app is free.',
      sourcePath:
        'docs/features/identity-and-workspace/about-build-provenance.md',
    },
    {
      id: 'identity-and-workspace/add-an-account-during-a-task',
      category: 'identity-and-workspace',
      title: 'Add an account while choosing a subtree / 揀子樹時新增帳戶',
      description:
        'When the Add subtree picker needs a GitHub account to browse repositories, choose the GitHub.com or GitHub Enterprise tab and use Sign in. The picker opens the existing…',
      sourcePath:
        'docs/features/identity-and-workspace/add-an-account-during-a-task.md',
    },
    {
      id: 'identity-and-workspace/always-show-worktree-list',
      category: 'identity-and-workspace',
      title: 'Always show worktree list / 永遠顯示工作樹清單',
      description:
        'Ported from GitHub Desktop 3.6.7 (upstream desktop/desktop#22898).',
      sourcePath:
        'docs/features/identity-and-workspace/always-show-worktree-list.md',
    },
    {
      id: 'identity-and-workspace/authenticator-and-qr-registration',
      category: 'identity-and-workspace',
      title: 'The built-in authenticator and QR pairing / 內置驗證器同 QR 配對',
      description:
        'Desktop Material ships its own TOTP authenticator: a place to register and keep second factors for whatever accounts the user likes, and to read live codes without reaching for…',
      sourcePath:
        'docs/features/identity-and-workspace/authenticator-and-qr-registration.md',
    },
    {
      id: 'identity-and-workspace/branch-switcher-workflows',
      category: 'identity-and-workspace',
      title: 'Branch switcher workflows',
      description:
        'The branch sheet combines local and remote branches with text filtering, recent branches, default-branch context, activity/alphabetical sorting, and explicit hidden/solo…',
      sourcePath:
        'docs/features/identity-and-workspace/branch-switcher-workflows.md',
    },
    {
      id: 'identity-and-workspace/collection-bulk-and-regex-safety',
      category: 'identity-and-workspace',
      title: 'Collection bulk actions and regex safety',
      description:
        'Desktop Material gives collection search fields one shared fuzzy, substring, and regular-expression contract. A tracked registry maps each real search input to a stable surface…',
      sourcePath:
        'docs/features/identity-and-workspace/collection-bulk-and-regex-safety.md',
    },
    {
      id: 'identity-and-workspace/data-folders',
      category: 'identity-and-workspace',
      title: 'Choose profile and export folders',
      description:
        'Open Settings → Advanced to choose where the Windows desktop application keeps its profile and where new export dialogs start.',
      sourcePath: 'docs/features/identity-and-workspace/data-folders.md',
    },
    {
      id: 'identity-and-workspace/multiple-accounts-and-repository-identity',
      category: 'identity-and-workspace',
      title: 'Multiple accounts and repository identity',
      description:
        'Desktop Material can retain multiple GitHub.com identities, multiple accounts on one Enterprise host, and GitLab or Bitbucket identities. Account metadata is stored separately…',
      sourcePath:
        'docs/features/identity-and-workspace/multiple-accounts-and-repository-identity.md',
    },
    {
      id: 'identity-and-workspace/owner-scoped-appearance-and-history',
      category: 'identity-and-workspace',
      title: 'Owner-scoped appearance and history',
      description:
        'Desktop Material attaches appearance controls to the element that owns the setting. Shift+right-click, the keyboard Context Menu key, or Shift+F10 opens an anchored editor…',
      sourcePath:
        'docs/features/identity-and-workspace/owner-scoped-appearance-and-history.md',
    },
    {
      id: 'identity-and-workspace/README',
      category: 'identity-and-workspace',
      title: 'Identity and workspace features / 身分同工作區功能',
      description: 'Add an account while choosing a subtree / 揀子樹時新增帳戶',
      sourcePath: 'docs/features/identity-and-workspace/README.md',
    },
    {
      id: 'identity-and-workspace/repository-pane-docking',
      category: 'identity-and-workspace',
      title: 'Arrange the Changes and History panes',
      description:
        'Open a repository, select Changes or History, and use Arrange workspace panes on the navigation rail. The list and details become dockable. Drag a pane tab onto an edge to…',
      sourcePath:
        'docs/features/identity-and-workspace/repository-pane-docking.md',
    },
    {
      id: 'identity-and-workspace/repository-sidebar-and-pinning',
      category: 'identity-and-workspace',
      title: 'Repository sidebar and pinning',
      description:
        'The repository sheet is a searchable workspace switcher rather than a flat recent list. It groups pinned repositories first, can show or hide the Recent group, and keeps…',
      sourcePath:
        'docs/features/identity-and-workspace/repository-sidebar-and-pinning.md',
    },
    {
      id: 'identity-and-workspace/scheduled-settings',
      category: 'identity-and-workspace',
      title: 'Scheduled language, appearance, and external settings',
      description:
        'Desktop Material can apply a settings value during a local date-and-time window. A rule can change the language presentation, theme, and appearance customizations together or…',
      sourcePath: 'docs/features/identity-and-workspace/scheduled-settings.md',
    },
    {
      id: 'identity-and-workspace/settings-browser-tabs',
      category: 'identity-and-workspace',
      title: 'Browser-style settings tabs',
      description:
        'Global Settings, Repository Settings, and Stash Manager use the same horizontal browser-style tab surface. Each page has a stable identity, a visible active state, a close…',
      sourcePath:
        'docs/features/identity-and-workspace/settings-browser-tabs.md',
    },
    {
      id: 'identity-and-workspace/settings-search',
      category: 'identity-and-workspace',
      title: 'Settings search / 設定搜尋',
      description:
        "A search box at the top of the Settings (Preferences) dialog's left rail lets you find a setting by name, description, or keyword across every tab, and jump straight to the tab…",
      sourcePath: 'docs/features/identity-and-workspace/settings-search.md',
    },
    {
      id: 'identity-and-workspace/settings-tab-docking',
      category: 'identity-and-workspace',
      title: 'Settings tab docking',
      description:
        'Repository Settings and application Settings use the same browser-style tab strip. The strip can be docked on the left, top, bottom, or right of its content. Left is the…',
      sourcePath:
        'docs/features/identity-and-workspace/settings-tab-docking.md',
    },
    {
      id: 'identity-and-workspace/support-tickets',
      category: 'identity-and-workspace',
      title:
        'Support Tickets: the local recovery desk / Support Tickets：本機支援櫃檯',
      description:
        'Desktop Material ships several for-fun locks — a tab a user can put behind a password, an appearance property behind an OTP, the renamable presentation lock in settings. Every…',
      sourcePath: 'docs/features/identity-and-workspace/support-tickets.md',
    },
    {
      id: 'identity-and-workspace/tab-groups',
      category: 'identity-and-workspace',
      title: 'Tab groups',
      description:
        'Repository tabs can be collected into named, colored groups. A group is an organizational label over the existing strip: it never changes what a tab does, never closes a tab,…',
      sourcePath: 'docs/features/identity-and-workspace/tab-groups.md',
    },
    {
      id: 'identity-and-workspace/tab-overflow-dropdown',
      category: 'identity-and-workspace',
      title: 'Tab-strip overflow dropdown',
      description:
        'When more repository tabs are open than the strip can show, the tabs that do not fit move into a "more tabs" dropdown instead of being clipped or reachable only by horizontal…',
      sourcePath:
        'docs/features/identity-and-workspace/tab-overflow-dropdown.md',
    },
    {
      id: 'identity-and-workspace/tab-strip-settings-commit-chip',
      category: 'identity-and-workspace',
      title: 'Tab-strip settings commit chip',
      description:
        "The repository tab strip's trailing cluster carries the signature per-account settings-repo feedback from the v2 design: a persistent commit chip, a Settings-history entry…",
      sourcePath:
        'docs/features/identity-and-workspace/tab-strip-settings-commit-chip.md',
    },
    {
      id: 'identity-and-workspace/workspace-setup',
      category: 'identity-and-workspace',
      title: 'Set up your workspace',
      description:
        'After completing the welcome flow, use Workspace setup to configure your workspace. Open Workspace setup from the command palette at any time to resume or revisit it.',
      sourcePath: 'docs/features/identity-and-workspace/workspace-setup.md',
    },
    {
      id: 'integrations/actions-workflow-manager',
      category: 'integrations',
      title: 'Actions workflow manager',
      description:
        'The Workflows tab of the Actions view lists every workflow in the repository, with a switch per row to enable or disable it, a filter bar wired to the full regex builder, and —…',
      sourcePath: 'docs/features/integrations/actions-workflow-manager.md',
    },
    {
      id: 'integrations/app-hosted-browser',
      category: 'integrations',
      title: 'App-hosted browser',
      description:
        'Desktop Material can open browser-bound HTTP and HTTPS links in a dedicated app-hosted window instead of always handing them to the system browser. The window supplies a URL…',
      sourcePath: 'docs/features/integrations/app-hosted-browser.md',
    },
    {
      id: 'integrations/automated-updates-and-release-notes',
      category: 'integrations',
      title: 'Automated update build status and release notes',
      description:
        'Desktop Material distinguishes an available Windows update from a newer commit that GitHub Actions is still packaging. Automated GitHub Releases also explain which exact…',
      sourcePath:
        'docs/features/integrations/automated-updates-and-release-notes.md',
    },
    {
      id: 'integrations/broad-editor-support',
      category: 'integrations',
      title: 'Broad editor support',
      description:
        "Desktop Material's supported Windows catalog includes Visual Studio Code/VSCodium variants, JetBrains IDEs, Sublime Text, Vim/Neovim front ends, and other Windows editors.…",
      sourcePath: 'docs/features/integrations/broad-editor-support.md',
    },
    {
      id: 'integrations/browser-extension-downloads',
      category: 'integrations',
      title: 'Browser-extension download handoff',
      description:
        'Desktop Material now owns the Windows desktop surfaces, a checked-in unpacked browser-extension entry, and a bounded native-messaging contract for a browser-extension download…',
      sourcePath: 'docs/features/integrations/browser-extension-downloads.md',
    },
    {
      id: 'integrations/build-run-output-controls',
      category: 'integrations',
      title: 'Build & Run output controls',
      description:
        'The Build & Run log panel keeps long-running compiler and test output readable without changing or discarding the underlying stream. Three header controls let the user jump to…',
      sourcePath: 'docs/features/integrations/build-run-output-controls.md',
    },
    {
      id: 'integrations/copilot-account-settings-and-quota',
      category: 'integrations',
      title: 'Copilot account settings and quota',
      description:
        'Copilot model choices and usage snapshots are scoped to the signed-in account that owns them. The Preferences surface keeps account identity, model choices, and usage data…',
      sourcePath:
        'docs/features/integrations/copilot-account-settings-and-quota.md',
    },
    {
      id: 'integrations/copilot-commit-message-controls',
      category: 'integrations',
      title: 'Copilot commit-message controls',
      description:
        'Eligible signed-in users can ask Copilot to draft a commit title and optional description from the currently included diff. The generated marker is cleared as soon as the user…',
      sourcePath:
        'docs/features/integrations/copilot-commit-message-controls.md',
    },
    {
      id: 'integrations/custom-git-command-presets',
      category: 'integrations',
      title: 'Custom Git command presets',
      description:
        'Repository Tools provides a controlled extensibility point for commands that are useful to a team member but too personal or specialized for a permanent toolbar button. A…',
      sourcePath: 'docs/features/integrations/custom-git-command-presets.md',
    },
    {
      id: 'integrations/duplicate-open-guard',
      category: 'integrations',
      title: 'Duplicate-open guard',
      description:
        'Handing a path to something outside Desktop Material — an external editor, a terminal, the file manager, or the system default application — spawns a process, and none of those…',
      sourcePath: 'docs/features/integrations/duplicate-open-guard.md',
    },
    {
      id: 'integrations/editor-discovery-and-one-click-opening',
      category: 'integrations',
      title: 'Editor discovery and one-click opening',
      description:
        'Desktop Material discovers a broad curated set of installed Windows editors, including Visual Studio Code/VSCodium variants, JetBrains IDEs, Sublime Text, and Vim/Neovim front…',
      sourcePath:
        'docs/features/integrations/editor-discovery-and-one-click-opening.md',
    },
    {
      id: 'integrations/encode-and-decode-base64-text',
      category: 'integrations',
      title: 'Encode and decode Base64 text / 編碼同解碼 Base64 文字',
      description:
        'In Repository Tools → File converter, open Base64 text. Paste UTF-8 text, choose Standard, URL-safe, or MIME, and review the output. MIME wraps at 76 characters. Use Padding…',
      sourcePath: 'docs/features/integrations/encode-and-decode-base64-text.md',
    },
    {
      id: 'integrations/extensions',
      category: 'integrations',
      title: 'Extensions / 擴充功能',
      description:
        'Repository tools → Extensions runs small add-on programs on the selected repository. An extension is a folder with a manifest. It runs as its own process, so it can be written…',
      sourcePath: 'docs/features/integrations/extensions.md',
    },
    {
      id: 'integrations/gh-cli-push-fallback',
      category: 'integrations',
      title: 'GitHub CLI push credential fallback',
      description:
        'When a push to an organization-owned GitHub or GitHub Enterprise Server (GHES) repository is rejected for authentication reasons, Desktop Material can retry the push exactly…',
      sourcePath: 'docs/features/integrations/gh-cli-push-fallback.md',
    },
    {
      id: 'integrations/github-api-functions',
      category: 'integrations',
      title: 'Repository-bound GitHub API functions',
      description:
        'Desktop Material automatically adds a small set of safe, read-only GitHub API functions to an eligible repository the first time its API functions surface is opened. The…',
      sourcePath: 'docs/features/integrations/github-api-functions.md',
    },
    {
      id: 'integrations/github-oauth-login',
      category: 'integrations',
      title: 'GitHub OAuth login',
      description:
        'Desktop Material uses the same GitHub OAuth request shape as the upstream GitHub Desktop client. The authorization request supplies the registered client ID, bounded feature…',
      sourcePath: 'docs/features/integrations/github-oauth-login.md',
    },
    {
      id: 'integrations/github-packages-explorer',
      category: 'integrations',
      title: 'Per-repository GitHub Packages explorer',
      description:
        "Desktop Material exposes GitHub Packages beside Releases in the selected repository's Distribution surface. The explorer keeps the repository's chosen GitHub account and…",
      sourcePath: 'docs/features/integrations/github-packages-explorer.md',
    },
    {
      id: 'integrations/gitlab-merge-request',
      category: 'integrations',
      title: 'GitLab merge requests',
      description:
        'Desktop Material can create, review, and manage GitLab merge requests natively for a repository whose selected account is a GitLab or self-hosted GitLab account, without…',
      sourcePath: 'docs/features/integrations/gitlab-merge-request.md',
    },
    {
      id: 'integrations/global-ignore-management',
      category: 'integrations',
      title: 'Global ignore management',
      description:
        "Open Settings → Git → Global ignore to manage rules that should apply to every local repository. Desktop Material reads Git's effective core.excludesFile; when none is…",
      sourcePath: 'docs/features/integrations/global-ignore-management.md',
    },
    {
      id: 'integrations/local-actions-runner',
      category: 'integrations',
      title: 'Local GitHub Actions runner',
      description:
        "Run a repository's GitHub Actions workflows on your own machine before pushing, using act driving Docker. The feature discovers and parses the workflows under…",
      sourcePath: 'docs/features/integrations/local-actions-runner.md',
    },
    {
      id: 'integrations/local-ai-build-fix',
      category: 'integrations',
      title: 'Local AI build repair with Codex or OpenCode',
      description:
        'Desktop Material can hand a failed Build & Run stage, or a free-form repository request, to either the Codex CLI or OpenCode. The provider choice is stored with that repository…',
      sourcePath: 'docs/features/integrations/local-ai-build-fix.md',
    },
    {
      id: 'integrations/local-file-converter',
      category: 'integrations',
      title: 'Local file converter',
      description:
        'Desktop Material is establishing a local file-converter workspace for files a person chooses from their own machine. The workspace must identify source bytes before offering a…',
      sourcePath: 'docs/features/integrations/local-file-converter.md',
    },
    {
      id: 'integrations/minecraft-servers',
      category: 'integrations',
      title: 'Minecraft servers / Minecraft 伺服器',
      description:
        'Repository tools → Minecraft servers keeps the Minecraft servers you run on this computer in one place: the EULA step, a start and stop switch, and a live console with a…',
      sourcePath: 'docs/features/integrations/minecraft-servers.md',
    },
    {
      id: 'integrations/ollama-model-manager',
      category: 'integrations',
      title: 'Ollama model manager',
      description:
        'Desktop Material manages an Ollama provider without exposing the native API as a free-form request editor. There are two ways in.',
      sourcePath: 'docs/features/integrations/ollama-model-manager.md',
    },
    {
      id: 'integrations/one-click-editor-actions',
      category: 'integrations',
      title: 'One-click editor actions',
      description:
        'The selected external editor is one action away from repository rows, the Changes empty state, changed-file context menus, conflict rows, and the diff header. File actions pass…',
      sourcePath: 'docs/features/integrations/one-click-editor-actions.md',
    },
    {
      id: 'integrations/README',
      category: 'integrations',
      title: 'Integrations / 整合',
      description: 'Encode and decode Base64 text / 編碼同解碼 Base64 文字',
      sourcePath: 'docs/features/integrations/README.md',
    },
    {
      id: 'integrations/repository-releases-dashboard',
      category: 'integrations',
      title: 'Repository Releases dashboard',
      description:
        'Open Releases from a GitHub repository rail to search and status-filter the bounded loaded catalog, select a release, inspect metadata and assets, or enter the existing…',
      sourcePath: 'docs/features/integrations/repository-releases-dashboard.md',
    },
    {
      id: 'integrations/root-windows-dependency-fetcher',
      category: 'integrations',
      title: 'Root Windows dependency fetcher / 根目錄 Windows 依賴擷取器',
      description:
        'The repository root now carries download-dependencies.bat, a one-click, repeatable preparation path for a clean Windows checkout. It accepts /s, --silent, or SILENT=1; silent…',
      sourcePath:
        'docs/features/integrations/root-windows-dependency-fetcher.md',
    },
    {
      id: 'integrations/self-hosted-runner-manager',
      category: 'integrations',
      title: 'Self-hosted GitHub Actions runner manager',
      description:
        'Desktop Material can set up and control a repository-scoped GitHub Actions runner on the Windows computer that is running the app. The manager lives in the repository Actions…',
      sourcePath: 'docs/features/integrations/self-hosted-runner-manager.md',
    },
    {
      id: 'integrations/self-hosted-windows-dependency-bootstrap',
      category: 'integrations',
      title: 'Self-hosted Windows dependency bootstrap',
      description:
        'Every self-hosted Windows job bootstraps its declared dependencies before it builds, tests, packages, or publishes. A warm runner may reuse compatible tools and exact…',
      sourcePath:
        'docs/features/integrations/self-hosted-windows-dependency-bootstrap.md',
    },
    {
      id: 'integrations/sketch-pad',
      category: 'integrations',
      title: 'Drawing and image annotation',
      description:
        'Open Repository tools → Sketch pad for the blank board. To mark a local PNG, JPEG or WebP, choose Annotate a local image. In an added, deleted or side-by-side image diff,…',
      sourcePath: 'docs/features/integrations/sketch-pad.md',
    },
    {
      id: 'integrations/ssh-working-copy-and-remote-clone',
      category: 'integrations',
      title: 'SSH working copies and remote clone',
      description:
        'Repository Settings → Remote includes an SSH Working Copy manager for a canonical checkout on a chosen host. After saving and testing non-secret host metadata, a user can clone…',
      sourcePath:
        'docs/features/integrations/ssh-working-copy-and-remote-clone.md',
    },
    {
      id: 'integrations/start-with-an-empty-editor',
      category: 'integrations',
      title: 'Start a new editor document / 開新編輯文件',
      description:
        'Open Drawing Studio for a blank drawing or image annotation. Use quicktype Studio when you already have JSON or schema input and want generated model code. Each guide lists the…',
      sourcePath: 'docs/features/integrations/start-with-an-empty-editor.md',
    },
    {
      id: 'integrations/virtual-disk-planner',
      category: 'integrations',
      title: 'Virtual disk planner / 虛擬磁碟計劃器',
      description:
        'Repository tools → Virtual disk planner checks a Windows virtual disk operation and shows the exact diskpart script for it.',
      sourcePath: 'docs/features/integrations/virtual-disk-planner.md',
    },
    {
      id: 'integrations/web-panel-public-link',
      category: 'integrations',
      title:
        'Minecraft web panel, free public link and Discord webhook / Minecraft 網頁面板、免費公開連結同 Discord',
      description:
        'Repository tools → Minecraft servers → Web panel serves a small panel for your local Minecraft servers, can give it a free public link with one click, and can tell a Discord…',
      sourcePath: 'docs/features/integrations/web-panel-public-link.md',
    },
    {
      id: 'integrations/windows-explorer-context-menu',
      category: 'integrations',
      title: 'Windows Explorer context menu and quick-action window',
      description:
        'Adds Desktop Material actions to the File Explorer right-click menu on folders and folder backgrounds, and gives those actions a small dedicated window instead of booting the…',
      sourcePath: 'docs/features/integrations/windows-explorer-context-menu.md',
    },
    {
      id: 'integrations/windows-only-platform-support',
      category: 'integrations',
      title: 'Windows-only product support',
      description:
        'Desktop Material is a Windows-only application. Windows is its only supported runtime, build, packaging, installer, release, and end-to-end acceptance environment. Source…',
      sourcePath: 'docs/features/integrations/windows-only-platform-support.md',
    },
    {
      id: 'integrations/wsl-aware-editor-opening',
      category: 'integrations',
      title: 'WSL-aware editor opening',
      description:
        'On Windows, installed Visual Studio Code editions gain one editor choice per detected Windows Subsystem for Linux distribution, for example Visual Studio Code — WSL: Ubuntu.…',
      sourcePath: 'docs/features/integrations/wsl-aware-editor-opening.md',
    },
    {
      id: 'linux-tui/architecture-and-persistence',
      category: 'linux-tui',
      title: 'TUI architecture and XDG persistence',
      description: 'The terminal edition separates:',
      sourcePath: 'docs/features/linux-tui/architecture-and-persistence.md',
    },
    {
      id: 'linux-tui/cheap-lfs',
      category: 'linux-tui',
      title: 'Cheap LFS in the terminal edition',
      description:
        'The Linux-first terminal edition can inspect, create, verify, and restore the same desktop-material/cheap-lfs/v1 GitHub Release pointers as the Windows graphical edition. It is…',
      sourcePath: 'docs/features/linux-tui/cheap-lfs.md',
    },
    {
      id: 'linux-tui/cheap-lfs-git-wrapper',
      category: 'linux-tui',
      title: 'Cheap LFS-aware Git CLI wrapper',
      description:
        'github exposes an argv-preserving Git wrapper alongside the interactive TUI:',
      sourcePath: 'docs/features/linux-tui/cheap-lfs-git-wrapper.md',
    },
    {
      id: 'linux-tui/container',
      category: 'linux-tui',
      title: 'Linux TUI container',
      description:
        'Desktop Material TUI ships a minimal multi-stage tui/Dockerfile for users who prefer an isolated Linux runtime. The builder creates a wheel from the local checkout, installs…',
      sourcePath: 'docs/features/linux-tui/container.md',
    },
    {
      id: 'linux-tui/external-editor-and-version-history',
      category: 'linux-tui',
      title: 'TUI external editor and local version history',
      description:
        "Settings includes editable editor and terminal command preferences plus editor detection. The toolbar's Editor action opens the active repository with the chosen program. The…",
      sourcePath:
        'docs/features/linux-tui/external-editor-and-version-history.md',
    },
    {
      id: 'linux-tui/file-browser',
      category: 'linux-tui',
      title: 'Repository file browser',
      description:
        'The Files workspace tab is a first-class, terminal-native browser for the active repository. It lists the real working tree, filters paths locally, shows a bounded preview, and…',
      sourcePath: 'docs/features/linux-tui/file-browser.md',
    },
    {
      id: 'linux-tui/github-workflows',
      category: 'linux-tui',
      title: 'TUI GitHub workflows',
      description:
        "GitHub features use the installed gh executable. Authenticate outside the app with the GitHub CLI's normal device/browser flow:",
      sourcePath: 'docs/features/linux-tui/github-workflows.md',
    },
    {
      id: 'linux-tui/install-and-packaging',
      category: 'linux-tui',
      title: 'Linux TUI installation and packaging',
      description:
        'x86-64 or ARM64 GNU/Linux with glibc (musl is not currently compatible with',
      sourcePath: 'docs/features/linux-tui/install-and-packaging.md',
    },
    {
      id: 'linux-tui/interaction-and-accessibility',
      category: 'linux-tui',
      title: 'TUI interaction and accessibility',
      description:
        'Mouse support is enabled when the application starts. In a compatible terminal, a user can:',
      sourcePath: 'docs/features/linux-tui/interaction-and-accessibility.md',
    },
    {
      id: 'linux-tui/language-appearance-notifications',
      category: 'linux-tui',
      title: 'TUI language, appearance, and notifications',
      description:
        'Settings persists exactly three application language modes:',
      sourcePath:
        'docs/features/linux-tui/language-appearance-notifications.md',
    },
    {
      id: 'linux-tui/README',
      category: 'linux-tui',
      title:
        'Linux TUI — revived August 2, 2026 / Linux TUI — 2026 年 8 月 2 日復活',
      description:
        "Desktop Material TUI is a separate terminal-native application built with Textual. It targets Linux first and shares the desktop edition's repository, Git, GitHub, search,…",
      sourcePath: 'docs/features/linux-tui/README.md',
    },
    {
      id: 'linux-tui/repositories-and-git',
      category: 'linux-tui',
      title: 'TUI repository and Git workflows',
      description: 'The repository rail supports:',
      sourcePath: 'docs/features/linux-tui/repositories-and-git.md',
    },
    {
      id: 'linux-tui/repository-path-browser',
      category: 'linux-tui',
      title: 'Repository path browser and quoted paste',
      description:
        "The terminal edition's Open repository, Create repository, and Clone repository dialogs combine a real editable path field with a terminal-native folder browser. A user can…",
      sourcePath: 'docs/features/linux-tui/repository-path-browser.md',
    },
    {
      id: 'linux-tui/repository-tabs',
      category: 'linux-tui',
      title: 'Repository tabs and saved sessions',
      description:
        'Desktop Material TUI keeps every open repository in a persistent, profile-scoped tab session. The compact strip provides immediate switching; the Tabs workspace provides…',
      sourcePath: 'docs/features/linux-tui/repository-tabs.md',
    },
    {
      id: 'linux-tui/search-and-regex',
      category: 'linux-tui',
      title: 'TUI search and RE2',
      description:
        'Plain literal search is the default. A user must deliberately select fuzzy or regex mode. The shared search control keeps query, mode, case choice, RE2 flags, validation, and…',
      sourcePath: 'docs/features/linux-tui/search-and-regex.md',
    },
    {
      id: 'linux-tui/security-and-failure-modes',
      category: 'linux-tui',
      title: 'TUI security and failure modes',
      description:
        'Git, GitHub CLI, editor, and terminal launches use argument arrays with shell=False. NUL/control validation, explicit repository working directories, stdin policy, captured…',
      sourcePath: 'docs/features/linux-tui/security-and-failure-modes.md',
    },
    {
      id: 'linux-tui/verification',
      category: 'linux-tui',
      title: 'TUI verification',
      description: 'From tui/:',
      sourcePath: 'docs/features/linux-tui/verification.md',
    },
    {
      id: 'quality-and-reliability/background-git-reliability',
      category: 'quality-and-reliability',
      title: 'Background Git reliability',
      description:
        'Desktop Material contains two independent failures found in the July 31, 2026 production log so background maintenance cannot flood the notification stack or silently stop.',
      sourcePath:
        'docs/features/quality-and-reliability/background-git-reliability.md',
    },
    {
      id: 'quality-and-reliability/bug-audit-2026-10-15',
      category: 'quality-and-reliability',
      title: 'Bug audit, October 15, 2026',
      description:
        'Fifteen bounded fixes were reviewed and pushed individually to main. No new configuration is needed. These are source and focused regression results, not an installed-release…',
      sourcePath:
        'docs/features/quality-and-reliability/bug-audit-2026-10-15.md',
    },
    {
      id: 'quality-and-reliability/canonical-remote-preflight-warning',
      category: 'quality-and-reliability',
      title: 'Canonical remote preflight warning',
      description:
        "Network mutations that depend on a GitHub repository association now fail closed when Desktop Material cannot prove the configured remote's canonical destination. Instead of…",
      sourcePath:
        'docs/features/quality-and-reliability/canonical-remote-preflight-warning.md',
    },
    {
      id: 'quality-and-reliability/central-diagnostic-logging',
      category: 'quality-and-reliability',
      title: 'Central diagnostic logging',
      description:
        'Desktop Material can keep logs locally, send them to a self-hosted diagnostic server, or do both. Local-only remains the default. Operators select the destination, optional…',
      sourcePath:
        'docs/features/quality-and-reliability/central-diagnostic-logging.md',
    },
    {
      id: 'quality-and-reliability/git-hook-execution',
      category: 'quality-and-reliability',
      title: 'Git hook execution environment',
      description:
        "Desktop Material runs a repository's own Git hooks (pre-commit, commit-msg, pre-push, …) through a proxy so a hook that expects a login shell environment behaves the same way…",
      sourcePath: 'docs/features/quality-and-reliability/git-hook-execution.md',
    },
    {
      id: 'quality-and-reliability/git-operation-auto-fix',
      category: 'quality-and-reliability',
      title: 'Git operation auto-fix',
      description:
        "Safe, recognized auto-fixes for common Git operation failures. A pure decision module classifies a failed operation's error text into a known fixable case, proposes a…",
      sourcePath:
        'docs/features/quality-and-reliability/git-operation-auto-fix.md',
    },
    {
      id: 'quality-and-reliability/maintain-public-project-records',
      category: 'quality-and-reliability',
      title: 'Find and maintain public project records / 搵同整理公開專案記錄',
      description:
        'Use the README links for installation, current features, development, and receipts. The project roadmap records planned and accepted work, and the handoff records exact source,…',
      sourcePath:
        'docs/features/quality-and-reliability/maintain-public-project-records.md',
    },
    {
      id: 'quality-and-reliability/native-large-repository-handling',
      category: 'quality-and-reliability',
      title: 'Native large-repository handling',
      description:
        'Root causes for this feature were found live on a 211k-file repository, where background Git maintenance, stale locks, deleted-directory polling, and a slow first git status…',
      sourcePath:
        'docs/features/quality-and-reliability/native-large-repository-handling.md',
    },
    {
      id: 'quality-and-reliability/no-op-render-update-suppression',
      category: 'quality-and-reliability',
      title: 'No-op renderer update suppression',
      description:
        'Changes and History share compare-form state. Selecting either repository section used to send showBranchList: false after every section change, even when the branch list was…',
      sourcePath:
        'docs/features/quality-and-reliability/no-op-render-update-suppression.md',
    },
    {
      id: 'quality-and-reliability/observed-user-initiated-operations',
      category: 'quality-and-reliability',
      title: 'Observed user-initiated operations',
      description:
        'A promise that nobody watches cannot report its own failure. This document describes why a rejected Push origin could surface as a generic "a background action stopped…',
      sourcePath:
        'docs/features/quality-and-reliability/observed-user-initiated-operations.md',
    },
    {
      id: 'quality-and-reliability/peer-closed-stream-writes',
      category: 'quality-and-reliability',
      title: 'Peer-closed stream writes',
      description:
        'A write that finishes after the thing on the other end already went away is a routine event, not a crash. This document describes how Desktop Material contains that class of…',
      sourcePath:
        'docs/features/quality-and-reliability/peer-closed-stream-writes.md',
    },
    {
      id: 'quality-and-reliability/portable-companions',
      category: 'quality-and-reliability',
      title: 'Portable Windows companions',
      description:
        'The Windows release packaging workflow builds two standalone x64 executables.',
      sourcePath:
        'docs/features/quality-and-reliability/portable-companions.md',
    },
    {
      id: 'quality-and-reliability/progressive-lazy-loading',
      category: 'quality-and-reliability',
      title: 'Progressive asynchronous loading',
      description:
        'Desktop Material paints and reveals its usable application shell before optional startup work finishes. Expensive repository sections are downloaded and evaluated only when…',
      sourcePath:
        'docs/features/quality-and-reliability/progressive-lazy-loading.md',
    },
    {
      id: 'quality-and-reliability/push-did-not-reach-remote-banner',
      category: 'quality-and-reliability',
      title:
        'Push did not reach the remote: a banner with Try again / 推送去唔到遠端：有「再試」嘅橫額',
      description:
        'When a push you started cannot reach its remote at all, Desktop Material now shows a banner that says your commits are safe and offers Try again. Before this, the same failure…',
      sourcePath:
        'docs/features/quality-and-reliability/push-did-not-reach-remote-banner.md',
    },
    {
      id: 'quality-and-reliability/README',
      category: 'quality-and-reliability',
      title: 'Quality and reliability / 品質同可靠性',
      description: 'Record a built workflow / 錄低已建置工作流程',
      sourcePath: 'docs/features/quality-and-reliability/README.md',
    },
    {
      id: 'quality-and-reliability/record-built-workflows',
      category: 'quality-and-reliability',
      title: 'Record a built workflow / 錄低已建置工作流程',
      description:
        'Start from the release source or exact built artifact and an isolated profile. Write down the action and observable result to demonstrate. Use synthetic data, and review the…',
      sourcePath:
        'docs/features/quality-and-reliability/record-built-workflows.md',
    },
    {
      id: 'quality-and-reliability/release-identity',
      category: 'quality-and-reliability',
      title: 'Read the identity of a release / 讀取發佈版本身份',
      description:
        'Open the selected release and record its version and source tag. The Windows release workflow can assign an unused bilingual dim-sum name when it finds the matching public…',
      sourcePath: 'docs/features/quality-and-reliability/release-identity.md',
    },
    {
      id: 'quality-and-reliability/renderer-startup-bundle-safety',
      category: 'quality-and-reliability',
      title: 'Renderer startup bundle safety',
      description:
        "Desktop Material's Windows renderer must mount its React root before the main window is shown. A Node-oriented dependency that is concatenated into the browser bundle can fail…",
      sourcePath:
        'docs/features/quality-and-reliability/renderer-startup-bundle-safety.md',
    },
    {
      id: 'quality-and-reliability/responsiveness-and-resource-lifecycle',
      category: 'quality-and-reliability',
      title: 'Responsiveness and resource lifecycle',
      description:
        'Desktop Material bounds repeated background work and releases resources at the same lifecycle boundary that created them. The behavior is automatic; it adds no preference,…',
      sourcePath:
        'docs/features/quality-and-reliability/responsiveness-and-resource-lifecycle.md',
    },
    {
      id: 'quality-and-reliability/root-renderer-resource-lifecycle',
      category: 'quality-and-reliability',
      title: 'Root renderer resource lifecycle',
      description:
        'The root App owns every long-lived renderer subscription and polling timer it starts. Store, updater, drag-manager, and IPC listeners are collected in one CompositeDisposable;…',
      sourcePath:
        'docs/features/quality-and-reliability/root-renderer-resource-lifecycle.md',
    },
    {
      id: 'quality-and-reliability/single-flight-actions',
      category: 'quality-and-reliability',
      title: 'Single-flight user actions',
      description:
        'Desktop Material prevents a rapid double-click, repeated Enter or Space key, or a second control from starting the same consequential asynchronous action twice. The protection…',
      sourcePath:
        'docs/features/quality-and-reliability/single-flight-actions.md',
    },
    {
      id: 'quality-and-reliability/supply-chain-and-ci-hardening',
      category: 'quality-and-reliability',
      title: 'Supply-chain and CI hardening',
      description:
        "Desktop Material's continuous-integration workflow builds the Windows installers that users actually run, so what its jobs install, how its runs are scheduled, and how it…",
      sourcePath:
        'docs/features/quality-and-reliability/supply-chain-and-ci-hardening.md',
    },
    {
      id: 'quality-and-reliability/windows-startup-argument-parser',
      category: 'quality-and-reliability',
      title: 'Native-free Windows startup argument parsing',
      description:
        'Custom external integrations keep the parseCommandLineArgv(commandLine) interface, but parsing now runs in TypeScript without a native addon. Application Control blocking the…',
      sourcePath:
        'docs/features/quality-and-reliability/windows-startup-argument-parser.md',
    },
    {
      id: 'README',
      category: 'root',
      title: 'Desktop Material feature documentation',
      description:
        'Feature documents are grouped by the part of the product that owns the behavior. Each document covers the user workflow, persistence boundary, failure modes, security…',
      sourcePath: 'docs/features/README.md',
    },
    {
      id: 'reference/contributing/building-arm64',
      category: 'reference',
      title: 'Building Desktop for arm64',
      description:
        'Desktop can be built and run on arm64 (aarch64) hardware such as a Raspberry Pi 3.',
      sourcePath: 'docs/contributing/building-arm64.md',
    },
    {
      id: 'reference/contributing/engineering-values',
      category: 'reference',
      title: 'GitHub Desktop Engineering Values',
      description:
        "There's value in defining what we as shepherds of this project believe are important traits and practices. As we grow and welcome new members into our team it's beneficial to…",
      sourcePath: 'docs/contributing/engineering-values.md',
    },
    {
      id: 'reference/contributing/github-enterprise-auth-from-dev-build',
      category: 'reference',
      title: 'Authenticating GitHub Enterprise from a Desktop-dev Build',
      description:
        'Find or create an organization on the GHE instance that you are an owner of',
      sourcePath: 'docs/contributing/github-enterprise-auth-from-dev-build.md',
    },
    {
      id: 'reference/contributing/linting',
      category: 'reference',
      title: 'Linting',
      description: 'What is linting, anyways?',
      sourcePath: 'docs/contributing/linting.md',
    },
    {
      id: 'reference/contributing/linux-testing-and-you',
      category: 'reference',
      title: 'Linux Testing and You',
      description:
        "GitHub Desktop doesn't currently support Linux in an official capacity, but many in the community have already been experimenting and testing it on their preferred distributions.",
      sourcePath: 'docs/contributing/linux-testing-and-you.md',
    },
    {
      id: 'reference/contributing/README',
      category: 'reference',
      title: 'Desktop Material — contributing',
      description: 'building arm64',
      sourcePath: 'docs/contributing/README.md',
    },
    {
      id: 'reference/contributing/setup',
      category: 'reference',
      title: 'Development Environment Setup',
      description:
        "Desktop Material's graphical Electron edition is developed and accepted on Windows only:",
      sourcePath: 'docs/contributing/setup.md',
    },
    {
      id: 'reference/contributing/setup-linux',
      category: 'reference',
      title: 'Setting Up Development Dependencies on Linux',
      description: 'You will need to install these tools on your machine:',
      sourcePath: 'docs/contributing/setup-linux.md',
    },
    {
      id: 'reference/contributing/setup-macos',
      category: 'reference',
      title: 'Setting Up Development Dependencies on macOS',
      description: 'You will need to install these tools on your machine:',
      sourcePath: 'docs/contributing/setup-macos.md',
    },
    {
      id: 'reference/contributing/setup-windows',
      category: 'reference',
      title: 'Setting Up Development Dependencies on Windows',
      description: 'You will need to install these tools on your machine:',
      sourcePath: 'docs/contributing/setup-windows.md',
    },
    {
      id: 'reference/contributing/styleguide',
      category: 'reference',
      title: 'TypeScript Style Guide',
      description:
        'Most of our preferred style when writing typescript is configured in our .eslintrc.yml files.',
      sourcePath: 'docs/contributing/styleguide.md',
    },
    {
      id: 'reference/contributing/timeline-profile',
      category: 'reference',
      title: 'Profiling Desktop using the Chrome Developer Tools',
      description:
        'Sometimes performance issues are hard to identify and recreate. If you notice a regression and can reproduce it, you can use the Timeline tools in Chrome Dev Tools to take a…',
      sourcePath: 'docs/contributing/timeline-profile.md',
    },
    {
      id: 'reference/contributing/tooling',
      category: 'reference',
      title: 'Tooling Support for GitHub Desktop',
      description: 'Recommended packages:',
      sourcePath: 'docs/contributing/tooling.md',
    },
    {
      id: 'reference/contributing/troubleshooting',
      category: 'reference',
      title: 'Known Issues',
      description:
        "Here's a non-exhaustive list of environmental issues that you may encounter while working on GitHub Desktop:",
      sourcePath: 'docs/contributing/troubleshooting.md',
    },
    {
      id: 'reference/contributing/upgrading-dependencies',
      category: 'reference',
      title: 'Upgrading Dependencies',
      description:
        'This document outlines how we manage the dependencies that GitHub Desktop needs, as some need to be handled differently to others',
      sourcePath: 'docs/contributing/upgrading-dependencies.md',
    },
    {
      id: 'reference/contributing/working-with-packages',
      category: 'reference',
      title: 'Working with Packages',
      description:
        'As we are using yarn for managing packages, here are some helpful tips for whenever you need to work with them.',
      sourcePath: 'docs/contributing/working-with-packages.md',
    },
    {
      id: 'reference/handoff/2026-07-24-session',
      category: 'reference',
      title:
        'Session handoff — Cheap LFS test + feature wave + audio / 交接文件',
      description:
        'Date: 2026-07-24. This run used a fixed authenticated account. The workflow and its fallback preserved that account selection.',
      sourcePath: 'docs/handoff/2026-07-24-session.md',
    },
    {
      id: 'reference/handoff/README',
      category: 'reference',
      title: 'Desktop Material — handoff',
      description: '2026 07 24 session',
      sourcePath: 'docs/handoff/README.md',
    },
    {
      id: 'reference/installation',
      category: 'reference',
      title: 'Installing Desktop Material / 安裝 Desktop Material',
      description:
        'Desktop Material has two distinct runtime surfaces. The graphical Electron edition is supported on Windows only and publishes Windows x64 installers plus a Squirrel update…',
      sourcePath: 'docs/installation.md',
    },
    {
      id: 'reference/integrations/azure-devops',
      category: 'reference',
      title: 'Authenticating to Azure DevOps with GitHub Desktop',
      description:
        'GitHub Desktop now provides support for Git Credential Manager (GCM), which makes the task of authenticating to Azure DevOps repositories easy and secure. This feature can be…',
      sourcePath: 'docs/integrations/azure-devops.md',
    },
    {
      id: 'reference/integrations/bitbucket',
      category: 'reference',
      title: 'Authenticating to Bitbucket with GitHub Desktop',
      description:
        'GitHub Desktop now provides support for Git Credential Manager (GCM), which makes the task of authenticating to Bitbucket repositories easy and secure. This feature can be…',
      sourcePath: 'docs/integrations/bitbucket.md',
    },
    {
      id: 'reference/integrations/gitlab',
      category: 'reference',
      title: 'Authenticating to GitLab with GitHub Desktop',
      description:
        'GitHub Desktop now provides support for Git Credential Manager (GCM), which makes the task of authenticating to GitLab repositories easy and secure. This feature can be enabled…',
      sourcePath: 'docs/integrations/gitlab.md',
    },
    {
      id: 'reference/integrations/README',
      category: 'reference',
      title: 'Desktop Material — Integrations',
      description:
        'Integrations cover how the app connects to external services, editors, shells, and operating-system surfaces. Each document describes setup, authentication, failure modes, and…',
      sourcePath: 'docs/integrations/README.md',
    },
    {
      id: 'reference/known-issues',
      category: 'reference',
      title: 'Table of contents / 目錄',
      description: 'macOS',
      sourcePath: 'docs/known-issues.md',
    },
    {
      id: 'reference/learn-more/README',
      category: 'reference',
      title: 'Desktop Material — learn more',
      description: 'unreachable commits',
      sourcePath: 'docs/learn-more/README.md',
    },
    {
      id: 'reference/learn-more/unreachable-commits',
      category: 'reference',
      title: 'Reachable and Unreachable Commits',
      description:
        'In Git, every commit will have at least one parent commit except the very first. Additionally, a repository may have any number of branches that begin at any particular commit.…',
      sourcePath: 'docs/learn-more/unreachable-commits.md',
    },
    {
      id: 'reference/postman/README',
      category: 'reference',
      title: 'Desktop Material Postman collections',
      description:
        'Import the master collection for all product-owned HTTP endpoints, or import one category below.',
      sourcePath: 'docs/postman/README.md',
    },
    {
      id: 'reference/process/issue-triage',
      category: 'reference',
      title: 'Issue Triage',
      description:
        'This document describes how we triage issues in desktop/desktop.',
      sourcePath: 'docs/process/issue-triage.md',
    },
    {
      id: 'reference/process/labels',
      category: 'reference',
      title: 'Issue and Pull Request Labels',
      description:
        'This section outlines the labels currently used in the project, and adds context about what each label represents.',
      sourcePath: 'docs/process/labels.md',
    },
    {
      id: 'reference/process/metrics',
      category: 'reference',
      title: 'GitHub Desktop Metrics',
      description:
        "GitHub Desktop sends certain metrics to our analytics system, and we want you to understand what is being sent and why it's important to our ability to continue to improve the…",
      sourcePath: 'docs/process/metrics.md',
    },
    {
      id: 'reference/process/notes-for-contributors',
      category: 'reference',
      title: 'Notes For Contributors',
      description:
        'We recommend open pull requests early - ideally as soon as you have something to show. This is especially helpful for large pieces of work, as continuous integration tests are…',
      sourcePath: 'docs/process/notes-for-contributors.md',
    },
    {
      id: 'reference/process/pull-requests',
      category: 'reference',
      title: 'Pull Request Review Process',
      description:
        'This document describes how pull requests are handled in desktop/desktop.',
      sourcePath: 'docs/process/pull-requests.md',
    },
    {
      id: 'reference/process/quality-process',
      category: 'reference',
      title: 'Quality Process',
      description:
        'This document is a general outline of Quality Engineering practices for Desktop, both for scheduled and ad-hoc testing. The manual test cases used to test Desktop in both Mac…',
      sourcePath: 'docs/process/quality-process.md',
    },
    {
      id: 'reference/process/README',
      category: 'reference',
      title: 'Desktop Material — process',
      description: 'issue triage',
      sourcePath: 'docs/process/README.md',
    },
    {
      id: 'reference/process/release-planning',
      category: 'reference',
      title: 'Release Planning',
      description:
        'This document outlines our process for planning and scheduling releases, so you can familiarize yourself with the flow of work from opening an issue to seeing it published in a…',
      sourcePath: 'docs/process/release-planning.md',
    },
    {
      id: 'reference/process/roadmap',
      category: 'reference',
      title: 'Upstream historical roadmap',
      description:
        'This page preserves the historical GitHub Desktop release themes inherited by Desktop Material. It is not the current Desktop Material plan. For the completed M0–M19…',
      sourcePath: 'docs/process/roadmap.md',
    },
    {
      id: 'reference/process/teams',
      category: 'reference',
      title: 'Teams',
      description: 'Who do you @ for what? See below!',
      sourcePath: 'docs/process/teams.md',
    },
    {
      id: 'reference/process/testing',
      category: 'reference',
      title: 'Testing',
      description: '[ ] User can download latest (Mac & Windows) Desktop',
      sourcePath: 'docs/process/testing.md',
    },
    {
      id: 'reference/process/what-is-desktop',
      category: 'reference',
      title: 'What is GitHub Desktop and who is it for?',
      description:
        'As we triage issues, evaluate pull requests, and discuss new features, the GitHub Desktop team is making decisions based on our vision for the GitHub Desktop product. The…',
      sourcePath: 'docs/process/what-is-desktop.md',
    },
    {
      id: 'reference/process/writing-release-notes',
      category: 'reference',
      title: 'Writing Release Notes',
      description:
        "Here's some basic guidelines for how we write our release notes and what we include in them. yarn draft-release is a great starting point, but not a final version.",
      sourcePath: 'docs/process/writing-release-notes.md',
    },
    {
      id: 'reference/README',
      category: 'reference',
      title: 'Desktop Material documentation',
      description:
        'Desktop Material keeps the upstream GitHub Desktop development documentation while adding product, Material Design, acceptance, and publishing guidance for this fork.',
      sourcePath: 'docs/README.md',
    },
    {
      id: 'reference/readme-tabs/complete-feature-list',
      category: 'reference',
      title: 'Complete feature list / 完整功能清單',
      description:
        'Every feature Desktop Material ships, grouped by area, with an honest label for how each one relates to upstream GitHub Desktop. The Features tab is',
      sourcePath: 'docs/readme-tabs/complete-feature-list.md',
    },
    {
      id: 'reference/readme-tabs/development',
      category: 'reference',
      title: 'Development / 開發',
      description:
        'Full instructions live in docs/contributing/setup.md. In short, with Node 24.15.0:',
      sourcePath: 'docs/readme-tabs/development.md',
    },
    {
      id: 'reference/readme-tabs/features',
      category: 'reference',
      title: 'Features / 功能',
      description:
        'The full Material Design 3 shell plus every Git and GitHub workflow Desktop Material ships. For milestone status and published CI/release evidence, see the Roadmap & receipts…',
      sourcePath: 'docs/readme-tabs/features.md',
    },
    {
      id: 'reference/readme-tabs/install',
      category: 'reference',
      title: 'Supported platform / 支援平台',
      description:
        'Desktop Material ships as a Windows desktop application and as a Linux-first terminal application. The terminal package keeps the clickable Git and GitHub workflows, repository…',
      sourcePath: 'docs/readme-tabs/install.md',
    },
    {
      id: 'reference/readme-tabs/README',
      category: 'reference',
      title: 'Desktop Material — readme tabs / README 分頁',
      description: 'complete feature list',
      sourcePath: 'docs/readme-tabs/README.md',
    },
    {
      id: 'reference/readme-tabs/roadmap-and-receipts',
      category: 'reference',
      title: 'Roadmap & receipts / 路線圖同憑證',
      description: 'Snapshot recorded on August 13, 2026:',
      sourcePath: 'docs/readme-tabs/roadmap-and-receipts.md',
    },
    {
      id: 'reference/readme-tabs/screenshots',
      category: 'reference',
      title: 'Screenshots / 截圖',
      description:
        'The current refresh used the packaged Windows application from commit eb894d4218670f0e9fd1516dff964edd76e1824c on an isolated off-screen desktop. Fifty-six scene-level captures…',
      sourcePath: 'docs/readme-tabs/screenshots.md',
    },
    {
      id: 'reference/regex-guide',
      category: 'reference',
      title: 'Regex guide — how search works in Desktop Material',
      description:
        'Every search bar in Desktop Material (Changes, History, Branches, Repositories, Clone, Actions) has three power tools:',
      sourcePath: 'docs/regex-guide.md',
    },
    {
      id: 'reference/screenshots/README',
      category: 'reference',
      title: 'Desktop Material — screenshots',
      description: 'add submodule dialog.html',
      sourcePath: 'docs/screenshots/README.md',
    },
    {
      id: 'reference/technical/adding-tests',
      category: 'reference',
      title: 'Adding tests to the project',
      description:
        'This document explains a bit about our testing infrastructure, and how you can contribute tests to go with changes to the codebase.',
      sourcePath: 'docs/technical/adding-tests.md',
    },
    {
      id: 'reference/technical/app-capture-fixture',
      category: 'reference',
      title: 'App Capture Fixture',
      description:
        'script/capture-app.js launches the built app with N repositories already open as tabs, optionally drives a few UI steps, and writes a PNG. It exists so screenshots of multi-tab…',
      sourcePath: 'docs/technical/app-capture-fixture.md',
    },
    {
      id: 'reference/technical/button-order',
      category: 'reference',
      title: 'Platform specific button order',
      description:
        'Since this version of Desktop was released, it has been particularly difficult to find a way for our buttons to conform to expectations across platform for Windows and macOS…',
      sourcePath: 'docs/technical/button-order.md',
    },
    {
      id: 'reference/technical/crafting-git-tests',
      category: 'reference',
      title: 'Crafting Git Tests',
      description:
        'This document outlines the options available for creating tests around Git repositories and data.',
      sourcePath: 'docs/technical/crafting-git-tests.md',
    },
    {
      id: 'reference/technical/dialogs',
      category: 'reference',
      title: 'Dialog',
      description:
        "Dialogs are the high-level component used to render popups such as Preferences, and repository setting as well as error messages. They're built upon the new dialog html element…",
      sourcePath: 'docs/technical/dialogs.md',
    },
    {
      id: 'reference/technical/discard-changes',
      category: 'reference',
      title: 'Discard Changes',
      description:
        'The Discard Changes feature allows users to clean up uncommitted changes from a repository, and has evolved over time to support different workflows.',
      sourcePath: 'docs/technical/discard-changes.md',
    },
    {
      id: 'reference/technical/documentation-site-build',
      category: 'reference',
      title: 'Documentation site build',
      description: 'The published documentation site at',
      sourcePath: 'docs/technical/documentation-site-build.md',
    },
    {
      id: 'reference/technical/e2e-smoke-tests',
      category: 'reference',
      title: 'E2E Smoke Tests',
      description:
        'This document explains the end-to-end smoke test harness added for GitHub Desktop, what it covers, how it runs locally and in CI, and which repository files make up the…',
      sourcePath: 'docs/technical/e2e-smoke-tests.md',
    },
    {
      id: 'reference/technical/editor-integration',
      category: 'reference',
      title: '"Open External Editor" integration',
      description:
        'GitHub Desktop supports the user choosing an external program to open their local repositories, and this is available from the top-level Repository menu or when right-clicking…',
      sourcePath: 'docs/technical/editor-integration.md',
    },
    {
      id: 'reference/technical/error-reporting',
      category: 'reference',
      title: 'Error Reporting',
      description:
        "First we need to make the distinction between expected runtime errors and exceptions. Unfortunately both are represented with the Error class, but they're conceptually…",
      sourcePath: 'docs/technical/error-reporting.md',
    },
    {
      id: 'reference/technical/feature-flagging',
      category: 'reference',
      title: 'Feature Flagging',
      description:
        'To ensure Desktop along without being blocked on design feedback, we need a way to be able to ship features that are stable but not necessarily ready for general usage. This…',
      sourcePath: 'docs/technical/feature-flagging.md',
    },
    {
      id: 'reference/technical/future-repository-structure',
      category: 'reference',
      title: 'Future Repository Structure',
      description:
        'This document is a work in progress which covers where things should be found and outlines how things will be organized in the GitHub Desktop source.',
      sourcePath: 'docs/technical/future-repository-structure.md',
    },
    {
      id: 'reference/technical/oauth',
      category: 'reference',
      title: 'Developer OAuth App',
      description:
        'Because GitHub Desktop uses OAuth web application flow to interact with the GitHub API and perform actions on behalf of a user, it needs to be bundled with a Client ID and Secret.',
      sourcePath: 'docs/technical/oauth.md',
    },
    {
      id: 'reference/technical/packaging',
      category: 'reference',
      title: 'Building and Packaging Desktop Material',
      description:
        'Desktop Material is built, packaged, tested, and released as a Windows-only application. The repository retains some inherited upstream platform adapters, but macOS and Linux…',
      sourcePath: 'docs/technical/packaging.md',
    },
    {
      id: 'reference/technical/placeholders',
      category: 'reference',
      title: 'Placeholders',
      description:
        'As GitHub Desktop uses Webpack to transpile, minify and merge our code into unified scripts for each configuration we define, we use some tricks to manage complexity and enable…',
      sourcePath: 'docs/technical/placeholders.md',
    },
    {
      id: 'reference/technical/proxies',
      category: 'reference',
      title: 'Automatic Git Proxy Support',
      description:
        "This documented is intended to contain a high level architectural overview of the automatic Git proxy support we're intending to ship in GitHub Desktop 2.4. Since the primary…",
      sourcePath: 'docs/technical/proxies.md',
    },
    {
      id: 'reference/technical/pull-requests',
      category: 'reference',
      title: 'Checking out pull requests from a forked repository',
      description:
        'PR #3602 introduced the ability to checkout a branch from a forked repository. In order to accomplish this, we needed a way to manage remotes on your behalf. This document is…',
      sourcePath: 'docs/technical/pull-requests.md',
    },
    {
      id: 'reference/technical/README',
      category: 'reference',
      title: 'Desktop Material — technical',
      description: 'adding tests',
      sourcePath: 'docs/technical/README.md',
    },
    {
      id: 'reference/technical/rebase-flow',
      category: 'reference',
      title: 'Rebase Flow',
      description:
        'This document outlines the technical details about the rebase flow as implemented in GitHub Desktop. It is intended to be a simple subset of what is technically possible to do…',
      sourcePath: 'docs/technical/rebase-flow.md',
    },
    {
      id: 'reference/technical/shell-integration',
      category: 'reference',
      title: '"Open Shell" integration',
      description:
        "GitHub Desktop supports launching an available shell found on the user's machine, to work with Git repositories outside of Desktop.",
      sourcePath: 'docs/technical/shell-integration.md',
    },
    {
      id: 'reference/technical/syntax-highlighting',
      category: 'reference',
      title: 'Syntax Highlighted Diffs',
      description: 'We introduced syntax highlighted diffs in #3101.',
      sourcePath: 'docs/technical/syntax-highlighting.md',
    },
    {
      id: 'reference/technical/ui-component-testing',
      category: 'reference',
      title: 'UI Component Testing with Testing Library',
      description:
        'This document describes the supported path for DOM-based UI component tests in GitHub Desktop.',
      sourcePath: 'docs/technical/ui-component-testing.md',
    },
    {
      id: 'reference/technical/windows-menu-bar',
      category: 'reference',
      title: 'Windows Menu Bar',
      description:
        'One of the design decision early on with GitHub Desktop assumed a high-fidelity application menu. On macOS we get that for free since the application menu is detached from the…',
      sourcePath: 'docs/technical/windows-menu-bar.md',
    },
    {
      id: 'reference/verification/account-switching-recheck-2026-08-05/run-manifest',
      category: 'reference',
      title: 'Cross-provider account switching recheck — 2026-08-05',
      description: 'Mode: local-docs',
      sourcePath:
        'docs/verification/account-switching-recheck-2026-08-05/run-manifest.md',
    },
    {
      id: 'reference/verification/agent-repair-progress-2026-07-30',
      category: 'reference',
      title: 'Agent repair and background progress verification — 2026-07-30',
      description:
        "The Windows production renderer was built with the repository's exact headless command and launched from out/main.js on the off-screen Win32 desktop…",
      sourcePath: 'docs/verification/agent-repair-progress-2026-07-30.md',
    },
    {
      id: 'reference/verification/auto-updater-version-order-2026-07-22',
      category: 'reference',
      title: 'Cross-lane automatic updater verification — 2026-07-22/23',
      description:
        "Desktop Material's installed legacy Super Express build 3.6.3-beta3-s000000000201 now moves forward through the ordinary and Super Express release lanes. Both lanes use a…",
      sourcePath: 'docs/verification/auto-updater-version-order-2026-07-22.md',
    },
    {
      id: 'reference/verification/bug-hunt-2026-07-26/cleanup-ledger',
      category: 'reference',
      title: 'Bug-hunt cleanup ledger',
      description: 'Run ID: bug-hunt-2026-07-26-019f9f87',
      sourcePath: 'docs/verification/bug-hunt-2026-07-26/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/bug-hunt-2026-07-26/run-manifest',
      category: 'reference',
      title: 'Bug-hunt publish run manifest',
      description: 'Run ID: bug-hunt-2026-07-26-019f9f87',
      sourcePath: 'docs/verification/bug-hunt-2026-07-26/run-manifest.md',
    },
    {
      id: 'reference/verification/bug-hunt-2026-07-28/run-manifest',
      category: 'reference',
      title: 'Final bug-hunt verification run',
      description: 'Run ID: bug-hunt-20260728-final',
      sourcePath: 'docs/verification/bug-hunt-2026-07-28/run-manifest.md',
    },
    {
      id: 'reference/verification/build-bootstrap-2026-08-31',
      category: 'reference',
      title: 'Root build bootstrap verification, 2026-08-31',
      description:
        "The repository's committed build.bat /s path was run from the isolated task worktree at commit c2f0fb6de969329628bc3dd60feef2dfe994d3fb. The command ran its own dependency…",
      sourcePath: 'docs/verification/build-bootstrap-2026-08-31.md',
    },
    {
      id: 'reference/verification/cheap-lfs-bambu-build-2026-07-23',
      category: 'reference',
      title:
        'Cheap LFS Bambu build cloud, clone, and batching acceptance — 2026-07-23',
      description:
        'This receipt records a live public-repository Cheap LFS acceptance with a real 14.8 GB Windows build tree. The four app-created payload batches, managed cloud caller,…',
      sourcePath: 'docs/verification/cheap-lfs-bambu-build-2026-07-23.md',
    },
    {
      id: 'reference/verification/cheap-lfs-cloud-compression-2026-07-22',
      category: 'reference',
      title: 'Cheap LFS cloud compression acceptance — 2026-07-22',
      description:
        'This receipt covers the public-auto/private-opt-in cloud-compression policy, one-object-at-a-time GitHub Actions implementation, automatic pointer adoption, failure-safe raw…',
      sourcePath: 'docs/verification/cheap-lfs-cloud-compression-2026-07-22.md',
    },
    {
      id: 'reference/verification/cheap-lfs-commit-progress-2026-07-23',
      category: 'reference',
      title: 'Cheap LFS commit progress and push batching — 2026-07-23',
      description:
        'This record covers the final local first-publication acceptance of the Cheap LFS commit terminal, bounded parallel uploads, OCI storage, provider routing, automatic…',
      sourcePath: 'docs/verification/cheap-lfs-commit-progress-2026-07-23.md',
    },
    {
      id: 'reference/verification/cheap-lfs-github-public-private-2026-07-22',
      category: 'reference',
      title: 'Cheap LFS public/private GitHub and UI acceptance — 2026-07-22',
      description:
        'Cheap LFS passed live GitHub storage, fresh-clone history, and Desktop Material UI acceptance in both repository visibility modes while authenticated as the configured account.…',
      sourcePath:
        'docs/verification/cheap-lfs-github-public-private-2026-07-22.md',
    },
    {
      id: 'reference/verification/cheap-lfs-pages-2026-07-27/cleanup-ledger',
      category: 'reference',
      title: 'Cheap LFS Pages headless cleanup ledger',
      description: 'Run ID: cheap-lfs-pages-2026-07-27',
      sourcePath:
        'docs/verification/cheap-lfs-pages-2026-07-27/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/cheap-lfs-pages-2026-07-27/README',
      category: 'reference',
      title: 'Cheap LFS GitHub Pages visual-guide verification',
      description:
        'The dedicated site/cheap-lfs.html guide was exercised in an off-screen, installed Chrome process at 1440×960 and 390×844. The run loaded all 17 images (12 labelled concept…',
      sourcePath: 'docs/verification/cheap-lfs-pages-2026-07-27/README.md',
    },
    {
      id: 'reference/verification/cheap-lfs-pages-2026-07-27/run-manifest',
      category: 'reference',
      title: 'Cheap LFS GitHub Pages visual guide — run manifest',
      description: 'Mode: publish',
      sourcePath:
        'docs/verification/cheap-lfs-pages-2026-07-27/run-manifest.md',
    },
    {
      id: 'reference/verification/cheap-lfs-pages-revamp-2026-07-28/cleanup-ledger',
      category: 'reference',
      title: 'Cheap LFS Pages revamp headless cleanup ledger',
      description: 'Run ID: cheap-lfs-pages-revamp-2026-07-28',
      sourcePath:
        'docs/verification/cheap-lfs-pages-revamp-2026-07-28/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/cheap-lfs-pages-revamp-2026-07-28/README',
      category: 'reference',
      title: 'Cheap LFS Pages comparison and push-guide verification',
      description: 'Date: 2026-07-28',
      sourcePath:
        'docs/verification/cheap-lfs-pages-revamp-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/cheap-lfs-pages-revamp-2026-07-28/run-manifest',
      category: 'reference',
      title: 'Cheap LFS GitHub Pages product-guide revamp — run manifest',
      description: 'Mode: publish',
      sourcePath:
        'docs/verification/cheap-lfs-pages-revamp-2026-07-28/run-manifest.md',
    },
    {
      id: 'reference/verification/cheap-lfs-payload-encryption-2026-07-28/README',
      category: 'reference',
      title: 'Cheap LFS payload encryption — built-app capture, 2026-07-28',
      description:
        'Visual evidence for issue #78 (optional password encryption for Cheap LFS payloads).',
      sourcePath:
        'docs/verification/cheap-lfs-payload-encryption-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/cheap-lfs-vs-git-lfs-pages-2026-07-28/cleanup-ledger',
      category: 'reference',
      title: 'Cheap LFS vs Git LFS Pages headless cleanup ledger',
      description: 'Run ID: cheap-lfs-vs-git-lfs-pages-2026-07-28',
      sourcePath:
        'docs/verification/cheap-lfs-vs-git-lfs-pages-2026-07-28/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/cheap-lfs-vs-git-lfs-pages-2026-07-28/README',
      category: 'reference',
      title:
        'Standalone Cheap LFS versus Git LFS Pages acceptance — 2026-07-28',
      description:
        'Local Pages acceptance is complete. The assembled site passed the route contracts and an installed-Chrome run through the exact Lowlevel MCP HTTP service. The accepted run…',
      sourcePath:
        'docs/verification/cheap-lfs-vs-git-lfs-pages-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/cheap-lfs-vs-git-lfs-pages-2026-07-28/run-manifest',
      category: 'reference',
      title: 'Cheap LFS vs Git LFS standalone comparison page — run manifest',
      description: 'Mode: publish',
      sourcePath:
        'docs/verification/cheap-lfs-vs-git-lfs-pages-2026-07-28/run-manifest.md',
    },
    {
      id: 'reference/verification/cleanup-archive-20260903/README',
      category: 'reference',
      title: 'Repository archive before cleanup, 2026-09-03',
      description:
        'The shared instructions require a verified archive of the whole repository before any cleanup deletion begins. This records the one taken for the 2026-09-03 integrate-and-clean…',
      sourcePath: 'docs/verification/cleanup-archive-20260903/README.md',
    },
    {
      id: 'reference/verification/close-all-open-issues-2026-07-28/cleanup-ledger',
      category: 'reference',
      title: 'Close-all-open-issues cleanup ledger',
      description: 'Run ID: close-all-open-issues-20260728',
      sourcePath:
        'docs/verification/close-all-open-issues-2026-07-28/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/close-all-open-issues-2026-07-28/run-manifest',
      category: 'reference',
      title: 'Close-all-open-issues verification run',
      description: 'Run ID: close-all-open-issues-20260728',
      sourcePath:
        'docs/verification/close-all-open-issues-2026-07-28/run-manifest.md',
    },
    {
      id: 'reference/verification/current-capture-ledger-2026-08-21',
      category: 'reference',
      title: 'Current frozen-renderer capture ledger — 2026-08-21',
      description:
        'The previous capture ledger was derived from a removed design-contract fixture and described the reverted MD3 shell. It could neither regenerate nor honestly describe the…',
      sourcePath: 'docs/verification/current-capture-ledger-2026-08-21.md',
    },
    {
      id: 'reference/verification/design-parity/README',
      category: 'reference',
      title: 'Design-reference parity evidence',
      description:
        'This directory stores deterministic comparison tooling and raw evidence for the checked-in design references. The evidence is tied to a source commit, a reference route, a…',
      sourcePath: 'docs/verification/design-parity/README.md',
    },
    {
      id: 'reference/verification/dirty-worktree-worktree-option-20260805/cleanup-ledger',
      category: 'reference',
      title: 'Cleanup ledger',
      description:
        'The source fixture was verified before cleanup: feature/worktree-switch retained one modified README.md, while the new main worktree was clean and the application reported zero…',
      sourcePath:
        'docs/verification/dirty-worktree-worktree-option-20260805/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/dirty-worktree-worktree-option-20260805/run-manifest',
      category: 'reference',
      title: 'Dirty-worktree worktree option — headless verification manifest',
      description: 'Mode: publish',
      sourcePath:
        'docs/verification/dirty-worktree-worktree-option-20260805/run-manifest.md',
    },
    {
      id: 'reference/verification/funny-level-sliders-2026-07-28/README',
      category: 'reference',
      title: 'Funny-level sliders — built-app capture, 2026-07-28',
      description:
        'Visual evidence for issue #83 (restore the missing English and Cantonese funny-level sliders).',
      sourcePath: 'docs/verification/funny-level-sliders-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/handoff-closeout-2026-08-02/run-manifest',
      category: 'reference',
      title: 'Handoff closeout verification run',
      description: 'Run ID: handoff-closeout-20260802',
      sourcePath:
        'docs/verification/handoff-closeout-2026-08-02/run-manifest.md',
    },
    {
      id: 'reference/verification/headless-desktop-launch-2026-07-28/README',
      category: 'reference',
      title: 'Built app launched on an off-screen desktop — 2026-07-28',
      description:
        'Independent confirmation that the production build actually runs, captured through a completely different route from the Playwright-driven fixture used elsewhere in…',
      sourcePath:
        'docs/verification/headless-desktop-launch-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/issue-94-80-evidence-2026-07-31/README',
      category: 'reference',
      title: 'Issue #94 and #80 built-app evidence — 2026-07-31',
      description:
        "Real captures from the production bundle, produced on an off-screen Win32 desktop through the project's own capturegallerycdp.js harness. These are issue evidence, not…",
      sourcePath: 'docs/verification/issue-94-80-evidence-2026-07-31/README.md',
    },
    {
      id: 'reference/verification/linux-tui-2026-07-27/cleanup-ledger',
      category: 'reference',
      title: 'Linux TUI publish cleanup ledger',
      description: 'Run ID: linux-tui-2026-07-27-019fa510',
      sourcePath: 'docs/verification/linux-tui-2026-07-27/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/linux-tui-2026-07-27/run-manifest',
      category: 'reference',
      title: 'Linux TUI publish run manifest',
      description: 'Run ID: linux-tui-2026-07-27-019fa510',
      sourcePath: 'docs/verification/linux-tui-2026-07-27/run-manifest.md',
    },
    {
      id: 'reference/verification/linux-tui-path-browser-wrapper-2026-07-27/cleanup-ledger',
      category: 'reference',
      title: 'Linux TUI path browser and Git wrapper cleanup ledger',
      description: 'Run ID: linux-tui-path-browser-wrapper-2026-07-27-019fa510',
      sourcePath:
        'docs/verification/linux-tui-path-browser-wrapper-2026-07-27/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/linux-tui-path-browser-wrapper-2026-07-27/run-manifest',
      category: 'reference',
      title: 'Linux TUI path browser and Git wrapper run manifest',
      description: 'Run ID: linux-tui-path-browser-wrapper-2026-07-27-019fa510',
      sourcePath:
        'docs/verification/linux-tui-path-browser-wrapper-2026-07-27/run-manifest.md',
    },
    {
      id: 'reference/verification/linux-tui-revival-2026-08-02/cleanup-ledger',
      category: 'reference',
      title: 'Linux TUI revival cleanup ledger',
      description:
        'No existing container, checkout, user repository, or unrelated workload is in the cleanup scope.',
      sourcePath:
        'docs/verification/linux-tui-revival-2026-08-02/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/linux-tui-revival-2026-08-02/run-manifest',
      category: 'reference',
      title: 'Linux TUI revival verification manifest',
      description:
        'This receipt tracks the 2026-08-02 revival of the interactive Linux terminal edition. It is updated only with observed evidence; a planned check is not a passing check.',
      sourcePath:
        'docs/verification/linux-tui-revival-2026-08-02/run-manifest.md',
    },
    {
      id: 'reference/verification/md3-ui-audit-2026-07-31',
      category: 'reference',
      title: 'MD3 Compliance Audit Report',
      description:
        "Target: Desktop Material Windows desktop app (app/styles, app/src/ui) Date: 2026-07-31 Method: source audit per the Material 3 skill's audit procedure (web/CSS…",
      sourcePath: 'docs/verification/md3-ui-audit-2026-07-31.md',
    },
    {
      id: 'reference/verification/original-github-oauth-release-20260806/README',
      category: 'reference',
      title: 'Original GitHub OAuth release proof — 2026-08-06',
      description:
        "This dated acceptance proves the real production Windows bundle uses Desktop Material's original registered GitHub OAuth application and the exact x-github-client://oauth…",
      sourcePath:
        'docs/verification/original-github-oauth-release-20260806/README.md',
    },
    {
      id: 'reference/verification/publish-organization-picker-2026-07-30/README',
      category: 'reference',
      title: 'Publish organization picker sizing acceptance — 2026-07-30',
      description:
        'This receipt covers the Publish repository → Organization listbox repair. It does not claim that a repository was published: the acceptance fixture has no remote, uses a…',
      sourcePath:
        'docs/verification/publish-organization-picker-2026-07-30/README.md',
    },
    {
      id: 'reference/verification/README',
      category: 'reference',
      title: 'Verification records',
      description:
        'This folder keeps reproducible local acceptance records that support, but do not replace, exact-commit CI, Pages, wiki, and Release receipts in HANDOFF.md.',
      sourcePath: 'docs/verification/README.md',
    },
    {
      id: 'reference/verification/renderer-responsiveness-2026-07-28/cleanup-ledger',
      category: 'reference',
      title: 'Cleanup ledger',
      description: 'Run ID: desktop-material-renderer-perf-20260728',
      sourcePath:
        'docs/verification/renderer-responsiveness-2026-07-28/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/renderer-responsiveness-2026-07-28/README',
      category: 'reference',
      title: 'Renderer responsiveness verification',
      description: 'Source: release v3.6.3-beta3-zadughkqcv',
      sourcePath:
        'docs/verification/renderer-responsiveness-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/renderer-responsiveness-2026-07-28/run-manifest',
      category: 'reference',
      title: 'Renderer responsiveness run manifest',
      description: 'Mode: publish',
      sourcePath:
        'docs/verification/renderer-responsiveness-2026-07-28/run-manifest.md',
    },
    {
      id: 'reference/verification/repository-group-management-2026-07-28/README',
      category: 'reference',
      title: 'Repository group management — built-app capture, 2026-07-28',
      description:
        'Visual evidence for issue #81 (first-class repository and tab group management).',
      sourcePath:
        'docs/verification/repository-group-management-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/repository-list-agent-dialog-2026-08-02/run-manifest',
      category: 'reference',
      title: 'Repository list and agent-session dialog verification run',
      description: 'Run ID: repository-list-agent-dialog-20260802',
      sourcePath:
        'docs/verification/repository-list-agent-dialog-2026-08-02/run-manifest.md',
    },
    {
      id: 'reference/verification/repository-transfer-2026-08-05/run-manifest',
      category: 'reference',
      title: 'Repository transfer headless verification — 2026-08-05',
      description: 'Mode: capture-only',
      sourcePath:
        'docs/verification/repository-transfer-2026-08-05/run-manifest.md',
    },
    {
      id: 'reference/verification/responsive-surface-matrix-2026-07-17',
      category: 'reference',
      title: 'Responsive surface matrix — 2026-07-17',
      description:
        'The final hidden-renderer smoke gate inventories every registered repository page, preferences page, repository-settings page, clone tab, notification tab, File History tab,…',
      sourcePath: 'docs/verification/responsive-surface-matrix-2026-07-17.md',
    },
    {
      id: 'reference/verification/screenshot-refresh-20260903/README',
      category: 'reference',
      title: 'Screenshot refresh — 2026-09-03',
      description:
        'Canonical gallery capture run against a freshly built tree, on a hidden Windows desktop through the cheap headless route. Every image below came from the real built renderer at…',
      sourcePath: 'docs/verification/screenshot-refresh-20260903/README.md',
    },
    {
      id: 'reference/verification/shift-right-click-appearance-2026-07-28/README',
      category: 'reference',
      title:
        'Shift+Right-click opens appearance editors — built-app capture, 2026-07-28',
      description: 'Visual evidence for issue #89.',
      sourcePath:
        'docs/verification/shift-right-click-appearance-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/startup-repair-2026-10-11',
      category: 'reference',
      title: 'Windows startup repair verification, October 11, 2026',
      description:
        'The corrected v4.0.133501 package reaches the local empty workspace without the reported native argument-parser startup exception. This is isolated-profile package acceptance.…',
      sourcePath: 'docs/verification/startup-repair-2026-10-11.md',
    },
    {
      id: 'reference/verification/tab-group-dialog-overlap-2026-07-28/README',
      category: 'reference',
      title:
        'New tab group dialog is overlapped by the toolbar — built-app capture, 2026-07-28',
      description: 'Evidence for the defect found while capturing issue #81.',
      sourcePath:
        'docs/verification/tab-group-dialog-overlap-2026-07-28/README.md',
    },
    {
      id: 'reference/verification/tab-groups-command-palette-2026-07-22',
      category: 'reference',
      title: 'Tab groups and command palette verification — 2026-07-22',
      description:
        'This receipt records local acceptance for the persistent tab-group and rich command-palette continuation. It does not claim a commit, remote publication, CI, Pages, wiki, or…',
      sourcePath: 'docs/verification/tab-groups-command-palette-2026-07-22.md',
    },
    {
      id: 'reference/verification/ui-bugs-audit-plan-t1kohh/README',
      category: 'reference',
      title: 'UI bug audit closeout evidence',
      description: 'Date: 2026-08-29',
      sourcePath: 'docs/verification/ui-bugs-audit-plan-t1kohh/README.md',
    },
    {
      id: 'reference/verification/ui-design-audit-2026-07-20/cleanup-ledger',
      category: 'reference',
      title: 'UI design audit cleanup ledger',
      description: 'Run ID: ui-design-audit-2026-07-20-9f64a2c1',
      sourcePath:
        'docs/verification/ui-design-audit-2026-07-20/cleanup-ledger.md',
    },
    {
      id: 'reference/verification/ui-design-audit-2026-07-20/implementation-inventory',
      category: 'reference',
      title: 'Desktop Material implementation UI inventory',
      description:
        'Date: 2026-07-20 Worktree: desktop-material-ui-audit-20260720 Scope: static implementation inventory for comparison with the supplied Material Design UI Recreation (1).zip…',
      sourcePath:
        'docs/verification/ui-design-audit-2026-07-20/implementation-inventory.md',
    },
    {
      id: 'reference/verification/ui-design-audit-2026-07-20/reference-inventory',
      category: 'reference',
      title: 'Desktop Material design-reference inventory',
      description: 'Date: 2026-07-20',
      sourcePath:
        'docs/verification/ui-design-audit-2026-07-20/reference-inventory.md',
    },
    {
      id: 'reference/verification/ui-design-audit-2026-07-20/run-manifest',
      category: 'reference',
      title: 'UI design audit run manifest',
      description: 'Run ID: ui-design-audit-2026-07-20',
      sourcePath:
        'docs/verification/ui-design-audit-2026-07-20/run-manifest.md',
    },
    {
      id: 'reference/verification/ui-design-audit-2026-07-20/runtime-plan',
      category: 'reference',
      title:
        'Runtime plan: full UI parity audit against the supplied design ZIP',
      description:
        'This document defines the repeatable runtime audit for ui-design-audit-2026-07-20. It is a plan, not an execution receipt. A result may be called complete only when the…',
      sourcePath:
        'docs/verification/ui-design-audit-2026-07-20/runtime-plan.md',
    },
    {
      id: 'reference/verification/ui-design-audit-2026-07-20/static-findings',
      category: 'reference',
      title: 'Static UI audit findings',
      description:
        'Date: 2026-07-20 Scope: post-remediation source and verification-harness review Runtime status: pending',
      sourcePath:
        'docs/verification/ui-design-audit-2026-07-20/static-findings.md',
    },
    {
      id: 'reference/verification/upstream-sync-2026-08-28/README',
      category: 'reference',
      title: 'Upstream synchronization ledger, 2026-08-28',
      description:
        'This hand-written ledger records every non-merge, patch-equivalent record returned by:',
      sourcePath: 'docs/verification/upstream-sync-2026-08-28/README.md',
    },
    {
      id: 'reference/verification/worktree-context-menu-2026-09-01/README',
      category: 'reference',
      title: 'Worktree context-menu acceptance, 2026-09-01',
      description:
        'This receipt covers the linked-worktree Merge… and Delete… context actions. The merge item opens the existing reviewed merge operation with the exact linked local branch…',
      sourcePath:
        'docs/verification/worktree-context-menu-2026-09-01/README.md',
    },
    {
      id: 'reference/wiki/Agent-API',
      category: 'wiki',
      title: 'Agent API',
      description:
        'Desktop Material ships a built-in agent control surface so an AI agent can drive the app programmatically. It is exposed as an MCP server with a local HTTP + CLI fallback for…',
      sourcePath: 'docs/wiki/Agent-API.md',
    },
    {
      id: 'reference/wiki/Automation',
      category: 'wiki',
      title: 'Automation',
      description:
        'Desktop Material can run parts of the Git workflow for you on a schedule or on demand: auto commit & push, auto pull, and merge-all branches/worktrees. Automation is designed…',
      sourcePath: 'docs/wiki/Automation.md',
    },
    {
      id: 'reference/wiki/Developer-Guide',
      category: 'wiki',
      title: 'Developer Guide',
      description:
        'The custom integration argument parser now runs in TypeScript, retaining its exported interface without loading windows-argv-parser.node. Read Windows startup repair for…',
      sourcePath: 'docs/wiki/Developer-Guide.md',
    },
    {
      id: 'reference/wiki/Feature-Gallery',
      category: 'wiki',
      title: 'Guided Feature Gallery',
      description:
        'Treat every gallery entry as part of a workflow: find the capability, open its named surface, review the exact scope, and keep the resulting evidence.',
      sourcePath: 'docs/wiki/Feature-Gallery.md',
    },
    {
      id: 'reference/wiki/Home',
      category: 'wiki',
      title: 'Desktop Material',
      description:
        'For the native-parser startup exception and the current acceptance boundary, read Windows startup repair. Source checks, packages, isolated startup, installed startup, and…',
      sourcePath: 'docs/wiki/Home.md',
    },
    {
      id: 'reference/wiki/published/Agent-API',
      category: 'wiki',
      title: 'Agent API',
      description:
        'Desktop Material ships a built-in agent control surface so an AI agent can drive the app programmatically. It is exposed as an MCP server with a local HTTP + CLI fallback for…',
      sourcePath: 'docs/wiki/published/Agent-API.md',
    },
    {
      id: 'reference/wiki/published/Automation',
      category: 'wiki',
      title: 'Automation',
      description:
        'Desktop Material can run parts of the Git workflow for you on a schedule or on demand: auto commit & push, auto pull, and merge-all branches/worktrees. Automation is designed…',
      sourcePath: 'docs/wiki/published/Automation.md',
    },
    {
      id: 'reference/wiki/published/Developer-Guide',
      category: 'wiki',
      title: 'Developer Guide',
      description:
        'The custom integration argument parser now runs in TypeScript without loading windows-argv-parser.node. Its exported interface remains compatible. Windows startup repair…',
      sourcePath: 'docs/wiki/published/Developer-Guide.md',
    },
    {
      id: 'reference/wiki/published/Direct-Clone-Recovery',
      category: 'wiki',
      title: 'Direct clone recovery',
      description:
        'Direct cloning records a recovery journal before creating its staging directory. If the application stops between those operations, a stale record can survive even though no…',
      sourcePath: 'docs/wiki/published/Direct-Clone-Recovery.md',
    },
    {
      id: 'reference/wiki/published/Feature-Contract-Review',
      category: 'wiki',
      title: 'October 2026 feature contract review',
      description:
        'Reviewed on October 11, 2026 against Desktop Material source e20a3c8357bfdb2a1837f80b5a37ee5244d713cc. This review records required implementation and acceptance work. It does…',
      sourcePath: 'docs/wiki/published/Feature-Contract-Review.md',
    },
    {
      id: 'reference/wiki/published/Feature-Gallery',
      category: 'wiki',
      title: 'Guided Feature Gallery',
      description:
        'Treat every gallery entry as part of a workflow: find the capability, open its named surface, review the exact scope, and keep the resulting evidence.',
      sourcePath: 'docs/wiki/published/Feature-Gallery.md',
    },
    {
      id: 'reference/wiki/published/Home',
      category: 'wiki',
      title: 'Desktop Material',
      description:
        'Read Windows startup repair for the native-parser exception, quoting behavior, root build routes, and the separate package, isolated-profile, installed and existing-profile…',
      sourcePath: 'docs/wiki/published/Home.md',
    },
    {
      id: 'reference/wiki/published/README',
      category: 'wiki',
      title: 'Complete published wiki snapshot',
      description:
        'This directory contains every Markdown article from the hosted wiki at 1a1fe981b644a9cad83bd8427408c47d5a15be89, with only documentation-navigation links adapted for this tree.…',
      sourcePath: 'docs/wiki/published/README.md',
    },
    {
      id: 'reference/wiki/published/Regex-Guide',
      category: 'wiki',
      title: 'Regex guide — how search works in Desktop Material',
      description:
        'Every search bar in Desktop Material (Changes, History, Branches, Repositories, Clone, Actions) has three power tools:',
      sourcePath: 'docs/wiki/published/Regex-Guide.md',
    },
    {
      id: 'reference/wiki/published/Source-AGENTS',
      category: 'wiki',
      title: 'Wiki maintenance',
      description:
        'Preserve existing articles and contributions. This repository contains only wiki documentation. GitHub publishes the load-bearing master branch; keep it while mirroring…',
      sourcePath: 'docs/wiki/published/Source-AGENTS.md',
    },
    {
      id: 'reference/wiki/published/Source-CLOSEOUT_PROMPT',
      category: 'wiki',
      title: 'Wiki preservation continuation',
      description:
        'Wiki-only documentation is complete. Preserve load-bearing master and mirror its exact source on main. Application installation and actual-profile recovery remain incomplete.',
      sourcePath: 'docs/wiki/published/Source-CLOSEOUT_PROMPT.md',
    },
    {
      id: 'reference/wiki/published/Source-HANDOFF',
      category: 'wiki',
      title: 'Startup repair documentation handoff',
      description:
        'October 11, 2026: application main 1a4d40974b9e0a563879a7e643b584f874d3b7d3 includes the completely replaced README, updated contract comparison and qualified release capture.…',
      sourcePath: 'docs/wiki/published/Source-HANDOFF.md',
    },
    {
      id: 'reference/wiki/published/Source-README',
      category: 'wiki',
      title: 'Desktop Material wiki source',
      description:
        "This repository publishes Desktop Material's complete wiki articles. Start at Home, User Guide, or Developer Guide. The Windows startup repair article records the native",
      sourcePath: 'docs/wiki/published/Source-README.md',
    },
    {
      id: 'reference/wiki/published/Source-ROADMAP',
      category: 'wiki',
      title: 'Wiki maintenance roadmap',
      description:
        '[x] Record the normal published package, completed private renderer matrix and protected current-profile preservation.',
      sourcePath: 'docs/wiki/published/Source-ROADMAP.md',
    },
    {
      id: 'reference/wiki/published/Submodules',
      category: 'wiki',
      title: 'Submodules — little projects inside your project',
      description: 'This is the simplest page in the wiki. On purpose.',
      sourcePath: 'docs/wiki/published/Submodules.md',
    },
    {
      id: 'reference/wiki/published/User-Guide',
      category: 'wiki',
      title: 'User Guide',
      description:
        'The safest rhythm is simple: inspect, stage, commit, then synchronize. The tools below add power without changing that basic loop.',
      sourcePath: 'docs/wiki/published/User-Guide.md',
    },
    {
      id: 'reference/wiki/published/Windows-Startup-Repair',
      category: 'wiki',
      title: 'Native-free Windows startup argument parsing',
      description:
        'Custom external integrations keep the parseCommandLineArgv(commandLine) interface, but parsing now runs in TypeScript without a native addon. Application Control blocking the…',
      sourcePath: 'docs/wiki/published/Windows-Startup-Repair.md',
    },
    {
      id: 'reference/wiki/README',
      category: 'wiki',
      title: 'Desktop Material — wiki',
      description: 'agent api',
      sourcePath: 'docs/wiki/README.md',
    },
    {
      id: 'reference/wiki/Regex-Guide',
      category: 'wiki',
      title: 'Regex guide — how search works in Desktop Material',
      description:
        'Every search bar in Desktop Material (Changes, History, Branches, Repositories, Clone, Actions) has three power tools:',
      sourcePath: 'docs/wiki/Regex-Guide.md',
    },
    {
      id: 'reference/wiki/Submodules',
      category: 'wiki',
      title: 'Submodules — little projects inside your project',
      description: 'This is the simplest page in the wiki. On purpose.',
      sourcePath: 'docs/wiki/Submodules.md',
    },
    {
      id: 'reference/wiki/User-Guide',
      category: 'wiki',
      title: 'User Guide',
      description:
        'The safest rhythm is simple: inspect, stage, commit, then synchronize. The tools below add power without changing that basic loop.',
      sourcePath: 'docs/wiki/User-Guide.md',
    },
    {
      id: 'reference/wiki/Windows-Startup-Repair',
      category: 'wiki',
      title: 'Native-free Windows startup argument parsing',
      description:
        'Custom external integrations keep the parseCommandLineArgv(commandLine) interface, but parsing now runs in TypeScript without a native addon. Application Control blocking the…',
      sourcePath: 'docs/wiki/Windows-Startup-Repair.md',
    },
    {
      id: 'repository-management/advanced-history-discovery',
      category: 'repository-management',
      title: 'Advanced history discovery',
      description:
        'The History page can search loaded commits by title, body, author, tag, or full/short object ID using fuzzy, substring, or regular-expression matching. Its filter chips narrow…',
      sourcePath:
        'docs/features/repository-management/advanced-history-discovery.md',
    },
    {
      id: 'repository-management/automatic-commit-push-batching',
      category: 'repository-management',
      title: 'Automatic commit and push batching',
      description:
        'Desktop Material keeps one automatic Git push below a decimal 1.5 GB (1,500,000,000-byte) ceiling when a large selection contains many ordinary files. Changed blobs are capped…',
      sourcePath:
        'docs/features/repository-management/automatic-commit-push-batching.md',
    },
    {
      id: 'repository-management/automatic-remote-url-refresh',
      category: 'repository-management',
      title: 'Automatic remote URL refresh',
      description:
        "Desktop Material repairs a checkout's configured GitHub remote when the provider reports that the repository was renamed or transferred. The repair is a preflight for network…",
      sourcePath:
        'docs/features/repository-management/automatic-remote-url-refresh.md',
    },
    {
      id: 'repository-management/cheap-lfs-asset-versioning',
      category: 'repository-management',
      title: 'Cheap LFS asset versioning and commit provenance',
      description:
        'A pinned large file is not frozen. Users edit the video, re-export the model, re-record the sample, and commit again. This page describes exactly what Cheap LFS does with the…',
      sourcePath:
        'docs/features/repository-management/cheap-lfs-asset-versioning.md',
    },
    {
      id: 'repository-management/cheap-lfs-oci-registry-backend',
      category: 'repository-management',
      title: 'Cheap LFS OCI registry backend',
      description:
        'Desktop Material can represent the complete Cheap LFS object set for one Git repository as one logical OCI image in GitHub Container Registry (GHCR) or Docker Hub. Select GHCR…',
      sourcePath:
        'docs/features/repository-management/cheap-lfs-oci-registry-backend.md',
    },
    {
      id: 'repository-management/cheap-lfs-release-payload-encryption',
      category: 'repository-management',
      title: 'Cheap LFS Release payload encryption',
      description:
        'Desktop Material can encrypt newly uploaded GitHub Release-backed Cheap LFS payloads with a repository-scoped password. The option is deliberately off by default and applies…',
      sourcePath:
        'docs/features/repository-management/cheap-lfs-release-payload-encryption.md',
    },
    {
      id: 'repository-management/cheap-lfs-vs-git-lfs',
      category: 'repository-management',
      title: 'Cheap LFS versus Git LFS comparison atlas',
      description:
        'The standalone Cheap LFS versus Git LFS comparison atlas is the decision surface for teams choosing how large payloads should leave',
      sourcePath: 'docs/features/repository-management/cheap-lfs-vs-git-lfs.md',
    },
    {
      id: 'repository-management/clone-dialog-repository-metadata',
      category: 'repository-management',
      title: 'Clone dialog repository metadata',
      description:
        "Every row in the Clone dialog's GitHub repository list is a rich metadata card rather than a bare name, matching the Desktop Material v2 prototype. The card surfaces the…",
      sourcePath:
        'docs/features/repository-management/clone-dialog-repository-metadata.md',
    },
    {
      id: 'repository-management/clone-queue-settings',
      category: 'repository-management',
      title: 'Clone queue settings',
      description:
        'Desktop Material exposes its account-scoped automatic-clone policy at Settings → Clone queue. This page is the durable configuration surface for background discovery; it does…',
      sourcePath: 'docs/features/repository-management/clone-queue-settings.md',
    },
    {
      id: 'repository-management/commit-and-push-all',
      category: 'repository-management',
      title: 'Commit and push all repositories',
      description:
        'One action that walks every repository Desktop Material knows about, pulls it, commits everything in its working directory under a single message you supply, and pushes the…',
      sourcePath: 'docs/features/repository-management/commit-and-push-all.md',
    },
    {
      id: 'repository-management/deleted-upstream-pull-recovery',
      category: 'repository-management',
      title: 'Deleted upstream pull recovery',
      description:
        "When a pull fails because the current branch's remote-tracking branch no longer exists — someone deleted it after merging a pull request, or renamed it on the remote — Desktop…",
      sourcePath:
        'docs/features/repository-management/deleted-upstream-pull-recovery.md',
    },
    {
      id: 'repository-management/direct-clone-progress',
      category: 'repository-management',
      title: 'Direct clone progress and long paths',
      description:
        'Direct clones register their repository and initial progress before waiting for the recovery queue. Selecting the new tab therefore has a valid clone state immediately. Git,…',
      sourcePath:
        'docs/features/repository-management/direct-clone-progress.md',
    },
    {
      id: 'repository-management/direct-clone-recovery',
      category: 'repository-management',
      title: 'Direct clone recovery',
      description:
        'Direct cloning records a recovery journal before creating its staging directory. If the application stops between those operations, a stale record can survive even though no…',
      sourcePath:
        'docs/features/repository-management/direct-clone-recovery.md',
    },
    {
      id: 'repository-management/external-stash-interoperability',
      category: 'repository-management',
      title: 'External stash interoperability',
      description:
        'Desktop Material inventories every entry returned from refs/stash within the bounded metadata-read budget, including stashes created by the Git CLI, another desktop client, or…',
      sourcePath:
        'docs/features/repository-management/external-stash-interoperability.md',
    },
    {
      id: 'repository-management/history-commit-hover-time',
      category: 'repository-management',
      title: 'History commit hover time',
      description:
        'History commit rows expose an accessible hover/focus card with the author and authored date. The date now carries both the exact localized timestamp and a second relative line…',
      sourcePath:
        'docs/features/repository-management/history-commit-hover-time.md',
    },
    {
      id: 'repository-management/ignored-files-to-local-submodule',
      category: 'repository-management',
      title: 'Ignored files to a local Cheap LFS submodule (local phase)',
      description:
        'A reviewed workflow that copies working files Git itself currently proves are ignored into a newly created local Git repository and registers that repository as a submodule of…',
      sourcePath:
        'docs/features/repository-management/ignored-files-to-local-submodule.md',
    },
    {
      id: 'repository-management/launchpad',
      category: 'repository-management',
      title: 'Launchpad',
      description:
        'Launchpad is the repository workspace for reviewing the items that need attention first. It groups repository-backed work into Pinned, Ready to merge, Unassigned, CI failing,…',
      sourcePath: 'docs/features/repository-management/launchpad.md',
    },
    {
      id: 'repository-management/multi-remote-fetch-sync',
      category: 'repository-management',
      title: 'Multi-remote fetch sync',
      description:
        "The repository toolbar's ordinary Fetch action now reflects the complete configured topology. A checkout with more than one Git remote is fetched from every configured remote,…",
      sourcePath:
        'docs/features/repository-management/multi-remote-fetch-sync.md',
    },
    {
      id: 'repository-management/named-stash-manager',
      category: 'repository-management',
      title: 'Named multi-stash manager',
      description:
        'The repository-wide Stash Manager inventories every stash entry returned by Git without a Desktop entry-count cap and supports more than one Desktop-managed stash per branch. A…',
      sourcePath: 'docs/features/repository-management/named-stash-manager.md',
    },
    {
      id: 'repository-management/network-and-wsl-repository-paths',
      category: 'repository-management',
      title: 'Network and WSL repository paths',
      description:
        'Add local repository accepts normal UNC shares, Windows mapped drives, and WSL UNC shares as first-class repository locations. It preserves the exact UNC root instead of…',
      sourcePath:
        'docs/features/repository-management/network-and-wsl-repository-paths.md',
    },
    {
      id: 'repository-management/open-folder-adds-repository',
      category: 'repository-management',
      title: 'Opening a folder adds the repository directly',
      description:
        'When a folder reaches Desktop Material from outside the app, a Git repository in that folder is added to the repository list and selected straight away. The Add local…',
      sourcePath:
        'docs/features/repository-management/open-folder-adds-repository.md',
    },
    {
      id: 'repository-management/parent-folder-repository-discovery',
      category: 'repository-management',
      title: 'Parent-folder repository discovery',
      description:
        'Add Local Repository can scan a chosen parent folder, preview every safely detected Git working tree, and add the reviewed result in one action. This is a local discovery aid…',
      sourcePath:
        'docs/features/repository-management/parent-folder-repository-discovery.md',
    },
    {
      id: 'repository-management/patch-series',
      category: 'repository-management',
      title: 'Patch-series exchange',
      description:
        'Open Repository → Repository tools → Exchange patch series to move a reviewable sequence of commits without publishing a branch.',
      sourcePath: 'docs/features/repository-management/patch-series.md',
    },
    {
      id: 'repository-management/post-clone-runner-provisioning',
      category: 'repository-management',
      title: 'Opt-in post-clone runner provisioning',
      description:
        'Desktop Material can create a repository-scoped GitHub Actions self-hosted runner immediately after an interactive clone succeeds. The choice is off by default, applies to one…',
      sourcePath:
        'docs/features/repository-management/post-clone-runner-provisioning.md',
    },
    {
      id: 'repository-management/private-repository-lock-badge',
      category: 'repository-management',
      title: 'Private-repository lock badge',
      description:
        "Desktop Material shows a separate filled lock beside a repository's normal leading glyph when GitHub metadata explicitly identifies the repository as private. The lock does not…",
      sourcePath:
        'docs/features/repository-management/private-repository-lock-badge.md',
    },
    {
      id: 'repository-management/publish-organization-picker',
      category: 'repository-management',
      title: 'Publish organization picker',
      description:
        'The Publish repository dialog uses a searchable listbox to choose who will own the new GitHub repository. The first choice is always None — publish to my personal account;…',
      sourcePath:
        'docs/features/repository-management/publish-organization-picker.md',
    },
    {
      id: 'repository-management/pull-previews',
      category: 'repository-management',
      title: 'Reviewed ordinary Git pull previews',
      description:
        'The application-menu Pull action and a right click on the toolbar Pull remote button are a review boundary for an ordinary, single-repository Git pull. Desktop Material fetches…',
      sourcePath: 'docs/features/repository-management/pull-previews.md',
    },
    {
      id: 'repository-management/quicktype-studio',
      category: 'repository-management',
      title: 'quicktype Studio',
      description:
        'Open Repository tools → File converter → quicktype Studio to work in a separate Desktop Material window. On the documentation hub, open Features → quicktype Studio. Both…',
      sourcePath: 'docs/features/repository-management/quicktype-studio.md',
    },
    {
      id: 'repository-management/README',
      category: 'repository-management',
      title: 'Repository management features / 儲存庫管理功能',
      description:
        'This category documents workflows that change which Git worktree Desktop Material is displaying or how a repository is represented in the application.',
      sourcePath: 'docs/features/repository-management/README.md',
    },
    {
      id: 'repository-management/release-backed-cheap-lfs',
      category: 'repository-management',
      title: 'Release-backed large-file storage',
      description:
        'The generated mark above is documentation artwork. It is not embedded in the pointer format and is not required by the transfer protocol.',
      sourcePath:
        'docs/features/repository-management/release-backed-cheap-lfs.md',
    },
    {
      id: 'repository-management/remote-web-pages',
      category: 'repository-management',
      title: 'Repository pages for every remote',
      description:
        'View on GitHub used to work only for a repository whose remote is on GitHub. It now opens the web page of any remote that has one, on GitHub, GitLab, Bitbucket, Azure DevOps,…',
      sourcePath: 'docs/features/repository-management/remote-web-pages.md',
    },
    {
      id: 'repository-management/repository-group-management',
      category: 'repository-management',
      title: 'Custom repository group management',
      description:
        'The repository side sheet groups rows under Pinned, Recent, one heading per GitHub owner, one per Enterprise host, Other, and any custom group a user has invented. A custom…',
      sourcePath:
        'docs/features/repository-management/repository-group-management.md',
    },
    {
      id: 'repository-management/repository-list-bulk-actions',
      category: 'repository-management',
      title: 'Repository list bulk actions',
      description:
        'The repository side sheet keeps its frequent workspace actions on one compact 44 px row: Add, Select, and More. More contains repository-group creation, workspace sync, and…',
      sourcePath:
        'docs/features/repository-management/repository-list-bulk-actions.md',
    },
    {
      id: 'repository-management/repository-list-group-collapse',
      category: 'repository-management',
      title: 'Repository list collapsible groups',
      description:
        'The repository side sheet has always grouped rows — Pinned, Recent, a custom group name, one heading per GitHub owner, one per Enterprise host, and Other for everything…',
      sourcePath:
        'docs/features/repository-management/repository-list-group-collapse.md',
    },
    {
      id: 'repository-management/repository-list-sync-summary',
      category: 'repository-management',
      title: 'Repository list sync summary',
      description:
        'Every row in the repository side sheet carries a small, low-emphasis second line under the repository name summarizing how far that repository has drifted from its tracked…',
      sourcePath:
        'docs/features/repository-management/repository-list-sync-summary.md',
    },
    {
      id: 'repository-management/repository-list-transfer',
      category: 'repository-management',
      title: 'Repository list transfer and Cheap LFS',
      description:
        'Repository list transfer moves a reviewed set of cloned repositories between Desktop Material profiles or machines. It is deliberately a clone recipe, not a credential or…',
      sourcePath:
        'docs/features/repository-management/repository-list-transfer.md',
    },
    {
      id: 'repository-management/repository-picker-filters-and-visibility',
      category: 'repository-management',
      title: 'Repository picker filters and visibility',
      description:
        'The repository side sheet combines text search with account, provider, and status filters so a large local workspace can be narrowed without changing its saved repository list.',
      sourcePath:
        'docs/features/repository-management/repository-picker-filters-and-visibility.md',
    },
    {
      id: 'repository-management/repository-tools-category-counts',
      category: 'repository-management',
      title:
        'Repository tools: category counts and a folding chip row / Repository tools：分類數目同摺得埋嘅分類列',
      description:
        'The Repository tools rail now says how many tools each category holds, how many are listed, and lets the category chips fold away so the tool list gets the room.',
      sourcePath:
        'docs/features/repository-management/repository-tools-category-counts.md',
    },
    {
      id: 'repository-management/repository-transfer',
      category: 'repository-management',
      title: 'Repository transfer',
      description:
        'Transfer repository moves a GitHub-backed repository into a repository owned by another signed-in GitHub account or organization. It is available from the Repository menu, the…',
      sourcePath: 'docs/features/repository-management/repository-transfer.md',
    },
    {
      id: 'repository-management/reviewed-batch-sync',
      category: 'repository-management',
      title: 'Reviewed batch repository sync',
      description:
        'The repository picker exposes Sync repositories for workspace-scale network updates. The dialog loads the current persisted repositories, selects all by default, and lets the…',
      sourcePath: 'docs/features/repository-management/reviewed-batch-sync.md',
    },
    {
      id: 'repository-management/reviewed-bulk-branch-deletion',
      category: 'repository-management',
      title: 'Reviewed bulk branch deletion and merge cleanup',
      description:
        'The Branches side sheet includes a compact cleanup panel for removing several local branches in one reviewed batch. Current, default, and remote-only branches never enter the…',
      sourcePath:
        'docs/features/repository-management/reviewed-bulk-branch-deletion.md',
    },
    {
      id: 'repository-management/selective-stashes',
      category: 'repository-management',
      title: 'Selective stashes',
      description:
        'The Stash Manager can save all working-tree changes or only an explicitly reviewed set of changed files. Selected scope operates on whole paths: it does not imply partial-line…',
      sourcePath: 'docs/features/repository-management/selective-stashes.md',
    },
    {
      id: 'repository-management/sparse-checkout',
      category: 'repository-management',
      title: 'Guided sparse checkout',
      description:
        'Desktop Material manages cone-mode sparse checkout through a three-step Choose/Adjust/Restore → Review selection → Apply and refresh guide. The workflow changes which tracked…',
      sourcePath: 'docs/features/repository-management/sparse-checkout.md',
    },
    {
      id: 'repository-management/stash-export',
      category: 'repository-management',
      title: 'Stash export and recovery dialog',
      description:
        "The Stash Manager's separate non-blocking dialog has Manage, Export, History, and Appearance and voice tabs. Export searches names, branch associations, and exact stash object…",
      sourcePath: 'docs/features/repository-management/stash-export.md',
    },
    {
      id: 'repository-management/submodule-repository-navigation',
      category: 'repository-management',
      title: 'Temporary submodule repository navigation',
      description:
        "Desktop Material can display an initialized submodule as a repository in the current workspace without importing that submodule into the app's saved repository catalog.",
      sourcePath:
        'docs/features/repository-management/submodule-repository-navigation.md',
    },
    {
      id: 'repository-management/submodule-subtree-and-remote-creation',
      category: 'repository-management',
      title: 'Submodule, subtree, and remote creation workflows',
      description:
        'Repository Settings brings dependency topology into one workspace. The Submodules surface can add, clone/update, synchronize, configure, remove, or temporarily open a recorded…',
      sourcePath:
        'docs/features/repository-management/submodule-subtree-and-remote-creation.md',
    },
    {
      id: 'repository-management/sync-merge-cleanup',
      category: 'repository-management',
      title: 'Verified merge-and-cleanup repository sync',
      description:
        'The Sync repositories dialog includes a reviewed Merge completed work into main, push, then clean up operation. It integrates eligible local branch tips into main, pushes main…',
      sourcePath: 'docs/features/repository-management/sync-merge-cleanup.md',
    },
    {
      id: 'repository-management/tag-lifecycle-management',
      category: 'repository-management',
      title: 'Tag lifecycle management',
      description:
        "Desktop Material's Repository tools → Tag lifecycle surface manages local and remote Git tags without an editable command line. It provides a bounded inventory, creation and…",
      sourcePath:
        'docs/features/repository-management/tag-lifecycle-management.md',
    },
    {
      id: 'review-and-diff/changed-file-tree-view',
      category: 'review-and-diff',
      title: 'Changed-file tree view',
      description:
        'Changes, commit History, and pull-request file lists share a persisted Flat/Tree selector. Tree mode groups safe repository-relative paths into a deterministic depth-first…',
      sourcePath: 'docs/features/review-and-diff/changed-file-tree-view.md',
    },
    {
      id: 'review-and-diff/changed-file-trees-and-diff-context',
      category: 'review-and-diff',
      title: 'Changed-file trees and diff context',
      description:
        'Desktop Material can organize changed files by directory and remember how much surrounding text to reveal. Both features are presentation preferences: they do not modify…',
      sourcePath:
        'docs/features/review-and-diff/changed-file-trees-and-diff-context.md',
    },
    {
      id: 'review-and-diff/expanded-diff-context',
      category: 'review-and-diff',
      title: 'Expanded diff context',
      description:
        'Diff Options can automatically reveal whole-file context for eligible text diffs and can set manual expansion steps to 20, 50, or 100 lines. The preference is local…',
      sourcePath: 'docs/features/review-and-diff/expanded-diff-context.md',
    },
    {
      id: 'review-and-diff/README',
      category: 'review-and-diff',
      title: 'Review and diff features / 覆核同差異功能',
      description:
        "This category documents in-app presentations for safely reviewing repository changes without changing Git's underlying patch or selection behavior.",
      sourcePath: 'docs/features/review-and-diff/README.md',
    },
    {
      id: 'review-and-diff/structured-csv-and-tsv-diffs',
      category: 'review-and-diff',
      title: 'Structured CSV and TSV diffs',
      description:
        'Changed .csv and .tsv files can switch between the ordinary Code diff and an accessible Table diff. RFC-4180 quoting, escaped delimiters, CRLF/LF, and multiline quoted fields…',
      sourcePath:
        'docs/features/review-and-diff/structured-csv-and-tsv-diffs.md',
    },
    {
      id: 'review-and-diff/structured-data-and-tga-previews',
      category: 'review-and-diff',
      title: 'Structured data and TGA previews',
      description:
        'Desktop Material provides bounded, in-app review modes for delimited text and TGA image changes while preserving the existing Git diff as the source of truth.',
      sourcePath:
        'docs/features/review-and-diff/structured-data-and-tga-previews.md',
    },
    {
      id: 'review-and-diff/tga-image-previews',
      category: 'review-and-diff',
      title: 'TGA image previews',
      description:
        'Desktop Material can review supported .tga changes through the existing image-diff modes after an in-memory conversion to a PNG data URL. It supports uncompressed 24/32-bit…',
      sourcePath: 'docs/features/review-and-diff/tga-image-previews.md',
    },
    {
      id: 'review-and-diff/theme-aware-diff-surfaces',
      category: 'review-and-diff',
      title: 'Theme-aware diff surfaces',
      description:
        'Desktop Material keeps every text diff surface on the active Material surface token. Unified CodeMirror context rows and standalone side-by-side diffs use the same theme-aware…',
      sourcePath: 'docs/features/review-and-diff/theme-aware-diff-surfaces.md',
    },
  ]

/** Every category directory present under `docs/features`. */
export const DocsBrowserCategories: ReadonlyArray<IDocsBrowserCategory> = [
  {
    name: 'agent-api',
    label: 'Agent Api',
    count: 2,
  },
  {
    name: 'collaboration',
    label: 'Collaboration',
    count: 9,
  },
  {
    name: 'design-system',
    label: 'Design System',
    count: 37,
  },
  {
    name: 'identity-and-workspace',
    label: 'Identity And Workspace',
    count: 21,
  },
  {
    name: 'integrations',
    label: 'Integrations',
    count: 38,
  },
  {
    name: 'linux-tui',
    label: 'Linux Tui',
    count: 17,
  },
  {
    name: 'quality-and-reliability',
    label: 'Quality And Reliability',
    count: 23,
  },
  {
    name: 'reference',
    label: 'Reference',
    count: 136,
  },
  {
    name: 'repository-management',
    label: 'Repository Management',
    count: 48,
  },
  {
    name: 'review-and-diff',
    label: 'Review And Diff',
    count: 8,
  },
  {
    name: 'root',
    label: 'Root',
    count: 2,
  },
  {
    name: 'wiki',
    label: 'Wiki',
    count: 27,
  },
]

/** How many articles the bundle carries. Asserted against the tree in CI. */
export const DocsBrowserArticleCount = 368
