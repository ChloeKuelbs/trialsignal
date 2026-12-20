"""Conservative candidate binding for source sentences; never paragraph-wide inference."""
import html
import re


def plain_text(value: str) -> str:
    return re.sub(r"<[^>]*>", "", html.unescape(value))


def source_sentences(value: str) -> list[str]:
    sentences = []
    boundary = re.compile(r"[.!?](?:(?:<sup\b[^>]*>.*?</sup>)|(?:\d+(?:[–,]\d+)*))?\s+(?=[A-ZÀ-Ž(])")
    for line in value.splitlines():
        start = 0
        for match in boundary.finditer(line):
            if re.search(r"\b(?:vs|e\.g|i\.e|Dr|Prof|Inc|Ltd|Fig|U\.S)\.$", line[:match.start()+1], re.I):
                continue
            sentences.append(line[start:match.start()+len(match.group().rstrip())].strip())
            start = match.end()
        if line[start:].strip():
            sentences.append(line[start:].strip())
    return [sentence for sentence in sentences if sentence]


def mentions(name: str, text: str) -> bool:
    return bool(re.search(r"(?<![\w-])" + re.escape(name) + r"(?![\w-])", text, re.I))


def candidate_statement(candidate: str, value: str, known_candidates=()) -> bool:
    text = plain_text(value)
    if not mentions(candidate, text) or len(source_sentences(value)) != 1:
        return False
    names = set(known_candidates) | set(re.findall(r"\b[a-z][a-z0-9-]*(?:mab|tide|nib)\b", text, re.I))
    return not any(name.casefold() != candidate.casefold() and mentions(name, text) for name in names)
