# Drawing and image annotation

Open **Repository tools → Sketch pad** for the blank board. To mark a local PNG, JPEG or WebP, choose **Annotate a local image**. In an added, deleted or side-by-side image diff, **Annotate image** opens the same tools with that version as the background. Drawing leaves the original file and its working changes untouched.

## Annotate a preview

In Swipe, Onion Skin or Difference, set the comparison slider, then choose **Annotate comparison**. This makes a local still of those two rendered image layers at the selected comparison setting. Nothing outside the comparison is included.

In the document reader, release notes and other formatted Markdown previews, choose **Choose an annotation target**. Select a passage first to annotate just its text, or choose a numbered page of the full text. Text pages are reflowed onto the drawing board. Loaded images and video frames appear separately. A media source that cannot be read under browser origin protections stays unavailable.

## Draw and revise

Select **Tools** and a pen, then draw with a mouse, pen or finger. **Ink** changes colour and **Size** changes the width. Hold Shift to constrain the stroke to one of eight directions. The drawing section accepts these shortcuts while it holds focus.

| Tool | Key | Behaviour |
| --- | --- | --- |
| Pencil | P | Fine strokes that thin at higher speed |
| Pen | N | Medium strokes that thin at higher speed |
| Fineliner | F | Narrow, constant-width marks |
| Marker | M | Broad, opaque marks |
| Highlighter | H | Broad, translucent marks |
| Brush | B | Strong variation with speed |
| Fountain Pen | I | Width follows stroke direction |
| Eraser | E | Removes ink inside the swept area and reveals the background |

Right-click a pen to see its shortcut. Dock the toolbar above or below the drawing with its button, or drag its handle onto that half of the board. The docking and minimized preferences are stored locally.

**Undo** and **Redo** move through local revisions. Clearing the board requires the two confirmation keys and slider. Undo can restore the cleared marks. The board retains up to 500 edits and 2,000 samples per stroke. The status line reports storage and export errors.

## Change appearance and locks

Open **Edit drawing appearance**, or use **Settings → Appearance → Drawing appearance and locks**. Choose a paper colour, toolbar theme or toolbar animation setting. The paper colour is included in exported drawings. Reduced motion and low-stimulation settings still take precedence. **Element locks** opens the existing local control locks for the drawing surface and toolbar.

## Save and reopen

Strokes and revision position are stored on this device. Open the same image content again to resume annotation. A revision opened in another view is checked before saving. When the device cannot save a drawing, export it before closing. An unreadable stored drawing is protected against replacement.

**Repository tools → Export repository artifacts → Choose drawing to export** opens the board from the export catalogue. **Copy as SVG**, **Save SVG**, and **PNG 1×**, **2×**, or **3×** export the background and the visible annotations together. The base board measures 1,000 × 560 pixels. Source images fit within that board; PNG exports at 3× measure 3,000 × 1,680 pixels. Nothing is uploaded.

## Verification status

Desktop runtime interaction and export fidelity are unverified for this revision. The drawing uses a bounded local edit history for immediate Undo and Redo.
A successful drawing save also queues a revision of its validated marks and
cursor in a per-drawing Git repository under the active application profile.
The repository key is a digest of the local drawing identifier. It contains
the drawing state and action descriptions, while the original image stays in
its original location. Revisions are local and the drawing uses its existing
storage even if a history write fails. An existing drawing becomes the first
recorded state when it is next edited.

The sketch pad's edit controls continue to use the active drawing state.
Browsing and restoring older Git-backed drawing revisions from the sketch pad
still needs a history surface. Packaged persistence and restore verification
have not been performed for this change.
