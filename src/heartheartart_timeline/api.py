from datetime import UTC, datetime

from fastapi import FastAPI, HTTPException, Query, Response

from .catalog import ArtworkCatalog, open_catalog
from .removals import RemovalRequest, enqueue


def timeline_entry(row):
    url = f"/api/images/{row['id']}"
    return {
        "id": row["id"],
        "platform": row["platform"],
        "platform_id": row["id"].split(":")[1],
        "posted_at": row["created_at"],
        "author_name": "",
        "author_handle": "",
        "title": "",
        "text": "",
        "source_url": url,
        "tags": [],
        "ai_generated": False,
        "metrics": {},
        "quality_score": 0,
        "images": [
            {
                "url": url,
                "original_url": url,
                "storage_key": row["storage_key"],
                "r2_key": row["storage_key"],
                "bytes": row["size_bytes"],
                "sha256": row["sha256"],
            }
        ],
    }


def create_app(store: ArtworkCatalog) -> FastAPI:
    app = FastAPI(title="Heartheartart Timeline")

    @app.get("/")
    def index():
        return {"timeline": "/api/timeline"}

    @app.post("/dmca", status_code=202)
    def dmca(request: RemovalRequest):
        with store.connect() as db:
            request_id = enqueue(db, request)
        return {"ok": True, "id": request_id}

    @app.get("/timeline")
    def timeline(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
        rows = store.published_artworks(limit, offset)
        return {
            "version": 1,
            "generated_at": datetime.now(UTC).isoformat(),
            "entries": [timeline_entry(row) for row in rows],
            "total_bytes": sum(r["size_bytes"] for r in rows),
        }

    @app.get(
        "/images/{image_id}",
        response_class=Response,
        responses={200: {"content": {"image/png": {}}}},
    )
    def image(image_id: str):
        rows = store.published_artworks(1, 0, image_id)
        if not rows:
            raise HTTPException(404, "Image unavailable")
        try:
            data = store.storage.get(rows[0]["storage_key"])
        except FileNotFoundError:
            raise HTTPException(404, "Image unavailable") from None
        return Response(
            data, media_type="image/png", headers={"X-Content-Type-Options": "nosniff"}
        )

    return app


def app() -> FastAPI:
    return create_app(open_catalog())
