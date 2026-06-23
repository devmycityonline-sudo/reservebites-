BANNED_WORDS = [
    # sexual / explicit
    'sex', 'porn', 'nude', 'naked', 'adult', 'xxx', 'erotic',
    # drugs
    'weed', 'cocaine', 'drug', 'drugs', 'ganja', 'marijuana',
    # hate / offensive
    'hate', 'kill', 'rape', 'terror', 'bomb',
]


def contains_banned_word(text: str) -> bool:
    text_lower = text.lower()
    return any(word in text_lower for word in BANNED_WORDS)
