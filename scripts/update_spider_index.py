#!/usr/bin/env python3
"""Refresh upstream repository metadata in spider/index.json."""
import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

INDEX = Path("spider/index.json")
data = json.loads(INDEX.read_text(encoding="utf-8"))
headers = {"Accept": "application/vnd.github+json", "User-Agent": "youhuyan-spider-index-sync"}
for source in data.get("sources", []):
    url = "https://api.github.com/repos/" + source["repository"]
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            repo = json.load(response)
        source["upstream_default_branch"] = repo.get("default_branch")
        source["upstream_pushed_at"] = repo.get("pushed_at")
        source["upstream_html_url"] = repo.get("html_url")
        source["upstream_license_spdx"] = (repo.get("license") or {}).get("spdx_id")
        source["metadata_check"] = "ok"
    except Exception as exc:
        source["metadata_check"] = "failed"
        source["metadata_error"] = str(exc)[:240]
data["last_checked_at"] = datetime.now(timezone.utc).isoformat()
INDEX.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
