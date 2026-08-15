"""Normalize ZIP, individual-file, and pasted-code inputs into source files."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
from pathlib import PurePosixPath
from zipfile import BadZipFile, ZipFile

from .language_detection import LANGUAGE_EXTENSIONS, detect_content_language


MAX_UPLOAD_BYTES = 50 * 1024 * 1024
MAX_FILES = 2_000


@dataclass(frozen=True)
class SourceFile:
    path: str
    content: bytes


def _safe_path(raw_path: str) -> str:
    normalized = raw_path.replace("\\", "/").strip("/")
    parts = [
        part
        for part in PurePosixPath(normalized).parts
        if part not in {"", ".", ".."}
    ]
    return "/".join(parts) or "unnamed-file"


def from_zip(filename: str, content: bytes) -> list[SourceFile]:
    if len(content) > MAX_UPLOAD_BYTES:
        raise ValueError(f"{filename} is larger than the 50 MB upload limit.")

    try:
        archive = ZipFile(BytesIO(content))
    except BadZipFile as exc:
        raise ValueError(f"{filename} is not a valid ZIP archive.") from exc

    source_files: list[SourceFile] = []
    for entry in archive.infolist():
        if entry.is_dir():
            continue
        safe_path = _safe_path(entry.filename)
        if any(part in {".git", "node_modules", "__pycache__", ".venv"} for part in safe_path.split("/")):
            continue
        source_files.append(SourceFile(safe_path, archive.read(entry)))
        if len(source_files) > MAX_FILES:
            raise ValueError("Projects are limited to 2,000 files in this phase.")

    return source_files


def from_individual_files(files: list[tuple[str, bytes]]) -> list[SourceFile]:
    if len(files) > MAX_FILES:
        raise ValueError("Projects are limited to 2,000 files in this phase.")
    normalized: list[SourceFile] = []
    total_bytes = 0
    for filename, content in files:
        total_bytes += len(content)
        if total_bytes > MAX_UPLOAD_BYTES:
            raise ValueError("The combined upload is larger than the 50 MB upload limit.")
        normalized.append(SourceFile(_safe_path(filename), content))
    return normalized


def from_paste(code: str, filename: str) -> list[SourceFile]:
    content = code.encode("utf-8")
    if len(content) > MAX_UPLOAD_BYTES:
        raise ValueError("Pasted code is larger than the 50 MB upload limit.")

    detected_language = detect_content_language(content)
    safe_filename = _safe_path(filename or "snippet")
    if detected_language != "Unknown":
        supplied_path = PurePosixPath(safe_filename)
        detected_suffix = LANGUAGE_EXTENSIONS[detected_language]
        detected_name = f"{supplied_path.stem or 'snippet'}{detected_suffix}"
        safe_filename = str(supplied_path.with_name(detected_name))

    return [SourceFile(safe_filename, content)]