"""Greeting / small-talk pre-check before FAQ matching."""

from __future__ import annotations

import random
import re

_WS = re.compile(r'\s+')
_PUNCT = re.compile(r'[^\w\s]', re.UNICODE)

_GREETING_RESPONSES = [
    "Hey! How can I help you with ReserveBites today?",
    "Hello! Ask me anything about registration, pricing, POS, KDS, inventory, or billing.",
    "Hi there — I'm here to help with ReserveBites. What do you need?",
]

_THANKS_RESPONSES = [
    "You're welcome! Anything else I can help with?",
    "Happy to help! Let me know if another question comes up.",
    "Anytime! I'm here whenever you need support.",
]

_GOODBYE_RESPONSES = [
    "Take care! I'm here whenever you need support.",
    "Bye for now — open this chat anytime if you need help.",
    "See you! Good luck with your restaurant operations.",
]

_SMALLTALK_RESPONSES = [
    "Doing well — ready to help with ReserveBites. What can I answer for you?",
    "All good! Want help with pricing, POS, inventory, or another ReserveBites topic?",
    "Thanks for asking! How can I help with your restaurant panel today?",
]

# Longer phrases first so "good morning" wins over "good"
_GREETING_TRIGGERS = (
    'good morning', 'good afternoon', 'good evening',
    'hello', 'hiya', 'hola', 'namaste', 'hey', 'hi', 'yo',
)
_THANKS_TRIGGERS = ('thank you', 'thankyou', 'appreciate it', 'thanks', 'thx', 'ty')
_GOODBYE_TRIGGERS = ('ok bye', 'see you', 'see ya', 'goodbye', 'take care', 'bye', 'cya')
_SMALLTALK_TRIGGERS = (
    'how are you', 'how r you', 'hows it going', "how's it going",
    'whats up', "what's up", 'sup',
)

# Allowed filler after a greeting ("hi there", "hello bot")
_GREETING_FILLER = frozenset(
    {
        'there', 'bot', 'bitebot', 'assistant', 'please', 'pls', 'team',
        'support', 'all', 'everyone',
    }
)


def _normalize(text: str) -> str:
    cleaned = _PUNCT.sub(' ', (text or '').lower())
    return _WS.sub(' ', cleaned).strip()


def _is_pure_or_filler(remainder: str, *, filler: frozenset[str], max_extra: int = 3) -> bool:
    """True when remainder is empty or only short filler words."""
    words = [w for w in remainder.split() if w]
    if not words:
        return True
    if len(words) > max_extra:
        return False
    return all(w in filler for w in words)


def _strip_prefix(text: str, triggers: tuple[str, ...]) -> str | None:
    """If text starts with a trigger, return the remainder; else None."""
    for trigger in triggers:
        if text == trigger:
            return ''
        if text.startswith(trigger + ' '):
            return text[len(trigger) :].strip()
    return None


def match_smalltalk(message: str) -> dict | None:
    """Return greeting-tier reply if message is *only* small talk; else None.

    Messages like \"hi i have an issue with bookings\" must fall through to the FAQ matcher.
    """
    text = _normalize(message)
    if not text:
        return None

    # Greetings — only when nothing substantive follows ("hi", "hey there")
    remainder = _strip_prefix(text, _GREETING_TRIGGERS)
    if remainder is not None and _is_pure_or_filler(remainder, filler=_GREETING_FILLER):
        return {
            'tier': 'greeting',
            'reply': random.choice(_GREETING_RESPONSES),
            'confidence': 1.0,
            'intent': 'greeting',
        }

    # Thanks — only short thank-you lines, not "thanks but how do I…"
    remainder = _strip_prefix(text, _THANKS_TRIGGERS)
    if remainder is not None and _is_pure_or_filler(
        remainder, filler=_GREETING_FILLER | {'so', 'alot', 'a', 'lot', 'much'}, max_extra=4
    ):
        return {
            'tier': 'greeting',
            'reply': random.choice(_THANKS_RESPONSES),
            'confidence': 1.0,
            'intent': 'thanks',
        }
    if text in _THANKS_TRIGGERS:
        return {
            'tier': 'greeting',
            'reply': random.choice(_THANKS_RESPONSES),
            'confidence': 1.0,
            'intent': 'thanks',
        }

    # Goodbye — pure farewells only
    remainder = _strip_prefix(text, _GOODBYE_TRIGGERS)
    if remainder is not None and _is_pure_or_filler(remainder, filler=_GREETING_FILLER, max_extra=2):
        return {
            'tier': 'greeting',
            'reply': random.choice(_GOODBYE_RESPONSES),
            'confidence': 1.0,
            'intent': 'goodbye',
        }
    if text in _GOODBYE_TRIGGERS:
        return {
            'tier': 'greeting',
            'reply': random.choice(_GOODBYE_RESPONSES),
            'confidence': 1.0,
            'intent': 'goodbye',
        }

    # How-are-you style — exact / near-exact only
    for trigger in _SMALLTALK_TRIGGERS:
        if text == trigger:
            return {
                'tier': 'greeting',
                'reply': random.choice(_SMALLTALK_RESPONSES),
                'confidence': 1.0,
                'intent': 'smalltalk',
            }
        remainder = _strip_prefix(text, (trigger,))
        if remainder is not None and _is_pure_or_filler(
            remainder, filler=_GREETING_FILLER | {'today', 'doing'}, max_extra=2
        ):
            return {
                'tier': 'greeting',
                'reply': random.choice(_SMALLTALK_RESPONSES),
                'confidence': 1.0,
                'intent': 'smalltalk',
            }

    return None
