from pathlib import Path
from typing import Protocol


from ..settings import setting


class Storage(Protocol):
    def put(self, key: str, data: bytes) -> None: ...
    def get(self, key: str) -> bytes: ...


def configured(root: Path) -> Storage:
    if bucket := setting("STORAGE_BUCKET"):
        import boto3
        from .objects import ObjectStorage

        return ObjectStorage(
            boto3.client("s3", endpoint_url=setting("STORAGE_ENDPOINT_URL") or None),
            bucket,
        )
    from .local import LocalStorage

    return LocalStorage(root)
