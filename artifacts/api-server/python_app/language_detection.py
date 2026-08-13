"""Supported-language detection for uploaded project files."""

from __future__ import annotations

from pathlib import PurePosixPath


SUPPORTED_LANGUAGES = (
    "Python",
    "JavaScript",
    "TypeScript",
    "Java",
    "C",
    "C++",
    "HTML",
    "CSS",
)

EXTENSION_LANGUAGES = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript",
    ".mjs": "JavaScript",
    ".cjs": "JavaScript",
    ".ts": "TypeScript",
    ".tsx": "TypeScript",
    ".java": "Java",
    ".c": "C",
    ".h": "C",
    ".cc": "C++",
    ".cpp": "C++",
    ".cxx": "C++",
    ".hpp": "C++",
    ".hh": "C++",
    ".html": "HTML",
    ".htm": "HTML",
    ".css": "CSS",
}


def detect_language(path: str, content: bytes) -> str:
    """Return one supported language or ``Unknown`` for an unrecognized file."""

    extension_language = EXTENSION_LANGUAGES.get(PurePosixPath(path).suffix.lower())
    if extension_language:
        return extension_language

    sample = content[:16_384].decode("utf-8", errors="ignore")
    lowered = sample.lower()

    if sample.startswith("#!") and "python" in sample.splitlines()[0].lower():
        return "Python"
    if "<!doctype html" in lowered or "<html" in lowered:
        return "HTML"
    if (
        "interface " in sample
        or "type " in sample
        and " = " in sample
        or ": string" in sample
        or ": number" in sample
    ):
        return "TypeScript"
    if (
        "import " in sample
        or "export " in sample
        or "const " in sample
        or "let " in sample
        or "function " in sample
    ):
        return "JavaScript"
    if "public class " in sample or "public static void main" in sample:
        return "Java"
    if "#include " in sample:
        return "C"
    if "{" in sample and "}" in sample and ":" in sample:
        return "CSS"
    if "def " in sample or "from " in sample and " import " in sample:
        return "Python"

    return "Unknown"