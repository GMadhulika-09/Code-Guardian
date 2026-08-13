"""Small JSON-backed project summary store for this foundation phase."""

from __future__ import annotations

import json
from pathlib import Path
from threading import Lock


DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "projects.json"
_lock = Lock()


def _read_all() -> dict[str, dict]:
    if not DATA_PATH.exists():
        return {}
    try:
        return json.loads(DATA_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def save_project(project: dict) -> dict:
    with _lock:
        DATA_PATH.parent.mkdir(parents=True, exist_ok=True)
        projects = _read_all()
        projects[project["id"]] = project
        temp_path = DATA_PATH.with_suffix(".tmp")
        temp_path.write_text(json.dumps(projects, indent=2), encoding="utf-8")
        temp_path.replace(DATA_PATH)
    return project


def get_project(project_id: str) -> dict | None:
    with _lock:
        return _read_all().get(project_id)