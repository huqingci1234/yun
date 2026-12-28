#!/usr/bin/env python3
"""Refresh upstream GitHub metadata without rewriting an unchanged index."""
import json
import urllib.error
import urllib.request
from pathlib import Path

INDEX = Path("spider/index.json")
data = json.loads(INDEX.read_text(encoding="utf-8"))
headers = {
    "Accept": "application/vnd.github+json",
    "User-Agent": "youhuyan-spider-index-sync",
    "X-GitHub-Api-Version": "2022-11-28",
}
changed = False
for source in data.get("sources", []):
    url = "https://api.github.com/repos/" + source["repository"]
    request = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            repo = json.load(response)
        license_spdx = (repo.get("license") or {}).get("spdx_id")
        latest = {
            "upstream_default_branch": repo.get("default_branch"),
            "upstream_pushed_at": repo.get("pushed_at"),
            "upstream_html_url": repo.get("html_url"),
            "upstream_license_spdx": license_spdx,
            "metadata_check": "ok",
        }
        for key, value in latest.items():
            if source.get(key) != value:
                source[key] = value
                changed = True
        source.pop("metadata_error", None)
    except (OSError, urllib.error.URLError, ValueError) as exc:
        message = str(exc)[:200]
        if source.get("metadata_check") != "failed" or source.get("metadata_error") != message:
            source["metadata_check"] = "failed"
            source["metadata_error"] = message
            changed = True

if changed:
    INDEX.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("Upstream metadata changed; index updated.")
else:
    print("No upstream metadata changes; stable index left untouched.")
