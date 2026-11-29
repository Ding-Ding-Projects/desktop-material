# Browser-extension download handoff

## Status

Desktop Material now owns the Windows desktop surfaces, a checked-in unpacked
browser-extension entry, and a bounded native-messaging contract for a
browser-extension download handoff. The extension is not presented as
installed: this repository still does not ship a native host executable or a
registered host manifest, so the integration reports unavailable rather than
pretending the in-app browser or a File Explorer shell extension can initiate
this feature.

The existing **Preferences → Integrations** surface exposes this exact
unavailable state. It is a real status card inside the current frozen interface,
not a new destination or a browser-page mock.

## Behaviour

The checked-in `browser-extension/` package adds a Manifest V3 service worker
and a small options page. A user action on a link is the only producer: it
reads the locally configured Windows destination, validates the request, and
uses `chrome.runtime.connectNative` to submit it. It does not observe or
replace the browser's ordinary download stream in the background.

An installed native-messaging host may submit one strict JSON request with an
HTTPS/HTTP source, suggested file name, chosen local destination, bounded id,
and timestamp. Unknown fields, invalid paths, unsupported schemes, control
characters, and unbounded payload values are rejected before a renderer can
see them.

When a genuine request reaches the desktop owner, it renders three separate
existing-dialog-system surfaces:

1. **Start download** names the file, source, and destination and requires an
   explicit confirmation before any transfer.
2. **Downloading** is a separate operation-progress surface showing truthful
   bytes, rate where available, pause, resume, and cancel controls.
3. **Completion** is a distinct completion dialog/notification-ready state
   naming the output rather than a background-only table entry.

The desktop queue supplies the eventual native-host executor a unique
same-volume temporary path, validates that it is a regular file, and atomically
materializes only the approved destination. It refuses to overwrite an existing
destination. A cancelled or failed transfer removes temporary output and never
claims a completed file.

## Security and boundaries

The handoff deliberately refuses to use either the app-hosted internal browser
download-blocked route or the File Explorer shell extension as proof of browser
extension integration. Renderer IPC is also not a native-messaging substitute.
The current code is a receiving foundation plus an unpacked extension source
tree, not an installed browser integration or a mocked browser page.
`app/src/lib/browser-extension-native-messaging.ts` implements native frame
bounds, strict UTF-8/JSON decoding, response framing, request validation, and
host-manifest generation. It also emits fixed `reg.exe` argv for the per-user
Chrome/Edge registry location; callers must execute that argv without a shell.
Host-manifest generation refuses wildcard origins and requires both an exact
32-character Chrome extension ID and an absolute Windows executable path.

The checked-in source can be loaded unpacked for contract review. Packaged
Chrome and Edge distribution requires a genuine CRX3 and a stable,
owner-approved extension ID. The native-messaging host must use that exact ID
and a real executable path. Desktop Material's Squirrel installer remains
unsigned, and this browser extension uses a separate signing path.

### Package and verify a CRX3

Run the Node command from the repository root. The release operator supplies
the existing project-owned RSA private key from approved protected storage on
standard input, as PEM. The public extension ID must come from the approved
identity record. Keep the key out of arguments, environment variables, files
in the checkout, and logs. If the approved identity or key is unavailable,
the packed release stays pending.

```text
node script/package-browser-extension.mjs pack <extension-id> <output.crx> <commit-sha>
node script/package-browser-extension.mjs verify <extension-id> <output.crx>
```

The pack command reads the tracked extension source from the specified commit
and refuses a mismatched identity or existing output file. The verify command
reads the emitted CRX3, derives the public extension ID, and verifies the
signature over the signed header and ZIP payload. Keep the reported source
commit, public extension ID, and package SHA-256 with the release record. The
signature proves possession of the corresponding project key. Browser
installation eligibility, store approval, and native-messaging functionality
require separate verification. See Chromium's
[CRX3 format](https://chromium.googlesource.com/chromium/src/+/main/components/crx_file/crx3.proto)
and
[package creator](https://chromium.googlesource.com/chromium/src/+/main/components/crx_file/crx_creator.cc).

The host-manifest builder remains available for an installed host to use.
Signed-package release, native-host installation, and end-to-end browser
handoff remain pending.

## Verification

Focused tests cover strict request parsing, native-messaging framing, exact
host-origin generation, and the three owned surface states. The extension has
not been loaded into a browser, because no host executable is registered in
this build. Native-host installation, real browser interaction, packaged
runtime interaction, and captures therefore remain pending and are not claimed.

## Personal wording in extension options

Drop one local vocabulary JSON file on the options page or choose it with the file picker. The complete version-1 file is validated before replacing the previous wording. Select **Restore original wording** to remove it from extension-local storage. The language selector supports English, Hong Kong Cantonese and both together. Wording applies only to extension-owned options labels and feedback. The extension never inserts it into visited pages, context-menu actions, download paths, browser history, native messages or exports. The destination remains a separate preference. Browser interaction and restart persistence have not been verified for this update.

## Contextual help in extension options

The information button above each of the five controls opens guidance about that control. The destination guidance describes valid paths. Save explains when the destination takes effect. Language describes immediate presentation changes. Import lists the accepted file limits and rejection behavior. Restore explains what is removed and how to reimport. Use Enter or Space to toggle a panel and Escape while focused inside it to collapse it. Open panels last only for the current options page. The labels and guidance follow the chosen language and personal wording. Browser interaction and narrow-layout checks are pending.
