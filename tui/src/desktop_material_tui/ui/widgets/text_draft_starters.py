"""Starting points for editable terminal text areas, scoped to the active repository."""

from __future__ import annotations

from pathlib import Path

from textual.app import ComposeResult
from textual.containers import VerticalScroll
from textual.screen import ModalScreen
from textual.widgets import Button, Label, Select, Static, TextArea

from .responsive_layout import ScrollableToolbar


# Read templates only for their actual document type. Other forms start from their
# own input and explicitly saved draft, never an invented message or command.
FILES = {
    "issue-body": (".github/ISSUE_TEMPLATE.md", "ISSUE_TEMPLATE.md"),
    "pr-body": (".github/PULL_REQUEST_TEMPLATE.md", "PULL_REQUEST_TEMPLATE.md",
                "docs/pull_request_template.md", ".github/pull_request_template.md"),
    "pr-review-body": (".github/PULL_REQUEST_REVIEW_TEMPLATE.md",),
    "release-body": (".github/RELEASE_TEMPLATE.md",),
    "commit-body": (".gitmessage", ".gitmessage.txt"),
}


def repository_templates(root: Path | None, field_id: str) -> list[tuple[str, str]]:
    if root is None or field_id not in FILES:
        return []
    result: list[tuple[str, str]] = []
    try:
        base = root.resolve(strict=True)
        paths = [base / name for name in FILES[field_id]]
        if field_id == "issue-body":
            folder = base / ".github" / "ISSUE_TEMPLATE"
            if folder.is_dir() and folder.resolve().is_relative_to(base):
                paths.extend(sorted(folder.glob("*.md"))[:12])
        seen: set[Path] = set()
        for path in paths:
            resolved = path.resolve()
            if resolved in seen or not resolved.is_relative_to(base) or not resolved.is_file():
                continue
            seen.add(resolved)
            with resolved.open("rb") as stream:
                data = stream.read(65537)
            if len(data) > 65536 or b"\x00" in data:
                continue
            result.append((str(path.relative_to(base)), data.decode("utf-8-sig")))
    except (OSError, UnicodeError, RuntimeError):
        pass
    return result


class TextDraftDialog(ModalScreen[tuple[str, str] | None]):
    BINDINGS = [("escape", "cancel", "Cancel")]

    def __init__(self, choices: list[tuple[str, str]], current: str) -> None:
        super().__init__()
        self.choices = choices
        self.current = current

    def compose(self) -> ComposeResult:
        with VerticalScroll(classes="modal-body"):
            yield Label("Draft starting points", classes="modal-title")
            yield Select([(label, index) for index, (label, _) in enumerate(self.choices)],
                         value=0, allow_blank=False, id="draft-source")
            yield Static("Only this text field changes. Review the text, then apply.")
            yield TextArea(self.choices[0][1], read_only=True, id="draft-preview")
            with ScrollableToolbar(classes="modal-actions"):
                yield Button("Apply to draft", id="draft-apply", variant="primary")
                yield Button("Keep current draft as a starter", id="draft-keep",
                             disabled=not self.current or len(self.current) > 65536)
                yield Button("Cancel", id="draft-cancel")

    def on_select_changed(self, event: Select.Changed) -> None:
        if isinstance(event.value, int):
            self.query_one("#draft-preview", TextArea).text = self.choices[event.value][1]

    def on_button_pressed(self, event: Button.Pressed) -> None:
        event.stop()
        if event.button.id == "draft-apply":
            self.dismiss(("apply", self.choices[int(self.query_one("#draft-source", Select).value)][1]))
        elif event.button.id == "draft-keep":
            self.dismiss(("keep", self.current))
        else:
            self.dismiss(None)

    def action_cancel(self) -> None:
        self.dismiss(None)


class TextDraftStarters(ScrollableToolbar):
    def __init__(self, target: str) -> None:
        super().__init__()
        self.target = target
        self.saved: tuple[Path | None, str] | None = None

    def compose(self) -> ComposeResult:
        yield Button("Draft starting points…", id=self.target + "-starters")

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id != self.target + "-starters":
            return
        event.stop()
        field = self.screen.query_one("#" + self.target, TextArea)
        root = getattr(self.app, "active_repository", None)
        choices = [("Start empty (default)", ""), *repository_templates(root, self.target)]
        if self.target == "api-body":
            choices.append(("Example request body", '{"title":"Example"}'))
        if self.saved is not None and self.saved[0] == root:
            choices.append(("Saved draft from this session", self.saved[1]))
        if root is not None and self.target == "batch-repositories":
            choices.append(("Active repository", str(root)))
        if root is not None and self.target == "sparse-patterns":
            try:
                for folder in sorted(root.iterdir())[:100]:
                    if folder.is_dir() and not folder.is_symlink() and not folder.name.startswith("."):
                        choices.append(("Directory: " + folder.name, folder.name))
            except OSError:
                pass

        def finish(result: tuple[str, str] | None) -> None:
            if not result or root != getattr(self.app, "active_repository", None) or not field.is_mounted:
                return
            action, value = result
            if action == "keep":
                self.saved = (root, value)
                self.app.notify("Starter saved for this repository and session.")
                return
            # A normal TextArea edit participates in its own undo and redo history.
            field.history.checkpoint()
            field.replace(value, (0, 0), field.document.end)
            field.history.checkpoint()
            field.focus()

        self.app.push_screen(TextDraftDialog(choices, field.text), finish)
