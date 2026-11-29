# Compose a formatted passage

When writing an issue description or comment, a pull or merge request description, release notes, or a review comment or reply, place the cursor in the Markdown field and choose **Compose formatted passage**. Use bold and italic in the local editor, then choose **Insert into Markdown**. The insertion replaces the selection, if any. **Cancel** returns to the original draft. Review the Markdown before submitting.

Existing Markdown stays in the source field. Code suggestions, commit messages, patch text and command inputs use plain text. The editor accepts pasted text and has no upload, preview fetch, or cloud service. Changes reach the existing review and submission workflow only after insertion. If the source changes while the editor is open, reopen it at the new insertion point.

## Distribution and source

The desktop package includes TinyMCE Community 8.11.0 under GPL-2.0-or-later. Its self-hosted instance runs from a local sandboxed document. TinyMCE copyright and third-party notices, both GPL texts, the exact upstream source including build instructions, DOMPurify source, and the integration sources ship in the installed application's `static/rich-editor/` directory. The accompanying build script identifies and verifies every downloaded upstream input. Its runtime subset includes core, the DOM model, default icons, Silver theme and Oxide skin. It uses no premium plugins.

The desktop release workflows attach `Desktop-Material-Rich-Editor-Source.tar.gz`, containing the notices, upstream archives, integration sources, and a ZIP of the tagged Desktop Material source. The existing MIT grant and copyright notice on the original Desktop Material source are preserved. Recipients may use the editor combination under the applicable GPL terms. Upstream license texts and notices accompany their components.

- [TinyMCE source at the pinned revision](https://github.com/tinymce/tinymce/tree/472adf35a45153e271a261f6c0b68a54d2d2d30a)
- [TinyMCE self-hosted GPL configuration](https://www.tiny.cloud/docs/tinymce/latest/license-key/)
- [DOMPurify 3.4.17 source](https://github.com/cure53/DOMPurify/tree/3.4.17)
