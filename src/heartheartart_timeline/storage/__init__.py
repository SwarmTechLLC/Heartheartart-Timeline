import os
from pathlib import Path
from typing import Protocol

from ..settings import setting


class Storage(Protocol):
    def put(self, key: str, data: bytes) -> None: ...
    def get(self, key: str) -> bytes: ...


def configured(root: Path) -> Storage:
    from .local import LocalStorage
    from .objects import ObjectStorage

    backend = setting("STORAGE_BACKEND").strip().lower()
    bucket = setting("STORAGE_BUCKET")
    if backend == "local" or (not backend and not bucket):
        return LocalStorage(root)
    if backend not in ("", "r2"):
        raise ValueError("STORAGE_BACKEND must be local or r2")

    import boto3

    endpoint = setting("STORAGE_ENDPOINT_URL")
    if backend == "r2" or os.getenv("R2_BUCKET_NAME"):
        access = os.getenv("R2_ACCESS_KEY_ID")
        secret = os.getenv("R2_SECRET_ACCESS_KEY")
        if not (bucket and endpoint and access and secret):
            raise ValueError(
                "R2 requires R2_BUCKET_NAME, R2_ENDPOINT_URL, "
                "R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY"
            )
        client = boto3.client(
            "s3",
            endpoint_url=endpoint,
            region_name="auto",
            aws_access_key_id=access,
            aws_secret_access_key=secret,
        )
    else:
        client = boto3.client("s3", endpoint_url=endpoint or None)
    return ObjectStorage(client, bucket)
