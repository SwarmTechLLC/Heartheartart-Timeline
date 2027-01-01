import sqlite3
from datetime import UTC, datetime
from urllib.parse import unquote, urlsplit
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field


class RemovalRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=4000)
    email: str = Field(max_length=4000, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    work_url: str = Field(min_length=1, max_length=4000)
    statement: str = Field(min_length=1, max_length=20000)
    artwork_id: str | None = Field(default=None, max_length=256)

    def target(self) -> str:
        if self.artwork_id:
            return self.artwork_id
        try:
            path = unquote(urlsplit(self.work_url).path)
        except ValueError:
            return self.work_url
        if path.startswith("/api/images/"):
            return path.removeprefix("/api/images/")
        return self.work_url


def enqueue(db: sqlite3.Connection, request: RemovalRequest) -> str:
    request_id = uuid4().hex
    db.execute(
        """INSERT INTO removal_requests
           (id, artwork_id, name, email, work_url, statement, created_at)
           VALUES (?, (SELECT id FROM artworks WHERE id=? AND moderation_status='approved'),
                   ?, ?, ?, ?, ?)""",
        (
            request_id,
            request.target(),
            request.name,
            request.email,
            request.work_url,
            request.statement,
            datetime.now(UTC).isoformat(),
        ),
    )
    return request_id
