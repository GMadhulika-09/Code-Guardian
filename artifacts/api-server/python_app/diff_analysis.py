"""Compare two normalized ReleaseGuard project versions."""

from __future__ import annotations

import ast
import difflib
import json
import re
from dataclasses import dataclass
from pathlib import PurePosixPath

from .language_detection import detect_language
from .upload_handler import SourceFile


@dataclass(frozen=True)
class Symbol:
    name: str
    kind: str
    body: str


SYMBOL_LANGUAGES = {"Python", "JavaScript", "TypeScript", "Java"}
DEPENDENCY_FILENAMES = {
    "package.json",
    "requirements.txt",
    "requirements-dev.txt",
    "requirements-test.txt",
    "pyproject.toml",
    "pipfile",
}


def unavailable_change_analysis() -> dict:
    return {
        "available": False,
        "message": "Diff analysis requires two versions or Git history. This snapshot contains one version only.",
        "filesAdded": 0,
        "filesRemoved": 0,
        "filesModified": 0,
        "linesAdded": 0,
        "linesRemoved": 0,
        "fileChanges": [],
        "dependencyChanges": [],
    }


def _text(source_file: SourceFile) -> str:
    return source_file.content.decode("utf-8", errors="replace")


def _line_counts(previous: str, current: str) -> tuple[int, int]:
    previous_lines = previous.splitlines()
    current_lines = current.splitlines()
    added = 0
    removed = 0
    for tag, previous_start, previous_end, current_start, current_end in difflib.SequenceMatcher(
        None,
        previous_lines,
        current_lines,
        autojunk=False,
    ).get_opcodes():
        if tag in {"replace", "insert"}:
            added += current_end - current_start
        if tag in {"replace", "delete"}:
            removed += previous_end - previous_start
    return added, removed


def _normalize_body(body: str) -> str:
    return "\n".join(line.strip() for line in body.splitlines() if line.strip())


def _python_symbols(source: str) -> list[Symbol]:
    tree = ast.parse(source)
    symbols: list[Symbol] = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            end_line = getattr(node, "end_lineno", node.lineno)
            body = "\n".join(source.splitlines()[node.lineno - 1 : end_line])
            kind = "class" if isinstance(node, ast.ClassDef) else "function"
            symbols.append(Symbol(node.name, kind, body))
    return symbols


def _balanced_block(source: str, start: int) -> str:
    opening = source.find("{", start)
    if opening < 0:
        line_end = source.find("\n", start)
        return source[start:] if line_end < 0 else source[start:line_end]

    depth = 0
    quote: str | None = None
    escaped = False
    index = opening
    while index < len(source):
        character = source[index]
        next_character = source[index + 1] if index + 1 < len(source) else ""
        if quote:
            if escaped:
                escaped = False
            elif character == "\\":
                escaped = True
            elif character == quote:
                quote = None
        elif character in {"'", '"', "`"}:
            quote = character
        elif character == "/" and next_character == "/":
            newline = source.find("\n", index + 2)
            index = len(source) if newline < 0 else newline
        elif character == "/" and next_character == "*":
            end_comment = source.find("*/", index + 2)
            index = len(source) if end_comment < 0 else end_comment + 1
        elif character == "{":
            depth += 1
        elif character == "}":
            depth -= 1
            if depth == 0:
                return source[start : index + 1]
        index += 1
    return source[start:]


def _regex_symbols(source: str, language: str) -> list[Symbol]:
    symbols: list[Symbol] = []
    if language in {"JavaScript", "TypeScript"}:
        patterns = [
            ("function", r"\b(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\("),
            ("class", r"\bclass\s+([A-Za-z_$][\w$]*)\b"),
            (
                "function",
                r"\b([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>",
            ),
        ]
    else:
        patterns = [
            ("class", r"\bclass\s+([A-Za-z_$][\w$]*)\b"),
            (
                "function",
                r"\b(?:public|private|protected|static|final|synchronized|abstract|\s)+"
                r"[A-Za-z_$][\w$<>\[\], ?]*\s+([A-Za-z_$][\w$]*)\s*\([^;{}]*\)\s*\{",
            ),
        ]

    seen: set[tuple[str, str]] = set()
    for kind, pattern in patterns:
        for match in re.finditer(pattern, source):
            name = match.group(1)
            key = (kind, name)
            if key in seen:
                continue
            seen.add(key)
            symbols.append(Symbol(name, kind, _balanced_block(source, match.start())))
    return symbols


def _symbols_for_file(source_file: SourceFile) -> tuple[list[Symbol], bool, str | None]:
    language = detect_language(source_file.path, source_file.content)
    if language not in SYMBOL_LANGUAGES:
        return [], False, "Function/class detail is not available for this language yet."

    source = _text(source_file)
    try:
        symbols = _python_symbols(source) if language == "Python" else _regex_symbols(source, language)
    except (SyntaxError, ValueError):
        return [], False, "Function/class detail was unavailable because the source could not be parsed."
    return symbols, True, None


def _symbol_changes(previous_file: SourceFile | None, current_file: SourceFile | None) -> tuple[list[dict], bool, str | None]:
    reference_file = current_file or previous_file
    if reference_file is None:
        return [], False, None
    current_symbols, current_available, current_note = _symbols_for_file(current_file) if current_file else ([], True, None)
    previous_symbols, previous_available, previous_note = _symbols_for_file(previous_file) if previous_file else ([], True, None)
    if not current_available or not previous_available:
        return [], False, current_note or previous_note

    previous_by_key = {(symbol.kind, symbol.name): symbol for symbol in previous_symbols}
    current_by_key = {(symbol.kind, symbol.name): symbol for symbol in current_symbols}
    changes: list[dict] = []
    for key in sorted(set(previous_by_key) | set(current_by_key)):
        previous_symbol = previous_by_key.get(key)
        current_symbol = current_by_key.get(key)
        if previous_symbol is None and current_symbol is not None:
            changes.append({"name": current_symbol.name, "kind": current_symbol.kind, "change": "added"})
        elif current_symbol is None and previous_symbol is not None:
            changes.append({"name": previous_symbol.name, "kind": previous_symbol.kind, "change": "removed"})
        elif previous_symbol and current_symbol and _normalize_body(previous_symbol.body) != _normalize_body(current_symbol.body):
            changes.append({"name": current_symbol.name, "kind": current_symbol.kind, "change": "modified"})
    return changes, True, None


def _dependency_values(source_file: SourceFile) -> set[str]:
    path = PurePosixPath(source_file.path)
    filename = path.name.lower()
    source = _text(source_file)
    values: set[str] = set()

    if filename == "package.json":
        try:
            package = json.loads(source)
        except json.JSONDecodeError:
            package = {}
        for section in ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies"):
            values.update(str(name) for name in package.get(section, {}) if isinstance(package.get(section), dict))
        return values

    if filename in {"requirements.txt", "requirements-dev.txt", "requirements-test.txt", "pipfile", "pyproject.toml"}:
        for line in source.splitlines():
            candidate = line.strip()
            if not candidate or candidate.startswith(("#", "[", ";")):
                continue
            match = re.match(r"([A-Za-z0-9][A-Za-z0-9_.-]*)\s*(?:[<>=!~;].*)?$", candidate)
            if match:
                values.add(match.group(1))
        return values

    language = detect_language(source_file.path, source_file.content)
    if language == "Python":
        for match in re.finditer(
            r"^\s*(?:from\s+([A-Za-z_][\w.]*)\s+import|import\s+([A-Za-z_][\w.]*))",
            source,
            re.MULTILINE,
        ):
            values.add(match.group(1) or match.group(2))
    elif language in {"JavaScript", "TypeScript"}:
        for match in re.finditer(
            r"(?:import\s+(?:[^;\n]*?\s+from\s+)?|require\s*\()\s*[\"']([^\"']+)[\"']",
            source,
        ):
            values.add(match.group(1))
    elif language == "Java":
        values.update(match.group(1) for match in re.finditer(r"^\s*import\s+(?:static\s+)?([\w.]+)\s*;", source, re.MULTILINE))
    elif language in {"C", "C++"}:
        values.update(match.group(1) for match in re.finditer(r"^\s*#include\s+[<\"]([^>\"]+)[>\"]", source, re.MULTILINE))
    return values


def _dependency_map(source_files: list[SourceFile]) -> dict[str, str]:
    dependencies: dict[str, str] = {}
    for source_file in source_files:
        for value in _dependency_values(source_file):
            dependencies.setdefault(value, source_file.path)
    return dependencies


def analyze_versions(previous_files: list[SourceFile], current_files: list[SourceFile]) -> dict:
    previous_by_path = {source_file.path: source_file for source_file in previous_files}
    current_by_path = {source_file.path: source_file for source_file in current_files}
    file_changes: list[dict] = []

    for path in sorted(set(previous_by_path) | set(current_by_path), key=str.lower):
        previous_file = previous_by_path.get(path)
        current_file = current_by_path.get(path)
        if previous_file and current_file:
            if previous_file.content == current_file.content:
                continue
            status = "modified"
            lines_added, lines_removed = _line_counts(_text(previous_file), _text(current_file))
        elif current_file:
            status = "added"
            lines_added = len(_text(current_file).splitlines())
            lines_removed = 0
        else:
            status = "removed"
            lines_added = 0
            lines_removed = len(_text(previous_file).splitlines()) if previous_file else 0

        symbols, symbol_analysis_available, symbol_analysis_message = _symbol_changes(previous_file, current_file)
        reference_file = current_file or previous_file
        file_changes.append(
            {
                "path": path,
                "status": status,
                "language": detect_language(reference_file.path, reference_file.content),
                "previousSize": len(previous_file.content) if previous_file else None,
                "currentSize": len(current_file.content) if current_file else None,
                "linesAdded": lines_added,
                "linesRemoved": lines_removed,
                "symbols": symbols,
                "symbolAnalysisAvailable": symbol_analysis_available,
                "symbolAnalysisMessage": symbol_analysis_message,
            }
        )

    previous_dependencies = _dependency_map(previous_files)
    current_dependencies = _dependency_map(current_files)
    dependency_changes = [
        {
            "value": value,
            "change": "added",
            "file": current_dependencies[value],
        }
        for value in sorted(set(current_dependencies) - set(previous_dependencies), key=str.lower)
    ] + [
        {
            "value": value,
            "change": "removed",
            "file": previous_dependencies[value],
        }
        for value in sorted(set(previous_dependencies) - set(current_dependencies), key=str.lower)
    ]

    added = sum(change["status"] == "added" for change in file_changes)
    removed = sum(change["status"] == "removed" for change in file_changes)
    modified = sum(change["status"] == "modified" for change in file_changes)
    return {
        "available": True,
        "message": "Compared the previous and current project versions.",
        "filesAdded": added,
        "filesRemoved": removed,
        "filesModified": modified,
        "linesAdded": sum(change["linesAdded"] for change in file_changes),
        "linesRemoved": sum(change["linesRemoved"] for change in file_changes),
        "fileChanges": file_changes,
        "dependencyChanges": dependency_changes,
    }