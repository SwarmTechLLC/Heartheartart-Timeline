from typing import Protocol


class Session(Protocol):
    def open_home(self) -> bool: ...

    def login(self, username: str, password: str) -> None: ...


def open_timeline(session: Session, username: str, password: str) -> None:
    if session.open_home():
        return
    session.login(username, password)
    if not session.open_home():
        raise RuntimeError("Could not verify the signed-in Home page.")


def parse_command(line: str) -> tuple[str, str, str]:
    parts = line.split(maxsplit=2)
    if len(parts) >= 2:
        action, target = parts[0].lower(), parts[1].lower()
        if action in {"search", "download"} and len(parts) == 3:
            return action, target, parts[2]
        if action in {"login", "home"} and len(parts) == 2:
            return action, target, ""
    raise ValueError("Invalid command.")
