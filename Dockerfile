FROM python:3.14-slim AS backend
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv export --frozen --no-dev --no-emit-project -o requirements.txt \
    && uv pip install --system --require-hashes -r requirements.txt
COPY README.md ./
COPY src/ src/
RUN uv pip install --system --no-deps .
EXPOSE 8000
CMD ["uvicorn", "heartheartart_timeline.api:app", "--factory", "--host", "0.0.0.0", "--root-path", "/api"]

FROM node:24-alpine AS build-web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM ghcr.io/evil-project/gymbag:0.2.0 AS web
COPY Gymbagfile /app/Gymbagfile
COPY --from=build-web /web/dist/ /app/public/
