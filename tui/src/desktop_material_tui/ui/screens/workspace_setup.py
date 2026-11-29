"""Keyboard-accessible entry points into terminal workspace setup."""

from typing import ClassVar

from textual.app import ComposeResult
from textual.binding import BindingType
from textual.containers import VerticalScroll
from textual.screen import ModalScreen
from textual.widgets import Button, Label

from ..i18n import get_translator


class WorkspaceSetup(ModalScreen[str | None]):
    """Leave actual configuration and repository validation to their owning screens."""

    BINDINGS: ClassVar[list[BindingType]] = [("escape", "later", "Later")]

    def compose(self) -> ComposeResult:
        translator = get_translator()
        with VerticalScroll(classes="modal-card"):
            yield Label(translator.t("setup.title"), classes="modal-title")
            yield Label(translator.t("setup.hint"))
            for action, key in (
                ("settings", "common.settings"),
                ("open", "repository.open"),
                ("clone", "repository.clone"),
                ("skip", "setup.skip"),
            ):
                yield Button(translator.t(key), id=f"setup-{action}")

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id:
            self.dismiss(event.button.id.removeprefix("setup-"))

    def action_later(self) -> None:
        self.dismiss(None)
