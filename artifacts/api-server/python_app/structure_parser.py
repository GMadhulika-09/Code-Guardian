"""Create the stored project structure summary from normalized source files."""

from __future__ import annotations

from pathlib import PurePosixPath

from .language_detection import detect_language
from .upload_handler import SourceFile


def summarize_project(project_name: str, source_files: list[SourceFile]) -> dict:
    files = []
    folders: set[str] = set()
    languages: set[str] = set()

    for source_file in sorted(source_files, key=lambda item: item.path.lower()):
        language = detect_language(source_file.path, source_file.content)
        languages.add(language)
        path = PurePosixPath(source_file.path)
        for parent in path.parents:
            if str(parent) != ".":
                folders.add(str(parent))
        files.append(
            {
                "path": source_file.path,
                "size": len(source_file.content),
                "language": language,
            }
        )

    return {
        "projectName": project_name,
        "fileCount": len(files),
        "totalBytes": sum(item["size"] for item in files),
        "languages": sorted(languages),
        "files": files,
        "folders": sorted(folders),
    }