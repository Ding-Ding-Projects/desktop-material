# Universal-feature completeness inventory

The universal-feature completeness inventory is the repository's explicit map
from each required user-facing feature to each user-facing surface that must
ship it. It prevents a feature from disappearing simply because a discovery
scan no longer finds the implementation that used to register it.

## Contract

The inventory is hand-written and uses stable feature and surface identifiers.
Every required feature appears once for every applicable surface. Each entry
records separate references for:

- the production implementation or registration;
- the user-facing documentation article and localized copy;
- the persistence boundary, when the feature stores state;
- focused test coverage;
- interaction evidence from the built artifact; and
- a real capture record for visible behavior.

Those references are independent evidence fields. A source registration proves
only that the repository names or wires the feature; it does not prove that the
feature is complete, reachable, functional, accessible, localized, persistent,
tested, exercised in the built application, or visually verified.

The current machine-readable manifest is
[`evidence-paths.json`](../../../app/test/fixtures/feature-completeness/evidence-paths.json).
It contains all **62** canonical feature IDs in canonical order and uses schema
version 2 with seven independent dimensions: `implementation`, `documentation`,
`localization`, `persistence`, `focusedTest`, `builtArtifactInteraction`, and
`realCapture`. Each dimension is an array of records, so one feature can cite
more than one file without collapsing separate proof into a single path.

Each record is explicitly `present`, `pending`, or `blocked`. A `present` record
names repository-relative paths that were found during read-only inspection;
it does not promote the feature to complete. `pending` and `blocked` records
must carry a reason. The completion verdict walks every record, checks every
claimed-present path, and remains incomplete while any required evidence is
pending or blocked. The August 21 ultra-speed pass intentionally leaves the
runtime, persistence, built-artifact interaction, and real-capture dimensions
pending where they were not independently verified; that state is evidence of
an open gate, not a missing file to be papered over.

The inventory also records a documented equivalent when a requirement cannot
be implemented literally on a particular surface. The reason and the closest
accessible behavior must be explicit. A blank field, placeholder, sibling-app
delegation, discovery-only record, or undocumented exemption leaves that entry
incomplete.

## Fail-closed behavior

The completeness check compares the hand-written manifest with the canonical
feature identifiers and required dimensions. It must fail when:

- a required feature or surface is absent from the inventory;
- an entry is duplicated or uses an unknown identifier;
- any required evidence dimension is missing, empty, malformed, or no longer
  resolves exactly;
- a `present` record names a missing repository path;
- a `pending` or `blocked` record has no reason; or
- a surface delegates its required behavior to another surface; or
- a documented equivalent omits its reason or accessible behavior.

Inventory validity and completion are separate verdicts. A valid manifest can
have an incomplete completion verdict while evidence is honestly pending. The
dedicated completion gate nevertheless asserts `complete === true`; with the
current deferred evidence it is expected to be red, and its failure message
prints the exact pending, blocked, or missing paths that must be resolved. The
focused contract test exercises both verdicts and mutates every row and every
dimension using the row's actual ID and record content, including missing paths
and missing pending reasons.

A negative regression check must deliberately remove one required feature,
surface, and evidence reference at a time, observe failure, restore the record,
and observe success. Exact identifiers and boundaries are required so a
commented line, descendant path, or renamed symbol containing the old name
cannot satisfy the check accidentally.

## Evidence boundary for the current registration pass

The current ultra-speed pass registers missing universal-feature identifiers
and their coverage metadata. It intentionally does not run tests, reviews,
audits, captures, builds, or packaging. Therefore this pass must not be cited as
proof that the registered features themselves are implemented or verified.
Every evidence field remains accountable to the artifact it names, and any
field without current evidence remains incomplete until that evidence is
produced in a later verification pass.

The companion
[`canonical-surfaces.json`](../../../app/test/fixtures/feature-completeness/canonical-surfaces.json)
prevents a whole user-facing surface from disappearing between feature rows.
It explicitly repeats all 62 canonical feature IDs for the Windows desktop,
Linux terminal, and documentation-page families. Its current route inventory
contains 299 desktop popup/teleport routes, 13 terminal screens, and 131 served
HTML pages. A focused test derives the live route sets independently and fails
when a feature, route, or source inventory is removed, added without review, or
stale.

Surface enumeration and feature evidence remain separate verdicts. A complete
surface matrix proves that every feature has an accountable destination; it
does not turn a pending implementation, localization, persistence, test,
built-artifact interaction, or real capture into present evidence.

## Product requirements crosswalk

The [machine-readable product requirements crosswalk](../../assets/site/required-feature-crosswalk.json)
tracks the 126 reviewed requirements across the application, documentation,
associated browser extension, and repository. The 62 evidence families above
use a different taxonomy. A requirement can reference multiple evidence
families, and multiple requirements can reference the same family.

| Review state | Requirements | Meaning |
| --- | ---: | --- |
| Evidence candidate | 95 | An existing evidence family or source reference can be used in the next review. |
| Pending review | 20 | The requirement still needs source mapping, implementation, or verification. |
| Outside product scope | 11 | The row records the specific product or condition that puts it outside this scope. |

The crosswalk grants no completion credit. Its scope labels identify owning
surfaces for follow-up. Each owning surface still needs independent implementation
and verification, including platform-specific equivalents where required.
Use the evidence-family IDs to match records in the evidence manifest.

### Implementation and review gaps

| Requirement | Work needed |
| --- | --- |
| `vocabulary-drop-apply` | Verify window-wide drop, persistence, invalid input, sounds, and restoration in the built application. |
| `action-sound-effects` | Separate the current sound preference controls from a single non-blocking action playback service. Verify enable, disable, restart persistence and unavailable audio. |
| `info-icon-guidance` | Inventory the settings and contextual controls with adjacent keyboard-usable explanations. |
| `settings-quick-add` | Provide contextual setting entrypoints that open the actual related control and return focus to the originating workflow. |
| `data-folder-choice` | Folder selection, validated migration, rollback, and local profile history need coverage. |
| `blank-editors` | Identify applicable empty editors, then add useful presets and preserve the existing manual start path. |
| `honest-monetization` | Verify application, documentation and extension surfaces for clear no-cost use and truthful handling of external paid integrations. |
| `first-account-owner` | Desktop provider sign-in is distinct from product registration. Audit private web panel provisioning and any other owner-creating setup before deciding applicability. |
| `dockview-workspace` | The pinned workspace integration and preservation of tab behavior need proof. |
| `rich-text-editor` | Inventory the rich text controls and verify the editor in each applicable surface. |
| `minecraft-world-generator` | A bounded generator is under separate development. Review its merged source for exact version selection, output handling and supported-platform limits before evaluating runtime evidence. |
| `screen-recording` | Provide a current genuine recording tied to a built release and link it from the repository. |
| `mobile-documentation` | Verify documented workflows remain reachable at 360 px, with no wide-only actions or lost navigation. |
| `portable-documentation-companion` | A source-bound portable documentation build and launch evidence are needed. |
| `interactive-setup` | Provide guided setup for all manually supplied values, validate them before writing, and exercise interactive and unattended paths independently. |
| `self-signing` | The Squirrel package is unsigned. Determine which associated extension distributions require a project-owned CRX3 signature and verify that format when delivered. |
| `human-time-estimate` | Add or locate a reasoned estimate for equivalent manual work in the repository documentation. |
| `vocabulary-hash-lock` | Locate or wire the dictionary-derived local build and publication check without tracking private vocabulary or its digest. |
| `discussion-records` | Discussions are enabled. Verify the current task and release records and their linked evidence or supported fallback. |
| `project-board` | Verify the relevant repository-linked Project and task item status where permissions permit. |

### Requirement index

| Requirement | Owning surface | Review state |
| --- | --- | --- |
| `job-experience-document-label` | application | Outside product scope. Desktop Material has no employment-document workflow. |
| `language` | application, documentation, browser-extension | Evidence candidate |
| `funny-emoji` | application, documentation, browser-extension | Evidence candidate |
| `personal-vocabulary` | application, documentation, browser-extension | Evidence candidate |
| `vocabulary-drop-apply` | application, browser-extension | Pending review |
| `school-mode` | application, documentation, browser-extension | Evidence candidate |
| `narration` | application, documentation | Evidence candidate |
| `action-sound-effects` | application, browser-extension | Pending review |
| `scheduled-settings` | application, documentation | Evidence candidate |
| `display-name` | application | Evidence candidate |
| `adhd-modes` | application, documentation | Evidence candidate |
| `dim-sum` | application, documentation | Evidence candidate |
| `dim-sum-photo-source` | application, documentation, repository | Evidence candidate |
| `material-design` | application, documentation, browser-extension | Evidence candidate |
| `workflow-navigation` | application, documentation, browser-extension | Evidence candidate |
| `motion` | application, documentation, browser-extension | Evidence candidate |
| `live-charts` | application, documentation, browser-extension | Evidence candidate |
| `update-coming-soon` | application, documentation, browser-extension | Evidence candidate |
| `appearance-editor` | application, documentation, browser-extension | Evidence candidate |
| `color-picker` | application, documentation, browser-extension | Evidence candidate |
| `logo-customization` | application, documentation | Evidence candidate |
| `overlay-panels` | application, documentation, browser-extension | Evidence candidate |
| `collapse-filters` | application, documentation, browser-extension | Evidence candidate |
| `accessibility-sizing` | application, documentation, browser-extension | Evidence candidate |
| `functional-ui` | application, documentation, browser-extension | Evidence candidate |
| `onboarding-wizard` | application | Evidence candidate |
| `extension-support` | application | Evidence candidate |
| `tabs` | application, documentation, browser-extension | Evidence candidate |
| `regex-search` | application, documentation, browser-extension, repository | Evidence candidate |
| `command-palette` | application, documentation, browser-extension | Evidence candidate |
| `context-menus` | application, documentation, browser-extension | Evidence candidate |
| `menu-shortcuts` | application, documentation, browser-extension | Evidence candidate |
| `rich-controls` | application, documentation, browser-extension | Evidence candidate |
| `guided-forms` | application, documentation, browser-extension | Evidence candidate |
| `info-icon-guidance` | application, documentation, browser-extension | Pending review |
| `settings-explanations` | application, documentation, browser-extension | Evidence candidate |
| `settings-quick-add` | application, documentation, browser-extension | Pending review |
| `data-folder-choice` | application | Pending review |
| `blank-editors` | application, documentation | Pending review |
| `super-confirmation` | application, documentation, browser-extension | Evidence candidate |
| `element-locks` | application, documentation, browser-extension | Evidence candidate |
| `support-tickets` | application, documentation | Evidence candidate |
| `unlock-ladder` | application, documentation | Evidence candidate |
| `authenticator` | application, documentation | Evidence candidate |
| `qr-pairing` | application, documentation | Evidence candidate |
| `honest-monetization` | application, documentation, browser-extension | Pending review |
| `first-account-owner` | application, repository | Pending review |
| `local-history` | application, documentation | Evidence candidate |
| `exports` | application, documentation, browser-extension | Evidence candidate |
| `bulk-actions` | application, documentation, browser-extension | Evidence candidate |
| `changelog` | application, documentation | Evidence candidate |
| `offline-docs` | application | Evidence candidate |
| `rendered-provider-text` | application, documentation, browser-extension | Evidence candidate |
| `notifications` | application, documentation, browser-extension | Evidence candidate |
| `dockview-workspace` | application, documentation | Pending review |
| `rich-text-editor` | application, documentation, browser-extension | Pending review |
| `file-converter` | application, documentation | Evidence candidate |
| `base64-tools` | application, documentation | Evidence candidate |
| `quicktype-studio` | application, documentation | Evidence candidate |
| `virtual-disk-manager` | application, documentation | Evidence candidate |
| `minecraft-server-manager` | application | Evidence candidate |
| `minecraft-world-generator` | application | Pending review |
| `ollama-suite` | application, documentation | Evidence candidate |
| `external-editor` | application | Evidence candidate |
| `download-handoff` | browser-extension, application | Evidence candidate |
| `forge-publishing` | application | Evidence candidate |
| `progress-recovery` | application, documentation, browser-extension | Evidence candidate |
| `drawesome-drawing` | application | Evidence candidate |
| `completeness-parity` | application, documentation, browser-extension, repository | Evidence candidate |
| `front-provenance` | application, documentation, browser-extension | Evidence candidate |
| `product-evidence` | repository, documentation, application | Evidence candidate |
| `screen-recording` | application, repository | Pending review |
| `design-reference-parity` | application, documentation | Evidence candidate |
| `design-folder` | repository | Evidence candidate |
| `layout-verification-matrix` | application, documentation | Evidence candidate |
| `public-screenshot-gallery` | repository, documentation | Evidence candidate |
| `landing-site` | documentation | Evidence candidate |
| `mobile-documentation` | documentation | Pending review |
| `installer-download-button` | documentation | Evidence candidate |
| `feature-articles` | documentation | Evidence candidate |
| `vendored-fonts` | documentation, application, repository | Evidence candidate |
| `shared-link-embed` | repository, documentation | Evidence candidate |
| `homepage-link` | repository, documentation | Evidence candidate |
| `vocabulary-unlock-boundary` | documentation, application | Outside product scope. The public documentation remains anonymous and carries no private mapping. |
| `portable-documentation-companion` | documentation, repository | Pending review |
| `documentation-pdf-edition` | documentation, repository | Evidence candidate |
| `status-hub` | application, documentation, repository | Evidence candidate |
| `discord-status-bridge` | application | Outside product scope. Applies to the separate Status Hub service. |
| `panic-webhooks` | application | Outside product scope. Applies to the separate Status Hub service. |
| `tidbyt-displays` | application | Outside product scope. Applies to the separate Status Hub service. |
| `build-entrypoints` | repository | Evidence candidate |
| `fresh-build-run-command` | repository | Evidence candidate |
| `interactive-setup` | application, repository, documentation | Pending review |
| `dependency-fetcher` | repository | Evidence candidate |
| `bundled-dependencies` | application | Evidence candidate |
| `squirrel-installer` | application, repository | Evidence candidate |
| `self-signing` | repository, browser-extension | Pending review |
| `auto-updates` | application | Evidence candidate |
| `app-icon` | application, repository | Evidence candidate |
| `release-workflow` | repository | Evidence candidate |
| `release-timing` | repository | Evidence candidate |
| `release-line-counts` | repository | Evidence candidate |
| `release-dim-sum-photo` | repository | Evidence candidate |
| `dim-sum-code-names` | application, documentation, repository | Evidence candidate |
| `ci-bootstrap` | repository | Evidence candidate |
| `runner-selection` | repository | Evidence candidate |
| `encrypted-public-builder` | repository | Outside product scope. Applies to private repositories. |
| `tabbed-readme` | repository | Evidence candidate |
| `human-time-estimate` | repository | Pending review |
| `sanitized-instruction-copy` | repository | Evidence candidate |
| `agents-md-vocabulary-block` | repository | Evidence candidate |
| `vocabulary-hash-lock` | repository | Pending review |
| `roadmap-checklist` | repository | Evidence candidate |
| `feature-docs` | repository | Evidence candidate |
| `postman-collections` | repository | Evidence candidate |
| `wiki-documentation-sync` | repository, documentation | Evidence candidate |
| `handoff-record` | repository | Evidence candidate |
| `closeout-prompt` | repository | Evidence candidate |
| `discussion-records` | repository | Pending review |
| `project-board` | repository | Pending review |
| `operational-skill` | repository | Evidence candidate |
| `readme-prompt-banner` | Separate product | Outside product scope. Applies to the separate shared instructions repository. |
| `shared-instruction-editions` | Separate product | Outside product scope. Applies to the separate shared instructions repository. |
| `project-profile` | Separate product | Outside product scope. Maintained in the separate shared instructions repository. |
| `roblox-model-catalogue` | Separate product | Outside product scope. Desktop Material is not a Roblox game. |
| `roblox-visual-realism` | Separate product | Outside product scope. Desktop Material is not a Roblox game. |


## Security and privacy

Inventory entries contain stable identifiers and repository-relative evidence
references only. They must not contain credentials, private vocabulary,
machine-specific paths, private host details, or user content. Public records
describe missing evidence factually without embedding private inputs.

## Related articles

- [Command palette coverage](command-palette-coverage-gaps.md)
- [Offline documentation browser](offline-documentation-browser.md)
- [The Material Design 3 site](material-design-3-site.md)

