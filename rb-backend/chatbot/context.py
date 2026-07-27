"""Follow-up context carry for short continuation messages in a chat session."""

from __future__ import annotations

import re

from django.db.models import Q

from chatbot.matching import _PLATFORM_TERMS, _STOPWORDS, get_high_threshold
from chatbot.models import ChatMessage, ChatbotFAQ

_PUNCT = re.compile(r'[^\w\s]', re.UNICODE)
_WS = re.compile(r'\s+')

# Continuations / clarification phrases (not bare "how do I …" questions)
_FOLLOW_UP_PHRASES = (
    'step by step',
    'steps please',
    'more detail',
    'more details',
    'in detail',
    'explain more',
    'explain further',
    'explain please',
    'explain how',
    'explain that',
    'explain it',
    'tell me more',
    'tell me again',
    'say that again',
    'say again',
    'repeat that',
    'repeat please',
    'one more time',
    "i didn't understand",
    'i didnt understand',
    'i dont understand',
    "i don't understand",
    'not clear',
    'unclear',
    'confused',
    'can you clarify',
    'clarify',
    'simplify',
    'simpler',
    'in simple words',
    'give me more',
    'give an example',
    'an example',
    'example please',
    'and then',
    'what about',
    'and for',
    'go on',
    'elaborate',
    'break it down',
    'walk me through',
    'show me how',
    'give me step by step',
    'give step by step',
    'steps again',
    'same steps',
    'how exactly',
    'be more specific',
    'how to choose',
    'how to activate',
    'choose and activate',
    'choose activate',
    'and activate',
    'activate it',
    'activate this',
    'choose one',
    'select one',
    'do it',
    'next step',
    'next steps',
)

_EXACT_FOLLOW_UPS = frozenset(
    {
        'how',
        'how?',
        'why',
        'why?',
        'explain',
        'example',
        'continue',
        'more',
        'details',
        'steps',
        'again',
        'repeat',
        'clarify',
        'huh',
        'what',
        'what?',
        'activate',
        'choose',
        'select',
        'upgrade',
        'pay',
    }
)

_CONTINUATION_WORDS = frozenset(
    {
        'explain',
        'choose',
        'activate',
        'select',
        'upgrade',
        'enable',
        'setup',
        'configure',
        'open',
        'use',
        'pay',
        'start',
        'finish',
        'complete',
        'steps',
        'step',
        'detail',
        'details',
        'please',
        'how',
        'show',
        'tell',
        'more',
        'again',
        'that',
        'this',
        'it',
        'them',
        'same',
    }
)


def _normalize(text: str) -> str:
    cleaned = _PUNCT.sub(' ', (text or '').lower())
    return _WS.sub(' ', cleaned).strip()


def _significant_words(text: str) -> list[str]:
    return [w for w in _normalize(text).split() if w and w not in _STOPWORDS]


def is_follow_up_candidate(message: str) -> bool:
    """True when the message looks like a short continuation, not a new topic."""
    text = _normalize(message)
    if not text:
        return False

    if text in _EXACT_FOLLOW_UPS:
        return True

    for phrase in _FOLLOW_UP_PHRASES:
        if phrase in text and len(text.split()) <= 16:
            return True

    words = text.split()
    significant = _significant_words(text)

    # Very short clarifications only (e.g. "more please")
    if len(words) <= 3 and len(significant) <= 2:
        weak = {'more', 'please', 'again', 'detail', 'details', 'steps', 'example', 'yes', 'ok'}
        if any(w in weak for w in words):
            return True

    # "explain how to choose and activate" — continuation verbs, no new platform topic
    if len(words) <= 12:
        platform_hits = [w for w in significant if w in _PLATFORM_TERMS]
        if not platform_hits and significant:
            if text.startswith(('explain', 'how to', 'how do', 'show me', 'tell me', 'and ')):
                return True
            if set(significant) <= _CONTINUATION_WORDS:
                return True

    return False


def last_answered_faq(session_id) -> ChatbotFAQ | None:
    """Most recent bot-answered message (high-confidence FAQ match) in this session."""
    high = get_high_threshold()
    msg = (
        ChatMessage.objects.filter(
            session_id=session_id,
            sender=ChatMessage.Sender.BOT,
            matched_faq__isnull=False,
        )
        .filter(Q(reply_tier='answered') | Q(confidence_score__gte=high))
        .select_related('matched_faq')
        .order_by('-created_at')
        .first()
    )
    return msg.matched_faq if msg else None


def build_context_query(message: str, session_id) -> tuple[str, bool, ChatbotFAQ | None]:
    """
    Return (matcher_query, used_context, prior_faq).

    If the message is a follow-up and a prior answered FAQ exists, concatenate
    the prior FAQ question/keywords with the current message so TF-IDF keeps topic.
    """
    if not is_follow_up_candidate(message):
        return message, False, None

    faq = last_answered_faq(session_id)
    if faq is None:
        return message, False, None

    parts = [faq.question or '', faq.keywords or '', message]
    combined = ' '.join(p for p in parts if p).strip()
    return combined, True, faq
