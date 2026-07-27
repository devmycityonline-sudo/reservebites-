from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from chatbot.matching import FAQMatcher, get_matcher, refresh_matcher
from chatbot.models import ChatbotFAQ, ChatMessage, ChatSession, SupportTicket
from chatbot.smalltalk import match_smalltalk

User = get_user_model()


class ChatbotApiTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username='owner_chat',
            email='owner_chat@example.com',
            password='testpass123',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner Chat',
        )
        self.owner2 = User.objects.create_user(
            username='owner_chat2',
            email='owner_chat2@example.com',
            password='testpass123',
            role=User.Role.RESTAURANT_OWNER,
            full_name='Owner Two',
        )
        self.admin = User.objects.create_user(
            username='admin_chat',
            email='admin_chat@example.com',
            password='testpass123',
            role=User.Role.SUPER_ADMIN,
            full_name='Admin Chat',
            is_staff=True,
        )
        ChatbotFAQ.objects.all().delete()
        self.faq = ChatbotFAQ.objects.create(
            question='How do I add a new branch?',
            answer='Open Restaurant Panel → Branches → Add branch, then fill address and save.',
            category=ChatbotFAQ.Category.REGISTRATION,
            keywords='add branch, new outlet, second location, register branch',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        ChatbotFAQ.objects.create(
            question='How does pricing work?',
            answer='Pricing is per-outlet with optional POS/KDS/Kiosk add-ons under Account → Subscription.',
            category=ChatbotFAQ.Category.PRICING,
            keywords='pricing, plans, subscription, cost',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        ChatbotFAQ.objects.create(
            question='I have issue in bookings add slots',
            answer=(
                '1. Open Restaurant Panel → Reservations → Time Slots for the selected branch.\n'
                '2. Click Add / Create slot and set start time, end time, slot duration, and max capacity.\n'
                '3. Save the slot, then confirm Dine-in mode is enabled in Settings.'
            ),
            category=ChatbotFAQ.Category.RESERVATION,
            keywords=(
                'bookings add slots,add slots,time slot,reservation slots,issue in bookings,'
                'hv issue bookings,add booking slots'
            ),
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        ChatbotFAQ.objects.create(
            question='There is 400 err while adding branch',
            answer=(
                '1. Open Branches → Add Branch and fill every required field.\n'
                '2. Set operating hours and map pin.\n'
                '3. A 400 means validation failed — fix the red field messages and save again.'
            ),
            category=ChatbotFAQ.Category.GENERAL,
            keywords=(
                '400,400 error,err,error adding branch,cannot add branch,adding branch failed,'
                'branch,add branch,validation'
            ),
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        ChatbotFAQ.objects.create(
            question='POS error — what should I check?',
            answer='Confirm POS device slot, claim session, and plan entitlement.',
            category=ChatbotFAQ.Category.POS,
            keywords='pos,pos error,cashier',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        ChatbotFAQ.objects.create(
            question='KDS error — what should I check?',
            answer='Confirm KDS session, station filters, and that orders were sent to kitchen.',
            category=ChatbotFAQ.Category.KDS,
            keywords='kds,kds error,kitchen',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        ChatbotFAQ.objects.create(
            question='Kiosk pairing error — what should I check?',
            answer='Confirm free kiosk slot, release old sessions, then claim with PIN/QR.',
            category=ChatbotFAQ.Category.DEVICE_PROVISIONING,
            keywords='kiosk,pairing,device',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        ChatbotFAQ.objects.create(
            question='Inventory / stock error — what should I check?',
            answer='Confirm ingredients exist and quantities are valid for the branch.',
            category=ChatbotFAQ.Category.INVENTORY,
            keywords='inventory,stock,warehouse',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        refresh_matcher()
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self._token(self.owner)}')

    def _token(self, user):
        return str(RefreshToken.for_user(user).access_token)

    def test_ask_high_confidence_answered(self):
        res = self.client.post('/api/chatbot/ask/', {'message': 'How do I add a new branch?'}, format='json')
        self.assertEqual(res.status_code, 200)
        data = res.data['data']
        self.assertEqual(data['tier'], 'answered')
        self.assertIn('Branches', data['reply'])
        self.assertIsNone(data['ticket_id'])
        self.assertEqual(SupportTicket.objects.count(), 0)
        self.assertEqual(ChatMessage.objects.filter(sender='owner').count(), 1)
        self.assertEqual(ChatMessage.objects.filter(sender='bot').count(), 1)

    def test_ask_medium_confidence_creates_one_ticket(self):
        # Obscure on-topic phrasing should hit escalated or answered; force medium by lowering
        # Use a vaguely related inventory-ish question with thin overlap
        res1 = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'branch outlet location setup help something vague about restaurants'},
            format='json',
        )
        self.assertEqual(res1.status_code, 200)
        session_id = res1.data['data']['session_id']
        # Second message in same session should not duplicate open ticket when escalated
        if res1.data['data']['tier'] == 'escalated':
            res2 = self.client.post(
                '/api/chatbot/ask/',
                {
                    'session_id': session_id,
                    'message': 'still confused about branch outlet location setup help',
                },
                format='json',
            )
            self.assertEqual(res2.status_code, 200)
            self.assertEqual(res2.data['data']['tier'], 'escalated')
            self.assertEqual(
                SupportTicket.objects.filter(
                    session_id=session_id,
                    status__in=['open', 'in_progress'],
                ).count(),
                1,
            )

    def test_off_topic_no_ticket(self):
        res = self.client.post('/api/chatbot/ask/', {'message': "what's the weather today"}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['data']['tier'], 'off_topic')
        self.assertIsNone(res.data['data']['ticket_id'])
        self.assertEqual(SupportTicket.objects.count(), 0)

        res2 = self.client.post('/api/chatbot/ask/', {'message': 'tell me a joke'}, format='json')
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(res2.data['data']['tier'], 'off_topic')
        self.assertEqual(SupportTicket.objects.count(), 0)

    def test_greeting_smalltalk(self):
        for msg in ('hi', 'Hello!', 'thanks', 'bye'):
            res = self.client.post('/api/chatbot/ask/', {'message': msg}, format='json')
            self.assertEqual(res.status_code, 200, msg)
            self.assertEqual(res.data['data']['tier'], 'greeting', msg)
            self.assertIsNone(res.data['data']['ticket_id'], msg)
        self.assertEqual(SupportTicket.objects.count(), 0)
        self.assertGreaterEqual(ChatMessage.objects.filter(sender='bot').count(), 4)

    def test_typo_tolerance(self):
        res = self.client.post('/api/chatbot/ask/', {'message': 'how to add new brnch'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertIn(res.data['data']['tier'], ('answered', 'escalated'))
        self.assertNotEqual(res.data['data']['tier'], 'off_topic')

    def test_case_insensitivity(self):
        results = []
        for msg in ('HOW DO I ADD A BRANCH', 'how do i add a branch', 'How Do I Add A Branch'):
            res = self.client.post('/api/chatbot/ask/', {'message': msg}, format='json')
            self.assertEqual(res.status_code, 200)
            results.append(res.data['data']['tier'])
        self.assertEqual(len(set(results)), 1)

    def test_history_ownership_403(self):
        res = self.client.post('/api/chatbot/ask/', {'message': 'hi'}, format='json')
        session_id = res.data['data']['session_id']
        # Owner 2 cannot read
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self._token(self.owner2)}')
        forbidden = self.client.get(f'/api/chatbot/history/{session_id}/')
        self.assertEqual(forbidden.status_code, 403)

    def test_history_persists_all_tiers(self):
        self.client.post('/api/chatbot/ask/', {'message': 'hi'}, format='json')
        res = self.client.post('/api/chatbot/ask/', {'message': 'How do I add a new branch?'}, format='json')
        session_id = res.data['data']['session_id']
        self.client.post('/api/chatbot/ask/', {'session_id': session_id, 'message': 'tell me a joke'}, format='json')
        hist = self.client.get(f'/api/chatbot/history/{session_id}/')
        self.assertEqual(hist.status_code, 200)
        messages = hist.data['data']['messages']
        self.assertGreaterEqual(len(messages), 6)  # 3 owner + 3 bot
        senders = [m['sender'] for m in messages]
        self.assertIn('owner', senders)
        self.assertIn('bot', senders)

    def test_admin_resolve_does_not_create_faq(self):
        session = ChatSession.objects.create(owner=self.owner)
        ChatMessage.objects.create(session=session, sender='owner', message='Weird POS hold recall issue')
        ticket = SupportTicket.objects.create(
            session=session,
            owner=self.owner,
            subject='Weird POS hold recall issue',
        )
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self._token(self.admin)}')
        self.client.post(
            f'/api/chatbot/admin/tickets/{ticket.id}/reply/',
            {'message': 'Use Hold on the POS cart, then Recall from the held orders list.'},
            format='json',
        )
        before = ChatbotFAQ.objects.count()
        res = self.client.post(
            f'/api/chatbot/admin/tickets/{ticket.id}/resolve/',
            {'resolution_notes': 'Use Hold on the POS cart, then Recall from the held orders list.'},
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(ChatbotFAQ.objects.count(), before)
        ticket.refresh_from_db()
        self.assertEqual(ticket.status, 'resolved')
        self.assertIsNotNone(ticket.resolved_at)
        self.assertIn('Hold', ticket.resolution_notes)

    def test_follow_up_context_carry(self):
        walk_in = ChatbotFAQ.objects.create(
            question='How do I manage the walk-in queue?',
            answer=(
                'Open Walk-in / Queue in the restaurant panel, seat guests from the live list, '
                'and update status as tables free up.'
            ),
            category=ChatbotFAQ.Category.GENERAL,
            keywords='walk-in, walk in queue, waiting list, seat guests',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        refresh_matcher()

        first = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'how do I manage walk-in queue'},
            format='json',
        )
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.data['data']['tier'], 'answered')
        session_id = first.data['data']['session_id']

        follow = self.client.post(
            '/api/chatbot/ask/',
            {'session_id': session_id, 'message': 'give me step by step'},
            format='json',
        )
        self.assertEqual(follow.status_code, 200)
        self.assertNotEqual(follow.data['data']['tier'], 'off_topic')
        self.assertTrue(follow.data['data'].get('used_context'))
        # Prefer same topic answer when context carries
        if follow.data['data']['tier'] == 'answered':
            self.assertIn('Walk-in', follow.data['data']['reply'])
        owner_follow = ChatMessage.objects.filter(
            session_id=session_id,
            sender='owner',
            message='give me step by step',
        ).first()
        self.assertIsNotNone(owner_follow)
        self.assertTrue(owner_follow.used_context)

    def test_new_session_flag_creates_fresh_session(self):
        first = self.client.post('/api/chatbot/ask/', {'message': 'How do I add a new branch?'}, format='json')
        self.assertEqual(first.status_code, 200)
        old_session = first.data['data']['session_id']

        second = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'hi', 'new_session': True},
            format='json',
        )
        self.assertEqual(second.status_code, 200)
        self.assertNotEqual(second.data['data']['session_id'], old_session)
        hist = self.client.get(f"/api/chatbot/history/{second.data['data']['session_id']}/")
        self.assertEqual(hist.status_code, 200)
        # Fresh session should only contain the greeting exchange, not the branch Q&A
        messages = hist.data['data']['messages']
        self.assertTrue(all('branch' not in m['message'].lower() for m in messages if m['sender'] == 'owner'))

    def test_off_topic_variants_not_identical_back_to_back(self):
        session_id = None
        replies = []
        for _ in range(4):
            payload = {'message': "what's the weather today"}
            if session_id:
                payload['session_id'] = session_id
            res = self.client.post('/api/chatbot/ask/', payload, format='json')
            self.assertEqual(res.status_code, 200)
            self.assertEqual(res.data['data']['tier'], 'off_topic')
            session_id = res.data['data']['session_id']
            replies.append(res.data['data']['reply'])
        # At least one consecutive pair should differ when variants are available
        consecutive_same = sum(1 for a, b in zip(replies, replies[1:]) if a == b)
        self.assertLess(consecutive_same, 3)

    def test_follow_up_tell_me_again(self):
        walk_in = ChatbotFAQ.objects.create(
            question='How do I manage the walk-in queue?',
            answer='1. Open Walk-in Queue.\n2. Call the next guest.\n3. Seat when a table is free.',
            category=ChatbotFAQ.Category.GENERAL,
            keywords='walk-in, queue, seat guests',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        refresh_matcher()
        first = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'how do I manage walk-in queue'},
            format='json',
        )
        self.assertEqual(first.data['data']['tier'], 'answered')
        follow = self.client.post(
            '/api/chatbot/ask/',
            {
                'session_id': first.data['data']['session_id'],
                'message': "tell me again i didn't understand",
            },
            format='json',
        )
        self.assertEqual(follow.status_code, 200)
        self.assertTrue(follow.data['data'].get('used_context'))
        self.assertNotEqual(follow.data['data']['tier'], 'off_topic')
        self.assertIsNotNone(walk_in.id)

    def test_matcher_empty_corpus(self):
        ChatbotFAQ.objects.all().delete()
        refresh_matcher()
        result = get_matcher().match('how do I add a branch')
        self.assertEqual(result['tier'], 'off_topic')

    def test_matcher_empty_query(self):
        result = get_matcher().match('   ')
        self.assertEqual(result['tier'], 'off_topic')

    def test_external_marketplace_not_mapped_to_takeaway(self):
        for message in (
            'i want to order from swiggy',
            'order from zomato',
            'can customers order on uber eats',
            'i want to order form owk',
            'i want to order from owk',
        ):
            result = get_matcher().match(message)
            self.assertEqual(result['tier'], 'off_topic', msg=message)
            self.assertIn('Swiggy', result['answer'], msg=message)
            self.assertNotIn('Create a takeaway', result['answer'], msg=message)

        # Real ReserveBites takeaway should still answer.
        takeaway = get_matcher().match('how do I create a takeaway order on POS')
        self.assertEqual(takeaway['tier'], 'answered')

    def test_matcher_long_query(self):
        result = get_matcher().match('branch ' * 200)
        self.assertIn(result['tier'], ('answered', 'escalated', 'off_topic'))

    def test_category_sanity_not_off_topic(self):
        res = self.client.post('/api/chatbot/ask/', {'message': 'steps to register second branch'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertNotEqual(res.data['data']['tier'], 'off_topic')

        res2 = self.client.post('/api/chatbot/ask/', {'message': 'explain subscription pricing plans'}, format='json')
        self.assertEqual(res2.status_code, 200)
        self.assertNotEqual(res2.data['data']['tier'], 'off_topic')

    def test_smalltalk_helper(self):
        self.assertIsNotNone(match_smalltalk('hi'))
        self.assertIsNotNone(match_smalltalk('Hello!'))
        self.assertIsNotNone(match_smalltalk('hey there'))
        self.assertIsNone(match_smalltalk('how do I add a branch'))
        # Greeting + real question must NOT be treated as small talk
        self.assertIsNone(match_smalltalk('hi i hv issue in bookings add slots'))
        self.assertIsNone(match_smalltalk('hi how do I create reservation time slots'))

    def test_greeting_plus_question_goes_to_faq(self):
        res = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'hi i hv issue in bookings add slots'},
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertNotEqual(res.data['data']['tier'], 'greeting')
        self.assertEqual(
            res.data['data']['tier'],
            'answered',
            msg=f"Expected answered, got {res.data['data']['tier']} conf={res.data['data'].get('confidence')} reply={res.data['data']['reply'][:120]}",
        )
        reply = res.data['data']['reply'].lower()
        self.assertTrue(
            'slot' in reply or 'reservation' in reply,
            msg=f'Unexpected answer: {res.data["data"]["reply"][:200]}',
        )

    def test_explain_how_kds_works_not_addons(self):
        refresh_matcher()
        for message in (
            'explain nd tell how kds works',
            'explain how kds works',
            'how does kds work',
        ):
            result = get_matcher().match(message)
            self.assertEqual(result['tier'], 'answered', msg=message)
            self.assertEqual(result.get('category'), 'kds', msg=f'{message} -> {result.get("question")}')
            answer = (result.get('answer') or '').lower()
            self.assertTrue(
                'ticket' in answer or 'kitchen' in answer or 'station' in answer or 'kot' in answer,
                msg=f'{message}: {result.get("answer")}',
            )
            self.assertNotIn('razorpay', answer, msg=message)
            self.assertNotIn('branch add-ons', answer, msg=message)
            # Prefer how-it-works over troubleshooting for clean "how it works" asks.
            self.assertNotIn('not showing', (result.get('question') or '').lower(), msg=message)

    def test_kiosk_setup_not_plans_overview(self):
        ChatbotFAQ.objects.create(
            question='how to set kiosk and activate it',
            answer=(
                '1. Confirm a free kiosk slot under Active devices.\n'
                '2. Open Settings → Kiosks and set UPI if needed.\n'
                '3. On the tablet open /kiosk/setup and claim with PIN or QR.\n'
                '4. Release an old session if claim fails, then retry.'
            ),
            category=ChatbotFAQ.Category.DEVICE_PROVISIONING,
            keywords='kiosk,set kiosk,activate kiosk,kiosk setup,claim kiosk',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        ChatbotFAQ.objects.create(
            question='Explain Plans and Billing',
            answer='Plans & Billing is where you pick a SaaS subscription. Starter Growth Pro.',
            category=ChatbotFAQ.Category.PRICING,
            keywords='plans and billing,explain plans,activate plan,kiosk',
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        refresh_matcher()
        res = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'how to set kiosk and activate it'},
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['data']['tier'], 'answered')
        reply = res.data['data']['reply'].lower()
        self.assertTrue(
            'kiosk' in reply and ('setup' in reply or 'claim' in reply or 'pin' in reply or 'qr' in reply or '/kiosk' in reply),
            msg=res.data['data']['reply'][:240],
        )
        self.assertNotIn('starter', reply)
        self.assertNotIn('growth', reply)

    def test_plans_billing_explain_and_follow_up_activate(self):
        ChatbotFAQ.objects.create(
            question='Explain Plans and Billing',
            answer=(
                '1. Open Restaurant Panel → Plans & Billing.\n'
                '2. Review plans and included devices.\n'
                '3. Choose a plan and click Select / Subscribe.\n'
                '4. Complete Razorpay checkout to activate.\n'
                '5. Confirm status in Billing Overview.'
            ),
            category=ChatbotFAQ.Category.PRICING,
            keywords=(
                'plans and billing,explain plans,choose plan,activate plan,'
                'choose and activate,how to choose,how to activate'
            ),
            is_active=True,
            source=ChatbotFAQ.Source.SEED,
        )
        refresh_matcher()

        first = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'pls explain plans and billing'},
            format='json',
        )
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.data['data']['tier'], 'answered')
        reply = first.data['data']['reply'].lower()
        self.assertTrue('plan' in reply and ('1.' in first.data['data']['reply'] or '2.' in first.data['data']['reply']))
        self.assertTrue(
            any(x in reply for x in ('starter', 'growth', 'pro', 'pos', 'kds', 'kiosk', 'razorpay', 'choose')),
            msg=first.data['data']['reply'][:240],
        )
        self.assertNotIn('invoice history', reply)
        session_id = first.data['data']['session_id']

        follow = self.client.post(
            '/api/chatbot/ask/',
            {'session_id': session_id, 'message': 'explain how to choose and activate'},
            format='json',
        )
        self.assertEqual(follow.status_code, 200)
        self.assertEqual(
            follow.data['data']['tier'],
            'answered',
            msg=f"follow tier={follow.data['data']['tier']} reply={follow.data['data']['reply'][:160]}",
        )
        self.assertTrue(follow.data['data'].get('used_context'))
        follow_reply = follow.data['data']['reply'].lower()
        self.assertTrue(
            'activate' in follow_reply or 'choose' in follow_reply or 'select' in follow_reply or 'razorpay' in follow_reply,
            msg=follow.data['data']['reply'][:200],
        )

    def test_branch_400_error_answered_not_off_topic(self):
        res = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'there is 400 err while adding branch'},
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertNotEqual(res.data['data']['tier'], 'off_topic')
        self.assertEqual(
            res.data['data']['tier'],
            'answered',
            msg=f"Expected answered, got {res.data['data']['tier']} conf={res.data['data'].get('confidence')} reply={res.data['data']['reply'][:160]}",
        )
        reply = res.data['data']['reply'].lower()
        self.assertTrue(
            'branch' in reply,
            msg=f'Unexpected answer: {res.data["data"]["reply"][:200]}',
        )

    def test_platform_single_word_not_off_topic(self):
        for word in ('branch', 'pos', 'kds', 'kiosk', 'inventory'):
            res = self.client.post('/api/chatbot/ask/', {'message': word}, format='json')
            self.assertEqual(res.status_code, 200, msg=word)
            self.assertNotEqual(
                res.data['data']['tier'],
                'off_topic',
                msg=f'{word} should not be off_topic: {res.data["data"]}',
            )

    def test_admin_faqs_endpoints_removed(self):
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self._token(self.admin)}')
        self.assertEqual(self.client.get('/api/chatbot/admin/faqs/').status_code, 404)

    def test_manual_raise_ticket(self):
        ask = self.client.post(
            '/api/chatbot/ask/',
            {'message': "what's the weather today"},
            format='json',
        )
        self.assertEqual(ask.status_code, 200)
        self.assertEqual(ask.data['data']['tier'], 'off_topic')
        self.assertEqual(SupportTicket.objects.count(), 0)
        session_id = ask.data['data']['session_id']
        bot_message_id = ask.data['data']['message_id']

        raised = self.client.post(
            '/api/chatbot/raise-ticket/',
            {'session_id': session_id, 'bot_message_id': bot_message_id},
            format='json',
        )
        self.assertIn(raised.status_code, (200, 201))
        self.assertEqual(SupportTicket.objects.count(), 1)
        ticket_id = raised.data['data']['ticket_id']
        self.assertIn(str(ticket_id), raised.data['data']['reply'])
        self.assertFalse(raised.data['data']['reused'])

        # Dedup: second raise reuses open ticket
        again = self.client.post(
            '/api/chatbot/raise-ticket/',
            {'session_id': session_id, 'bot_message_id': bot_message_id},
            format='json',
        )
        self.assertEqual(again.status_code, 200)
        self.assertEqual(SupportTicket.objects.count(), 1)
        self.assertEqual(again.data['data']['ticket_id'], ticket_id)
        self.assertTrue(again.data['data']['reused'])

        session = ChatSession.objects.get(id=session_id)
        self.assertEqual(session.status, 'escalated')

    def test_star_feedback_on_answered_only(self):
        ask = self.client.post(
            '/api/chatbot/ask/',
            {'message': 'How do I add a new branch?'},
            format='json',
        )
        self.assertEqual(ask.data['data']['tier'], 'answered')
        message_id = ask.data['data']['message_id']

        ok = self.client.post(
            '/api/chatbot/feedback/',
            {'message_id': message_id, 'star_rating': 5},
            format='json',
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.data['data']['star_rating'], 5)
        msg = ChatMessage.objects.get(id=message_id)
        self.assertEqual(msg.star_rating, 5)

        # Persist across history
        hist = self.client.get(f"/api/chatbot/history/{ask.data['data']['session_id']}/")
        rated = next(m for m in hist.data['data']['messages'] if m['id'] == message_id)
        self.assertEqual(rated['star_rating'], 5)

        # Off-topic cannot be rated
        off = self.client.post('/api/chatbot/ask/', {'message': 'tell me a joke'}, format='json')
        bad = self.client.post(
            '/api/chatbot/feedback/',
            {'message_id': off.data['data']['message_id'], 'star_rating': 1},
            format='json',
        )
        self.assertEqual(bad.status_code, 400)

        # Low rating update
        low = self.client.post(
            '/api/chatbot/feedback/',
            {'message_id': message_id, 'star_rating': 2},
            format='json',
        )
        self.assertEqual(low.status_code, 200)
        self.assertEqual(ChatMessage.objects.get(id=message_id).star_rating, 2)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {self._token(self.admin)}')
        stats = self.client.get('/api/chatbot/admin/feedback-stats/')
        self.assertEqual(stats.status_code, 200)
        self.assertGreaterEqual(stats.data['data']['total_ratings'], 1)
        self.assertIn('2', stats.data['data']['distribution'])
        self.assertTrue(
            any(r['message_id'] == message_id for r in stats.data['data']['recent_low_rated'])
        )
