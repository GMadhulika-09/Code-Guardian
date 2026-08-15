"""Supported-language detection for uploaded project files."""

from __future__ import annotations

import re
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

LANGUAGE_EXTENSIONS = {
    "Python": ".py",
    "JavaScript": ".js",
    "TypeScript": ".ts",
    "Java": ".java",
    "C": ".c",
    "C++": ".cpp",
    "HTML": ".html",
    "CSS": ".css",
}


def detect_content_language(content: bytes | str) -> str:
    """Detect a supported language from source syntax without using a filename."""

    sample = (
        content[:16_384]
        if isinstance(content, str)
        else content[:16_384].decode("utf-8", errors="ignore")
    )
    stripped = sample.strip()
    lowered = stripped.lower()

    if not stripped:
        return "Unknown"

    # Markup has the clearest boundaries and should win over embedded script/style
    # tokens when a complete HTML document is pasted.
    if (
        "<!doctype html" in lowered
        or re.search(r"</?(?:html|head|body|div|main|section|article|form)\b", lowered)
        or "<script" in lowered
        or "<style" in lowered
    ):
        return "HTML"

    # These are high-signal language markers that are unlikely to be shared with
    # another supported language.
    if (
        re.search(r"^\s*from\s+[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\s+import\s+", stripped, re.MULTILINE)
        or re.search(
            r"^\s*import\s+[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*"
            r"(?:\s*,\s*[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)*\s*(?:#.*)?$",
            stripped,
            re.MULTILINE,
        )
        or re.search(r"^\s*(?:async\s+)?def\s+\w+\s*\(", stripped, re.MULTILINE)
        or re.search(r"^\s*(?:if|elif|for|while|with)\b.*:\s*(?:#.*)?$", stripped, re.MULTILINE)
        or "__name__" in sample
        or re.search(r"\b(?:None|True|False)\b", sample)
    ):
        return "Python"

    if (
        re.search(r"^\s*public\s+(?:abstract\s+|final\s+)?class\s+\w+", stripped, re.MULTILINE)
        or "public static void main" in sample
        or re.search(r"\bpackage\s+[\w.]+;", sample)
        or re.search(r"\bimport\s+java(?:x)?\.", sample)
    ):
        return "Java"

    if (
        "#include <iostream>" in lowered
        or "#include <vector>" in lowered
        or re.search(
            r"#include\s+<(?:algorithm|array|deque|fstream|list|map|memory|set|sstream|string|unordered_map|utility)>",
            lowered,
        )
        or "std::" in sample
        or re.search(r"\b(?:cout|cin)\s*<<", sample)
        or re.search(r"\btemplate\s*<", sample)
    ):
        return "C++"

    if re.search(r"#include\s+<[^>]+\.(?:h|hpp)>", lowered):
        return "C++" if re.search(r"\.(?:hpp)\b|<iostream>|<vector>", lowered) else "C"

    # TypeScript markers are checked before JavaScript markers because valid
    # TypeScript also commonly contains const, import, and function syntax.
    if (
        re.search(r"^\s*(?:export\s+)?(?:declare\s+)?interface\s+\w+", stripped, re.MULTILINE)
        or re.search(r"^\s*(?:export\s+)?type\s+\w+\s*=", stripped, re.MULTILINE)
        or re.search(r"\b(?:public|private|protected|readonly)\s+\w+", sample)
        or re.search(r"\b(?:const|let|var)\s+\w+\s*:\s*[A-Za-z_$][\w$<>\[\]| ]*", sample)
        or re.search(r"\)\s*:\s*[A-Za-z_$][\w$<>\[\]| ]*\s*(?:=>|\{)", sample)
        or re.search(r"\bas\s+(?:const|[A-Z][\w$]*(?:<[^>]+>)?)\b", sample)
    ):
        return "TypeScript"

    if (
        re.search(r"^\s*(?:const|let|var)\s+\w+", stripped, re.MULTILINE)
        or re.search(r"^\s*(?:export\s+|async\s+)?function\s+\w+\s*\(", stripped, re.MULTILINE)
        or "=>" in sample
        or "require(" in sample
        or re.search(r"\bconsole\.(?:log|error|warn)\s*\(", sample)
        or re.search(r"\b(?:document|window)\.", sample)
        or "===" in sample
        or "!==" in sample
    ):
        return "JavaScript"

    # A CSS declaration has a property/value separator and normally ends in a
    # semicolon; requiring a selector avoids classifying ordinary object/dict
    # literals as CSS.
    if re.search(
        r"(?:^|[}\s])(?:[.#]?[A-Za-z][\w-]*|::?[A-Za-z-]+)\s*\{[^{}]*"
        r"[A-Za-z-]+\s*:\s*[^;{}]+;?",
        stripped,
        re.DOTALL,
    ) or re.search(r"^\s*@(?:media|supports|keyframes|import|font-face)\b", stripped, re.MULTILINE):
        return "CSS"

    return "Unknown"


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