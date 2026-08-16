"""FastAPI entry point for ReleaseGuard's project-ingestion foundation."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import PurePosixPath
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .diff_analysis import analyze_versions, unavailable_change_analysis
from .persistence import get_project, save_project
from .structure_parser import summarize_project
from .upload_handler import (
    SourceFile,
    from_individual_files,
    from_paste,
    from_zip,
)


app = FastAPI(
    title="ReleaseGuard API",
    version="0.1.0",
    description="Project upload, language detection, and structure parsing foundation.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def _read_upload(upload: UploadFile | None) -> tuple[str, bytes] | None:
    if upload is None:
        return None
    content = await upload.read()
    return upload.filename or "project-upload", content


async def _read_individual_uploads(
    uploads: list[UploadFile] | None,
) -> list[tuple[str, bytes]]:
    if not uploads:
        return []
    return [(upload.filename or "unnamed-file", await upload.read()) for upload in uploads]


def _project_name(requested_name: str, source_files: list[SourceFile], fallback: str) -> str:
    if requested_name.strip():
        return requested_name.strip()
    if source_files:
        first_path = PurePosixPath(source_files[0].path)
        if len(first_path.parts) > 1:
            return first_path.parts[0]
    return PurePosixPath(fallback).stem or "Untitled project"


async def _build_version(
    project_name: str,
    archive: UploadFile | None,
    code: str | None,
    code_filename: str | None,
    uploads: list[UploadFile] | None,
    fallback_name: str,
) -> tuple[str, dict, list[SourceFile]]:
    archive_data = await _read_upload(archive)
    if archive_data:
        archive_name, content = archive_data
        source_files = from_zip(archive_name, content)
        resolved_name = _project_name(project_name, source_files, archive_name)
    elif code is not None and code.strip():
        resolved_name = _project_name(
            project_name,
            [],
            code_filename or fallback_name,
        )
        source_files = from_paste(code, code_filename or "main.py")
    else:
        individual_files = await _read_individual_uploads(uploads)
        source_files = from_individual_files(individual_files)
        resolved_name = _project_name(project_name, source_files, fallback_name)

    if not source_files:
        raise ValueError("Add a ZIP, at least one file, or pasted code before analyzing.")
    return resolved_name, summarize_project(resolved_name, source_files), source_files


@app.get("/api/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/projects/ingest")
async def ingest_project(
    project_name: str = Form(""),
    input_mode: str = Form("zip"),
    code: str | None = Form(None),
    code_filename: str | None = Form(None),
    previous_code: str | None = Form(None),
    previous_code_filename: str | None = Form(None),
    current_code: str | None = Form(None),
    current_code_filename: str | None = Form(None),
    archive: UploadFile | None = File(None),
    previous_archive: UploadFile | None = File(None),
    current_archive: UploadFile | None = File(None),
    files: list[UploadFile] | None = File(None),
) -> dict:
    if input_mode not in {"zip", "files", "paste", "comparison"}:
        raise HTTPException(status_code=400, detail="Choose a supported input method.")

    try:
        if input_mode == "comparison":
            previous_name = ""
            previous_summary = None
            previous_files: list[SourceFile] = []
            has_previous_input = bool(previous_archive or (previous_code and previous_code.strip()))
            if has_previous_input:
                previous_name, previous_summary, previous_files = await _build_version(
                    project_name,
                    previous_archive,
                    previous_code,
                    previous_code_filename,
                    None,
                    "previous-version",
                )
            current_name, current_summary, current_files = await _build_version(
                project_name,
                current_archive or archive,
                current_code if current_code is not None else code,
                current_code_filename or code_filename,
                files,
                "current-version",
            )
            project_name = project_name.strip() or current_name or previous_name
            previous = {"label": "Previous version", "summary": previous_summary} if previous_summary else None
            changes = analyze_versions(previous_files, current_files) if previous_files else unavailable_change_analysis()
        else:
            resolved_name, current_summary, _ = await _build_version(
                project_name,
                archive,
                code,
                code_filename,
                files,
                "project",
            )
            project_name = resolved_name
            previous = None
            changes = unavailable_change_analysis()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    project = {
        "id": str(uuid4()),
        "projectName": project_name,
        "inputMode": input_mode,
        "current": {"label": "Current version", "summary": current_summary},
        "previous": previous,
        "changes": changes,
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    return save_project(project)


@app.get("/api/projects/{project_id}")
async def read_project(project_id: str) -> dict:
    project = get_project(project_id)
    if project is None:
        raise HTTPException(status_code=404, detail="Project summary not found.")
    return project