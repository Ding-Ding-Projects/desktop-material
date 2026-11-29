"""Guided first-run setup for the terminal workspace."""

from collections.abc import Callable
from typing import ClassVar

from textual.app import ComposeResult
from textual.binding import BindingType
from textual.containers import VerticalScroll
from textual.screen import ModalScreen
from textual.widgets import Button, Label

from ..i18n import get_translator


class WorkspaceSetup(ModalScreen[str | None]):
    """Guide the user through preferences, repository selection, and review."""

    BINDINGS: ClassVar[list[BindingType]] = [("escape", "later", "")]
    step_count = 3

    def __init__(
        self,
        step: int,
        repository_open: bool,
        save_step: Callable[[int], None],
    ) -> None:
        super().__init__()
        self._step = step
        self._repository_open = repository_open
        self._save_step = save_step

    def compose(self) -> ComposeResult:
        tr = get_translator()
        with VerticalScroll(classes="modal-card"):
            yield Label(tr.t("setup.title"), classes="modal-title")
            yield Label(id="setup-progress")
            yield Label(id="setup-step-title")
            yield Label(id="setup-step-description")
            yield Button(tr.t("common.settings"), id="setup-settings")
            yield Button(tr.t("repository.open"), id="setup-open")
            yield Button(tr.t("repository.clone"), id="setup-clone")
            yield Button(tr.t("setup.back"), id="setup-back")
            yield Button(tr.t("setup.next"), id="setup-next")
            yield Button(tr.t("setup.finish"), id="setup-finish", variant="primary")
            yield Button(tr.t("setup.later"), id="setup-later")

    def on_mount(self) -> None:
        self._refresh_step()

    def _refresh_step(self) -> None:
        tr = get_translator()
        stage = ("preferences", "repository", "review")[self._step]
        self.query_one("#setup-progress", Label).update(
            tr.t("setup.progress", current=self._step + 1, total=self.step_count)
        )
        self.query_one("#setup-step-title", Label).update(
            tr.t(f"setup.{stage}.title")
        )
        description_key = f"setup.{stage}.description"
        if stage == "review":
            state = "repository-open" if self._repository_open else "repository-none"
            description_key = f"setup.review.{state}"
        self.query_one("#setup-step-description", Label).update(
            tr.t(description_key)
        )
        for action, visible in (
            ("settings", stage == "preferences"),
            ("open", stage == "repository"),
            ("clone", stage == "repository"),
            ("back", self._step > 0),
            ("next", stage != "review"),
            ("finish", stage == "review"),
        ):
            self.query_one(f"#setup-{action}", Button).display = visible
        primary = "finish" if stage == "review" else "next"
        self.query_one(f"#setup-{primary}", Button).focus()

    def on_button_pressed(self, event: Button.Pressed) -> None:
        action = (event.button.id or "").removeprefix("setup-")
        if action == "back" and self._step > 0:
            self._step -= 1
        elif action == "next" and self._step < self.step_count - 1:
            self._step += 1
        elif action == "later":
            self.action_later()
            return
        elif action in {"settings", "open", "clone", "finish"}:
            self.dismiss(action)
            return
        else:
            return
        self._save_step(self._step)
        self._refresh_step()

    def action_later(self) -> None:
        self.dismiss(None)
