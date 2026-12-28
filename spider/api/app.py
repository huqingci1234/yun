"""尤湖沿 Spider JSON catalog API.

This service exposes the stable source catalog. It deliberately does not execute
third-party Spider code until licensing and adapter compatibility are verified.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

ROOT = Path(__file__).resolve().parents[2]
INDEX_PATH = Path(os.getenv("SPIDER_INDEX_PATH", ROOT / "spider" / "index.json"))

app = FastAPI(
    title="尤湖沿 Spider JSON API",
    version="1.0.0",
    description="Stable JSON catalog for reviewed public Spider sources.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


def load_index() -> dict[str, Any]:
    try:
        data = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=503, detail="Spider index is not installed") from exc
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=503, detail="Spider index is invalid JSON") from exc
    if not isinstance(data, dict) or not isinstance(data.get("sources"), list):
        raise HTTPException(status_code=503, detail="Spider index schema is invalid")
    return data


@app.get("/")
def root() -> dict[str, Any]:
    data = load_index()
    return {
        "name": data.get("name"),
        "status": data.get("status"),
        "catalog": "/v1/index",
        "health": "/health",
        "source_count": len(data.get("sources", [])),
        "qq_groups": data.get("qq_groups", []),
    }


@app.get("/health")
def health() -> dict[str, str]:
    load_index()
    return {"status": "ok", "service": "youhuyan-spider-catalog"}


@app.get("/v1/index")
def get_index() -> dict[str, Any]:
    return load_index()


@app.get("/v1/sources")
def list_sources() -> dict[str, Any]:
    data = load_index()
    return {
        "count": len(data["sources"]),
        "items": data["sources"],
    }


@app.get("/v1/sources/{source_id}")
def get_source(source_id: str) -> dict[str, Any]:
    data = load_index()
    for source in data["sources"]:
        if source.get("id") == source_id:
            return source
    raise HTTPException(status_code=404, detail="Spider source not found")
