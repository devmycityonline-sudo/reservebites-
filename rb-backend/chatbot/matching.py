"""TF-IDF FAQ matcher with typo correction and three-tier confidence routing."""

from __future__ import annotations

import re
import threading
from typing import Any

from django.conf import settings

_LOCK = threading.Lock()
_MATCHER: 'FAQMatcher | None' = None

_PUNCT_RE = re.compile(r"[^\w\s]", re.UNICODE)
_WS_RE = re.compile(r"\s+")
_HTTP_CODE_RE = re.compile(r'^[45]\d{2}$')

_STOPWORDS = frozenset(
    {
        'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'being', 'am',
        'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'she', 'it', 'they',
        'to', 'of', 'in', 'on', 'for', 'with', 'at', 'by', 'from', 'as', 'and',
        'or', 'but', 'if', 'then', 'so', 'do', 'does', 'did', 'can', 'could',
        'will', 'would', 'should', 'how', 'what', 'when', 'where', 'why', 'who',
        'which', 'this', 'that', 'these', 'those', 'please', 'just', 'also',
        'there', 'while', 'during', 'about', 'into', 'over', 'under', 'again',
        'very', 'really', 'got', 'get', 'getting', 'having', 'some', 'any',
        # leading chat greetings so "hi i have issue…" still matches FAQs
        'hi', 'hello', 'hey', 'hiya', 'hola', 'yo',
    }
)

_CHAT_SLANG = {
    'hv': 'have',
    'hav': 'have',
    'pls': 'please',
    'plz': 'please',
    'u': 'you',
    'ur': 'your',
    'cant': 'cannot',
    'dont': 'do',
    'wont': 'will',
    'im': 'am',
    'ive': 'have',
    'idk': 'know',
    'tho': 'though',
    'thru': 'through',
    'err': 'error',
    'erro': 'error',
    'eror': 'error',
    'errs': 'error',
    'msg': 'message',
    'problm': 'problem',
    'prob': 'problem',
    'issuee': 'issue',
    'isssue': 'issue',
    'wrk': 'work',
    'wrkng': 'working',
    'nt': 'not',
    'adn': 'and',
    'nd': 'and',
    'brnch': 'branch',
    'brnach': 'branch',
    'reservaton': 'reservation',
    'inventry': 'inventory',
    'billng': 'billing',
}

# Stem-ish expansions so casual phrasing still hits FAQ keywords.
_SYNONYM_EXPAND = {
    'bookings': ('booking', 'reservation', 'reservations', 'slot'),
    'booking': ('reservation', 'reservations', 'bookings'),
    'slots': ('slot', 'timeslot', 'reservation', 'booking'),
    'slot': ('slots', 'timeslot', 'reservation', 'booking'),
    'timeslot': ('slot', 'slots', 'reservation'),
    'reservations': ('reservation', 'booking', 'bookings'),
    'reservation': ('booking', 'bookings', 'reservations'),
    'branch': ('branches', 'outlet', 'outlets', 'location'),
    'branches': ('branch', 'outlet', 'outlets'),
    'outlet': ('branch', 'branches', 'location'),
    'adding': ('add', 'create', 'creating'),
    'add': ('adding', 'create', 'creating'),
    'create': ('creating', 'add', 'adding'),
    'creating': ('create', 'add', 'adding'),
    'error': ('errors', 'fail', 'failed', 'failure', 'issue', 'problem', 'bug'),
    'errors': ('error', 'fail', 'failed', 'issue', 'problem'),
    'issue': ('problem', 'error', 'bug', 'fail'),
    'problem': ('issue', 'error', 'fail'),
    'fail': ('failed', 'error', 'issue'),
    'failed': ('fail', 'error', 'issue'),
    'pos': ('point', 'sale', 'cashier'),
    'kds': ('kitchen', 'display'),
    'kiosk': ('selforder', 'self', 'ordering'),
    'staff': ('employee', 'employees', 'team', 'waiter'),
    'inventory': ('stock', 'stocks', 'warehouse'),
    'stock': ('inventory', 'stocks'),
    'billing': ('bill', 'invoice', 'subscription', 'payment', 'plans'),
    'plans': ('plan', 'billing', 'subscription', 'pricing'),
    'plan': ('plans', 'subscription', 'billing'),
    'settings': ('setting', 'config', 'configuration', 'preferences'),
    'setting': ('settings', 'config'),
    'page': ('section', 'module', 'screen'),
    'module': ('page', 'section', 'screen'),
    'menu': ('menuitem', 'items', 'catalogue', 'catalog'),
    'table': ('tables', 'seat', 'seating'),
    'tables': ('table', 'seat'),
    'delivery': ('deliver', 'courier', 'agent'),
    'walkin': ('walk', 'queue'),
    'walk': ('walkin', 'queue'),
    'otp': ('login', 'verify', 'verification'),
    'login': ('signin', 'otp', 'sign'),
    'explain': ('overview', 'walkthrough', 'guide'),
    'works': ('work', 'working', 'how'),
    'work': ('works', 'working', 'how'),
    'working': ('work', 'works'),
}


# If any of these appear, the query is on-platform — never "not related".
_PLATFORM_TERMS = frozenset(
    {
        'branch', 'branches', 'outlet', 'outlets', 'restaurant', 'owner', 'panel',
        'pos', 'kds', 'kiosk', 'staff', 'kitchen', 'waiter', 'cashier',
        'menu', 'inventory', 'stock', 'warehouse', 'transfer',
        'reservation', 'reservations', 'booking', 'bookings', 'slot', 'slots',
        'timeslot', 'table', 'tables', 'dine', 'walkin', 'queue',
        'delivery', 'takeaway', 'pickup', 'drive', 'agent',
        'billing', 'bill', 'invoice', 'subscription', 'plan', 'plans', 'addon',
        'addons', 'razorpay', 'payout', 'settlement', 'gst',
        'device', 'devices', 'session', 'provision', 'pairing',
        'register', 'registration', 'otp', 'login', 'signin',
        'order', 'orders', 'live', 'analytics', 'review', 'reviews',
        'settings', 'hours', 'radius', 'geofence', 'qr',
        'offer', 'offers', 'coupon', 'deal', 'deals',
        'saas', 'reservebites', 'bites',
        'dashboard', 'analytics', 'settlements', 'walkin', 'takeaway',
        'purchasing', 'transfers', 'audit', 'addons', 'module', 'page',
    }
)

OFF_TOPIC_FALLBACK = (
    "I can only help with ReserveBites-related questions — registration, pricing, "
    "POS, KDS, inventory, reservations, delivery, billing, or devices. Could you "
    "rephrase or ask something about the platform?"
)

# External marketplaces are not ReserveBites channels — never map "order from X" → POS takeaway.
_EXTERNAL_MARKETPLACES = frozenset(
    {
        'swiggy',
        'zomato',
        'ubereats',
        'dunzo',
        'magicpin',
        'doordash',
        'grubhub',
        'deliveroo',
    }
)

# "order from/form <app>" often means external app intent, even with typos.
_ORDER_FROM_APP_RE = re.compile(r"\border\s+f(?:rom|orm)\s+([a-z0-9_-]+)\b", re.IGNORECASE)
_NON_APP_ORDER_WORDS = frozenset(
    {
        'reservebites',
        'rb',
        'website',
        'site',
        'app',
        'panel',
        'pos',
        'kiosk',
        'table',
        'delivery',
        'takeaway',
        'pickup',
        'dinein',
        'dine-in',
        'walkin',
        'walk-in',
    }
)

EXTERNAL_MARKETPLACE_REPLY = (
    "ReserveBites doesn't take or manage orders from Swiggy, Zomato, or other food apps. "
    "For ordering here, use ReserveBites delivery, takeaway/pickup, dine-in table QR, or create "
    "the order in POS. Ask me about any of those and I'll walk you through it."
)

OFF_TOPIC_VARIANTS = (
    OFF_TOPIC_FALLBACK,
    "That's outside what I cover. Ask me about ReserveBites features — branches, "
    "menu, POS, KDS, inventory, reservations, delivery, billing, or devices.",
    "I'm the ReserveBites support assistant, so I stay on platform topics. "
    "Try a question about your restaurant panel or operations.",
    "I don't have an answer for that. Rephrase it as a ReserveBites how-to "
    "(for example pricing, staff roles, walk-in QR, or stock transfers).",
    "That doesn't look ReserveBites-related. Tell me what you're trying to do "
    "in the owner or staff panel and I'll help from there.",
)

ESCALATION_FALLBACK = (
    "This needs a closer look — I've forwarded it to our support team. "
    "We'll get back to you shortly."
)


def pick_off_topic_reply(*, avoid: str | None = None) -> str:
    """Pick a decline reply, avoiding an exact repeat of the previous one."""
    import random

    choices = [v for v in OFF_TOPIC_VARIANTS if v != avoid] or list(OFF_TOPIC_VARIANTS)
    return random.choice(choices)


def get_high_threshold() -> float:
    return float(getattr(settings, 'CHATBOT_HIGH_CONFIDENCE_THRESHOLD', 0.42))


def get_low_threshold() -> float:
    return float(getattr(settings, 'CHATBOT_LOW_CONFIDENCE_THRESHOLD', 0.15))


class FAQMatcher:
    def __init__(self):
        self._vectorizer = None
        self._matrix = None
        self._faqs: list[Any] = []
        self._vocab: set[str] = set()
        self._faq_token_sets: list[set[str]] = []
        self.refresh()

    def refresh(self) -> None:
        from chatbot.models import ChatbotFAQ

        faqs = list(ChatbotFAQ.objects.filter(is_active=True).order_by('id'))
        self._faqs = faqs
        corpus = [faq.corpus_text() for faq in faqs]
        self._vocab = set()
        for text in corpus:
            for token in self._tokenize(text, spell_correct=False, expand_synonyms=True):
                self._vocab.add(token)

        if not corpus:
            self._vectorizer = None
            self._matrix = None
            self._faq_token_sets = []
            return

        from sklearn.feature_extraction.text import TfidfVectorizer

        processed = [
            ' '.join(self._tokenize(text, spell_correct=False, expand_synonyms=True))
            for text in corpus
        ]
        kept = [(faq, text) for faq, text in zip(faqs, processed) if text.strip()]
        self._faqs = [faq for faq, _ in kept]
        processed = [text for _, text in kept]
        self._faq_token_sets = [set(text.split()) for text in processed]
        if not processed:
            self._vectorizer = None
            self._matrix = None
            self._faqs = []
            self._faq_token_sets = []
            return

        self._vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
        self._matrix = self._vectorizer.fit_transform(processed)

    def _normalize_token(self, raw: str) -> str:
        word = _CHAT_SLANG.get(raw, raw)
        if _HTTP_CODE_RE.match(word):
            return 'error'
        return word

    def _tokenize(
        self,
        text: str,
        *,
        spell_correct: bool,
        expand_synonyms: bool | None = None,
    ) -> list[str]:
        expand = spell_correct if expand_synonyms is None else expand_synonyms
        lowered = (text or '').lower()
        cleaned = _PUNCT_RE.sub(' ', lowered)
        cleaned = _WS_RE.sub(' ', cleaned).strip()
        tokens: list[str] = []
        seen: set[str] = set()

        def _add(word: str) -> None:
            if not word or word in _STOPWORDS or word in seen:
                return
            # Skip bare digits that aren't useful (years etc.); HTTP codes already mapped.
            if word.isdigit():
                return
            seen.add(word)
            tokens.append(word)

        for raw in cleaned.split(' '):
            if not raw or raw in _STOPWORDS:
                continue
            word = self._normalize_token(raw)
            if spell_correct and self._vocab and word not in self._vocab:
                word = self._spell_correct(word)
            _add(word)
            if expand:
                for syn in _SYNONYM_EXPAND.get(word, ()):
                    _add(syn)
        return tokens

    def _spell_correct(self, word: str) -> str:
        if not self._vocab:
            return word
        try:
            from rapidfuzz import fuzz, process
        except ImportError:
            return word

        result = process.extractOne(
            word,
            self._vocab,
            scorer=fuzz.ratio,
            score_cutoff=80,
        )
        if result:
            return result[0]
        return word

    def _has_platform_signal(self, tokens: list[str]) -> bool:
        return any(t in _PLATFORM_TERMS for t in tokens)

    def _external_marketplace_hit(self, query: str, tokens: list[str]) -> bool:
        """True when the user mentions a competing food-delivery app."""
        lowered = (query or '').lower()
        if 'uber eats' in lowered or 'uber-eats' in lowered or 'ubereats' in lowered:
            return True
        app_hint = _ORDER_FROM_APP_RE.search(lowered)
        if app_hint:
            app = app_hint.group(1).strip('-_')
            if app and app not in _PLATFORM_TERMS and app not in _NON_APP_ORDER_WORDS:
                return True
        for name in _EXTERNAL_MARKETPLACES:
            # Raw text catch (before spell-correct mutates rare tokens like "swiggy").
            if re.search(rf'\b{re.escape(name)}\b', lowered):
                return True
            if name in tokens:
                return True
        return False

    def _overlap_scores(self, query_tokens: list[str]) -> list[float]:
        qset = set(query_tokens)
        if not qset:
            return [0.0] * len(self._faqs)
        scores: list[float] = []
        for faq_tokens in self._faq_token_sets:
            if not faq_tokens:
                scores.append(0.0)
                continue
            hit = len(qset & faq_tokens)
            coverage = hit / len(qset)
            # Reward denser overlaps a bit without requiring full Jaccard.
            density = hit / max(1, min(len(faq_tokens), 12))
            scores.append(max(coverage, 0.65 * coverage + 0.35 * min(1.0, density)))
        return scores

    def _topic_boost(self, query_tokens: list[str], faq_idx: int) -> float:
        """Prefer FAQs whose question matches the query's main platform noun."""
        faq = self._faqs[faq_idx]
        q_topics = [t for t in query_tokens if t in _PLATFORM_TERMS]
        if not q_topics:
            return 0.0
        question_l = (faq.question or '').lower()
        keywords_l = (faq.keywords or '').lower()
        boost = 0.0
        for topic in q_topics:
            if topic in question_l.split() or f' {topic} ' in f' {question_l} ':
                boost += 0.22
            elif topic in keywords_l:
                boost += 0.08
        action = {'set', 'setup', 'activate', 'claim', 'pair', 'configure', 'enable'}
        if any(t in action for t in query_tokens):
            if faq.category in ('pricing', 'billing') and not any(
                t in query_tokens
                for t in ('plan', 'plans', 'billing', 'subscription', 'price', 'pricing')
            ):
                boost -= 0.25
            if faq.category in ('device_provisioning', 'pos', 'kds') and any(
                t in q_topics for t in ('kiosk', 'pos', 'kds', 'device', 'devices')
            ):
                boost += 0.12

        # "explain / how X works" → operational FAQ, not buy-addons / pricing.
        howto = {'explain', 'how', 'works', 'work', 'working', 'overview', 'guide', 'tell', 'walkthrough'}
        purchase = {
            'buy', 'purchase', 'addon', 'addons', 'extra', 'pricing', 'plan', 'plans',
            'billing', 'subscription', 'razorpay', 'quantity', 'slot', 'slots', 'capacity',
        }
        if any(t in howto for t in query_tokens) and not any(t in purchase for t in query_tokens):
            if faq.category in ('pricing', 'billing'):
                boost -= 0.4
            feature_map = {
                'kds': 'kds',
                'kitchen': 'kds',
                'pos': 'pos',
                'kiosk': 'device_provisioning',
                'inventory': 'inventory',
                'stock': 'inventory',
                'reservation': 'reservation',
                'reservations': 'reservation',
                'booking': 'reservation',
                'delivery': 'delivery',
            }
            for topic in q_topics:
                mapped = feature_map.get(topic)
                if mapped and faq.category == mapped:
                    boost += 0.3
            if faq.category == 'kds' and any(
                phrase in question_l
                for phrase in ('how', 'use', 'work', 'explain', 'ticket', 'station', 'kitchen display')
            ):
                boost += 0.18
            # Prefer overview/use FAQs over troubleshooting when user asks how it works.
            trouble = {'error', 'fail', 'failed', 'issue', 'problem', 'not', 'missing', 'offline', 'troubleshoot'}
            if any(t in {'how', 'works', 'work', 'explain'} for t in query_tokens) and not any(
                t in trouble for t in query_tokens
            ):
                if any(w in question_l for w in ('error', 'not showing', 'failed', 'troubleshoot', 'check?')):
                    boost -= 0.35
                if any(w in question_l for w in ('explain how', 'how does', 'how do i use', 'use the kds')):
                    boost += 0.25
        return boost

    def match(self, query: str, *, category: str | None = None) -> dict[str, Any]:
        query = (query or '').strip()
        if not query or not self._faqs or self._vectorizer is None or self._matrix is None:
            return {
                'faq_id': None,
                'answer': OFF_TOPIC_FALLBACK,
                'confidence': 0.0,
                'category': None,
                'tier': 'off_topic',
                'question': None,
            }

        core_tokens = self._tokenize(query, spell_correct=True, expand_synonyms=False)
        tokens = self._tokenize(query, spell_correct=True, expand_synonyms=True)
        processed = ' '.join(tokens)
        if not processed:
            return {
                'faq_id': None,
                'answer': OFF_TOPIC_FALLBACK,
                'confidence': 0.0,
                'category': None,
                'tier': 'off_topic',
                'question': None,
            }

        # "order from swiggy" contains platform word "order" but is not a ReserveBites how-to.
        if self._external_marketplace_hit(query, core_tokens + tokens):
            return {
                'faq_id': None,
                'answer': EXTERNAL_MARKETPLACE_REPLY,
                'confidence': 1.0,
                'category': None,
                'tier': 'off_topic',
                'question': None,
            }

        platform = self._has_platform_signal(core_tokens) or self._has_platform_signal(tokens)
        candidate_indices = [
            i
            for i, faq in enumerate(self._faqs)
            if not category or faq.category == category
        ]
        if not candidate_indices:
            candidate_indices = list(range(len(self._faqs)))

        # Near-exact FAQ question match (after slang/greeting normalize)
        q_norm = ' '.join(core_tokens)
        # Single meaningful platform token → best keyword FAQ (answered)
        if len(core_tokens) == 1 and core_tokens[0] in _PLATFORM_TERMS:
            overlap = self._overlap_scores(core_tokens)
            best_idx = max(candidate_indices, key=lambda i: overlap[i])
            faq = self._faqs[best_idx]
            return {
                'faq_id': faq.id,
                'answer': faq.answer,
                'confidence': 1.0,
                'category': faq.category,
                'tier': 'answered',
                'question': faq.question,
                'matched_faq_id': faq.id,
            }

        for idx in candidate_indices:
            faq = self._faqs[idx]
            faq_norm = ' '.join(
                self._tokenize(faq.question, spell_correct=False, expand_synonyms=False)
            )
            if not q_norm or not faq_norm:
                continue
            if q_norm == faq_norm:
                return {
                    'faq_id': faq.id,
                    'answer': faq.answer,
                    'confidence': 1.0,
                    'category': faq.category,
                    'tier': 'answered',
                    'question': faq.question,
                    'matched_faq_id': faq.id,
                }
            # Substring only when query has enough content (avoid tiny accidental hits)
            if len(core_tokens) >= 3 and (q_norm in faq_norm or faq_norm in q_norm):
                return {
                    'faq_id': faq.id,
                    'answer': faq.answer,
                    'confidence': 1.0,
                    'category': faq.category,
                    'tier': 'answered',
                    'question': faq.question,
                    'matched_faq_id': faq.id,
                }

        from sklearn.metrics.pairwise import cosine_similarity

        query_vec = self._vectorizer.transform([processed])
        tfidf_scores = cosine_similarity(query_vec, self._matrix).flatten()
        # Overlap uses core tokens so synonym expansion does not dilute coverage.
        overlap_scores = self._overlap_scores(core_tokens)

        # Blend TF-IDF + overlap (max alone ties many FAQs that share one keyword).
        combined = [
            0.58 * float(tfidf_scores[i])
            + 0.42 * float(overlap_scores[i])
            + self._topic_boost(core_tokens, i)
            for i in range(len(self._faqs))
        ]
        best_idx = max(
            candidate_indices,
            key=lambda i: (combined[i], float(tfidf_scores[i])),
        )
        confidence = max(0.0, min(1.0, float(combined[best_idx])))
        faq = self._faqs[best_idx]

        high = get_high_threshold()
        low = get_low_threshold()
        # On-platform wording: answer more aggressively; never say "not related".
        if platform:
            high = min(high, 0.38)
            low = min(low, 0.12)

        if confidence >= high:
            tier = 'answered'
            answer = faq.answer
        elif confidence >= low or platform:
            tier = 'escalated'
            answer = ESCALATION_FALLBACK
        else:
            tier = 'off_topic'
            answer = OFF_TOPIC_FALLBACK

        return {
            'faq_id': faq.id if tier != 'off_topic' else None,
            'answer': answer,
            'confidence': confidence,
            'category': faq.category if tier != 'off_topic' else None,
            'tier': tier,
            'question': faq.question if tier != 'off_topic' else None,
            'matched_faq_id': faq.id,
        }


def get_matcher() -> FAQMatcher:
    global _MATCHER
    with _LOCK:
        if _MATCHER is None:
            _MATCHER = FAQMatcher()
        return _MATCHER


def refresh_matcher() -> None:
    global _MATCHER
    with _LOCK:
        if _MATCHER is None:
            _MATCHER = FAQMatcher()
        else:
            _MATCHER.refresh()
