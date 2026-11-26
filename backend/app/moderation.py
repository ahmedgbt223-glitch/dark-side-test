"""Moderation layer. `check_text` is the single hook; swap in an ML/API classifier later.
Returns None if OK, else a short reason string."""
import re

LINK = re.compile(r"(https?://|www\.)", re.I)


def check_text(text: str, history: list[str]) -> str | None:
    if len(LINK.findall(text)) > 2:
        return "spam_links"
    if len(text) > 20 and len(set(text)) <= 3:
        return "spam_repeat"
    if history[-3:] == [text] * 3 and len(history) >= 3:
        return "spam_duplicate"
    return None
