import logging
import os

from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rb.api_base import PublicAuthAPIView
from rb.auth_utils import get_owner_primary_restaurant
from rb.models import Restaurant, RestaurantDraft
from rb.owner_application_tokens import (
    APPLICATION_VIEW_TOKEN_TTL,
    application_view_token_is_valid,
    issue_application_view_token,
    mark_application_view_token_used,
)
from rb.rate_limit_utils import (
    OTP_SEND_THROTTLE_MESSAGE,
    OTP_VERIFY_THROTTLE_MESSAGE,
    client_ip,
    email_from_request,
    ratelimit_by_email,
    ratelimit_by_ip,
    ratelimit_by_view_token,
)
from rb.serializers import (
    OwnerRegisterSerializer,
    OwnerVerifyOTPSerializer,
    SendOTPSerializer,
    build_owner_token_response,
    verify_and_consume_owner_otp,
)

from rb.restaurant_permissions import IsRestaurantOwner
from rb.utils import error_response, success_response, validation_error_response

User = get_user_model()
logger = logging.getLogger(__name__)

VIEW_TOKEN_FAILURE_MESSAGE = 'Invalid or expired verification code.'
VIEW_TOKEN_THROTTLE_MESSAGE = 'Too many requests. Please try again later.'
APPLICATION_VIEW_NOT_FOUND_MESSAGE = 'Application not found.'


def _abs_media_url(request, file_field):
    from rb.media_url_utils import build_media_absolute_url_from_field

    return build_media_absolute_url_from_field(request, file_field)


def _gallery_urls(request, paths):
    if not paths:
        return []
    from rb.media_url_utils import build_media_absolute_url

    urls = []
    for path in paths:
        if not path:
            continue
        url = build_media_absolute_url(request, path)
        if url:
            urls.append(url)
    return urls


def _is_image_path(path_or_url):
    if not path_or_url:
        return False
    clean = str(path_or_url).split('?')[0].lower()
    return clean.endswith(('.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'))


def restaurant_cover_url(request, restaurant):
    for gallery in (restaurant.restaurant_gallery, restaurant.food_gallery, restaurant.menu_gallery):
        paths = gallery or []
        for path in paths:
            if not _is_image_path(path):
                continue
            urls = _gallery_urls(request, [path])
            if urls:
                return urls[0]
    for doc in (
        restaurant.fssai_document,
        restaurant.aadhar_document,
        restaurant.pan_document,
        restaurant.gst_document,
        restaurant.cancelled_cheque_document,
    ):
        if doc and _is_image_path(doc.name):
            url = _abs_media_url(request, doc)
            if url:
                return url
    return None


def _document_media_entry(request, file_field):
    if not file_field:
        return None
    from rb.upload_utils import document_file_is_image

    filename = os.path.basename(file_field.name)
    is_image = document_file_is_image(file_field)

    # If file is actually an image but saved with wrong extension (e.g. .pdf),
    # we need to serve it via a special endpoint that reads the raw bytes,
    # not via the static media URL which the browser will refuse to render.
    if is_image and not filename.lower().endswith(('.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp')):
        # Determine correct extension from magic bytes
        try:
            file_field.open('rb')
            header = file_field.read(16)
            file_field.seek(0)
            if header.startswith(b'\x89PNG'):
                img_ext = '.png'
                content_type = 'image/png'
            elif header[:3] == b'\xff\xd8\xff':
                img_ext = '.jpg'
                content_type = 'image/jpeg'
            elif header[:4] == b'RIFF' and header[8:12] == b'WEBP':
                img_ext = '.webp'
                content_type = 'image/webp'
            else:
                img_ext = '.jpg'
                content_type = 'image/jpeg'
        except Exception:
            img_ext = '.jpg'
            content_type = 'image/jpeg'

        stem = os.path.splitext(filename)[0] or 'document'
        filename = f'{stem}{img_ext}'

        # Build a proxy URL that serves the file with correct Content-Type
        # Use the existing file path to build a proxy endpoint URL
        file_path = file_field.name  # relative path like restaurants/new_dominos/documents/fssai/fssai.pdf
        if request:
            url = request.build_absolute_uri(f'/api/media-proxy/?path={file_path}&content_type={content_type}')
        else:
            url = _abs_media_url(request, file_field)
    else:
        url = _abs_media_url(request, file_field)

    return {
        'url': url,
        'filename': filename,
        'is_image': is_image,
    }


def build_owner_registration_detail(restaurant, request=None):
    owner = restaurant.owner
    branch = restaurant.branches.filter(is_primary=True).first() or restaurant.branches.first()
    return {
        'slug': restaurant.slug,
        'approval_status': restaurant.approval_status,
        'rejection_reason': restaurant.rejection_reason,
        'submitted_at': restaurant.submitted_at,
        'restaurant_name': restaurant.name,
        'full_name': owner.full_name,
        'email': owner.email,
        'phone': owner.phone or '',
        'description': restaurant.description,
        'outlet_type': restaurant.outlet_type,
        'service_types': restaurant.service_types,
        'cuisine_types': restaurant.cuisine_types,
        'avg_cost_for_two': restaurant.avg_cost_for_two,
        'price_range': restaurant.price_range,
        'seating_capacity': restaurant.seating_capacity,
        'seating_type': restaurant.seating_type,
        'delivery_radius_km': restaurant.delivery_radius_km,
        'delivery_type': restaurant.delivery_type,
        'operating_hours': restaurant.operating_hours,
        'address_line1': restaurant.address_line1,
        'address_line2': restaurant.address_line2,
        'locality': restaurant.locality,
        'city': restaurant.city,
        'state': restaurant.state,
        'pincode': restaurant.pincode,
        'google_maps_link': restaurant.google_maps_link,
        'fssai_number': restaurant.fssai_number,
        'fssai_expiry': restaurant.fssai_expiry,
        'aadhar_number': restaurant.aadhar_number,
        'pan_number': restaurant.pan_number,
        'owner_name_on_pan': restaurant.owner_name_on_pan,
        'gst_number': restaurant.gst_number,
        'business_type': restaurant.business_type,
        'account_holder_name': restaurant.account_holder_name,
        'bank_account_number': restaurant.bank_account_number,
        'ifsc_code': restaurant.ifsc_code,
        'account_type': restaurant.account_type,
        'bank_name': restaurant.bank_name,
        'branch_name': branch.name if branch else '',
        'branch_city': branch.city if branch else '',
        'branch_address': branch.address if branch else '',
        'branch_pincode': branch.pincode if branch else '',
        'branch_phone': branch.phone if branch else '',
        'documents': {
            'fssai': bool(restaurant.fssai_document),
            'aadhar': bool(restaurant.aadhar_document),
            'pan': bool(restaurant.pan_document),
            'gst': bool(restaurant.gst_document),
            'cancelled_cheque': bool(restaurant.cancelled_cheque_document),
        },
        'media': {
            'restaurant': _gallery_urls(request, restaurant.restaurant_gallery or []),
            'food': _gallery_urls(request, restaurant.food_gallery or []),
            'menu': _gallery_urls(request, restaurant.menu_gallery or []),
            'documents': {
                'fssai': _document_media_entry(request, restaurant.fssai_document),
                'aadhar': _document_media_entry(request, restaurant.aadhar_document),
                'pan': _document_media_entry(request, restaurant.pan_document),
                'gst': _document_media_entry(request, restaurant.gst_document),
                'cancelled_cheque': _document_media_entry(request, restaurant.cancelled_cheque_document),
            },
        },
        'view_token': str(restaurant.application_view_token),
        'cover_image_url': restaurant_cover_url(request, restaurant),
    }


class OwnerSendOTPView(PublicAuthAPIView):
    def post(self, request):
        from rb.auth_constants import (
            OWNER_LOGIN_NOT_REGISTERED_MESSAGE,
            check_existing_user_login_allowed,
        )

        if ratelimit_by_ip(request, group='owner_otp_send', rate='10/10m'):
            logger.warning('Owner OTP send rate-limited by IP ip=%s', client_ip(request))
            return error_response(OTP_SEND_THROTTLE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)
        if ratelimit_by_email(request, group='owner_otp_send', rate='5/10m'):
            logger.warning(
                'Owner OTP send rate-limited by email ip=%s email=%s',
                client_ip(request),
                email_from_request(request),
            )
            return error_response(OTP_SEND_THROTTLE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)

        email = (request.data.get('email') or '').strip()
        for_login = bool(request.data.get('for_login'))
        context = {'portal_role': User.Role.RESTAURANT_OWNER}
        if for_login:
            context['require_existing_user'] = True
            context['not_found_message'] = OWNER_LOGIN_NOT_REGISTERED_MESSAGE
        elif email:
            try:
                check_existing_user_login_allowed(email, User.Role.RESTAURANT_OWNER)
            except ValidationError as exc:
                return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        serializer = SendOTPSerializer(
            data=request.data,
            context=context,
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            serializer.save()
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        return Response({'message': 'OTP sent'})


class OwnerVerifyOTPView(PublicAuthAPIView):
    def post(self, request):
        if ratelimit_by_ip(request, group='owner_otp_verify', rate='20/10m'):
            logger.warning('Owner OTP verify rate-limited by IP ip=%s', client_ip(request))
            return error_response(OTP_VERIFY_THROTTLE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)
        if ratelimit_by_email(request, group='owner_otp_verify', rate='10/10m'):
            logger.warning(
                'Owner OTP verify rate-limited by email ip=%s email=%s',
                client_ip(request),
                email_from_request(request),
            )
            return error_response(OTP_VERIFY_THROTTLE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)

        serializer = OwnerVerifyOTPSerializer(
            data=request.data,
            context={
                'enforce_approval_for_login': False,
                'portal_role': User.Role.RESTAURANT_OWNER,
            },
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(serializer.save())
        except ValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        except PermissionDenied as exc:
            return error_response(exc.detail, status.HTTP_403_FORBIDDEN)


class OwnerResumeSessionView(PublicAuthAPIView):
    """Resume partner registration without OTP when the email was verified before."""

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        if not email:
            return Response({'email': 'Email is required.'}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(email__iexact=email, role=User.Role.RESTAURANT_OWNER).first()
        if not user:
            return Response(
                {'detail': 'No verified partner account found. Please verify your email with OTP.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        restaurant = get_owner_primary_restaurant(user)
        if restaurant and restaurant.approval_status == Restaurant.ApprovalStatus.PENDING:
            return Response(
                {
                    **build_owner_token_response(user, is_new_user=False),
                    'approval_status': restaurant.approval_status,
                }
            )
        if restaurant and restaurant.approval_status == Restaurant.ApprovalStatus.APPROVED:
            return Response(
                {
                    **build_owner_token_response(user, is_new_user=False),
                    'approval_status': restaurant.approval_status,
                }
            )

        return Response(build_owner_token_response(user, is_new_user=False))


class OwnerRegisterView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Only restaurant owners can register a restaurant.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        existing_rejected = request.user.owned_restaurants.filter(
            approval_status=Restaurant.ApprovalStatus.REJECTED
        ).order_by('-submitted_at').first()

        serializer = OwnerRegisterSerializer(
            data=request.data,
            context={
                'request': request,
                'existing_restaurant': existing_rejected,
            },
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        try:
            restaurant = serializer.save()
        except Exception:
            logger.exception('Owner registration failed for user_id=%s', request.user.id)
            return Response(
                {'detail': 'Registration could not be completed. Please try again.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return Response(
            {
                'restaurant_id': restaurant.id,
                'approval_status': restaurant.approval_status,
                'view_token': str(restaurant.application_view_token),
            },
            status=status.HTTP_201_CREATED,
        )


class OwnerRegistrationStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        restaurant = request.user.owned_restaurants.filter(
            approval_status=Restaurant.ApprovalStatus.PENDING
        ).order_by('-submitted_at').first()
        if not restaurant:
            return Response(
                {
                    'approval_status': None,
                    'rejection_reason': None,
                    'restaurant_name': None,
                    'submitted_at': None,
                }
            )

        return Response(
            {
                'approval_status': restaurant.approval_status,
                'rejection_reason': restaurant.rejection_reason,
                'restaurant_name': restaurant.name,
                'submitted_at': restaurant.submitted_at,
            }
        )


class OwnerRegistrationDetailView(APIView):
    """Read-only submitted application for the restaurant owner."""
    permission_classes = [IsAuthenticated]

    def get(self, request, pk=None):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if pk is not None:
            try:
                restaurant = Restaurant.objects.prefetch_related('branches').get(pk=pk)
            except Restaurant.DoesNotExist:
                return Response({'detail': 'Restaurant not found.'}, status=status.HTTP_404_NOT_FOUND)
            if restaurant.owner != request.user:
                return Response(
                    {'detail': 'You do not own this restaurant.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        else:
            restaurant = get_owner_primary_restaurant(request.user)
            if not restaurant:
                return Response({'detail': 'No application found.'}, status=status.HTTP_404_NOT_FOUND)

        return Response(build_owner_registration_detail(restaurant, request))


def _sync_draft_step_fields(draft, data):
    """Mirror frontend step/completed from data JSON into queryable model fields."""
    if not isinstance(data, dict):
        return
    step = data.get('step')
    if isinstance(step, int) and step >= 1:
        draft.current_step = step
    completed = data.get('completed')
    if isinstance(completed, list):
        draft.completed_steps = completed


def _serialize_draft_summary(draft):
    return {
        'id': draft.id,
        'restaurant_name': draft.restaurant_name,
        'current_step': draft.current_step,
        'completed_steps': draft.completed_steps,
        'updated_at': draft.updated_at,
    }


def _serialize_draft(draft):
    return {
        **_serialize_draft_summary(draft),
        'data': draft.data,
    }


class RestaurantDraftListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        drafts = request.user.drafts.defer('data').order_by('-updated_at')
        return Response([_serialize_draft_summary(d) for d in drafts])

    def post(self, request):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        restaurant_name = request.data.get('restaurant_name', '')
        data = request.data.get('data', {})
        draft = RestaurantDraft(
            owner=request.user,
            restaurant_name=restaurant_name,
            data=data,
        )
        _sync_draft_step_fields(draft, data)
        draft.save()
        return Response(_serialize_draft(draft), status=status.HTTP_201_CREATED)


class RestaurantDraftDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            draft = request.user.drafts.get(pk=pk)
        except RestaurantDraft.DoesNotExist:
            return Response({'detail': 'Draft not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(_serialize_draft(draft))

    def patch(self, request, pk):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            draft = request.user.drafts.get(pk=pk)
        except RestaurantDraft.DoesNotExist:
            return Response({'detail': 'Draft not found.'}, status=status.HTTP_404_NOT_FOUND)

        if 'restaurant_name' in request.data:
            draft.restaurant_name = request.data['restaurant_name']
        if 'data' in request.data:
            incoming = request.data['data']
            # Top-level merge so form-only autosaves can omit savedImages
            # without wiping previously stored base64 documents.
            if isinstance(incoming, dict):
                prev = draft.data if isinstance(draft.data, dict) else {}
                draft.data = {**prev, **incoming}
            else:
                draft.data = incoming
            _sync_draft_step_fields(draft, draft.data if isinstance(draft.data, dict) else {})
        draft.save()

        return Response(_serialize_draft(draft))

    def delete(self, request, pk):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            draft = request.user.drafts.get(pk=pk)
        except RestaurantDraft.DoesNotExist:
            return Response({'detail': 'Draft not found.'}, status=status.HTTP_404_NOT_FOUND)

        draft.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OwnerApplicationsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        restaurants = request.user.owned_restaurants.order_by('-submitted_at', '-created_at')
        drafts = request.user.drafts.all().order_by('-updated_at')

        applications_data = [{
            "id": r.id,
            "slug": r.slug,
            "name": r.name,
            "approval_status": r.approval_status,
            "rejection_reason": r.rejection_reason,
            "submitted_at": r.submitted_at,
            "approved_at": r.approved_at,
            "is_active": r.is_active,
            "premium_listing_requested": r.premium_listing_requested,
        } for r in restaurants]

        drafts_data = [{
            "id": d.id,
            "restaurant_name": d.restaurant_name,
            "approval_status": "draft",
            "updated_at": d.updated_at,
        } for d in drafts]

        return Response({
            "applications": applications_data,
            "drafts": drafts_data
        })


class OwnerApprovedRestaurantsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != User.Role.RESTAURANT_OWNER:
            return Response(
                {'detail': 'Not a restaurant owner account.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        restaurants = request.user.owned_restaurants.filter(
            approval_status='approved'
        ).prefetch_related('branches')

        return Response([{
            "id": r.id,
            "name": r.name,
            "slug": r.slug,
            "branches": [{
                "id": b.id,
                "name": b.name,
                "branch_code": b.branch_code,
                "is_active": b.is_active,
            } for b in r.branches.all()]
        } for r in restaurants])



class OwnerRecoverApplicationViewTokenView(PublicAuthAPIView):
    """Issue a short-lived, single-use view token after OTP re-verification."""

    def post(self, request):
        ip = client_ip(request)
        email = (request.data.get('email') or '').strip().lower()
        otp = request.data.get('otp')

        if ratelimit_by_ip(request, group='owner_view_token_issue', rate='10/10m'):
            logger.warning('View-token issue rate-limited by IP ip=%s email=%s', ip, email or 'unknown')
            return error_response(VIEW_TOKEN_THROTTLE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)
        if ratelimit_by_email(request, group='owner_view_token_issue', rate='5/10m'):
            logger.warning('View-token issue rate-limited by email ip=%s email=%s', ip, email or 'unknown')
            return error_response(VIEW_TOKEN_THROTTLE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)

        if not email or not otp:
            logger.info(
                'View-token issue rejected (missing fields) ip=%s email=%s',
                ip,
                email or 'unknown',
            )
            return Response({'detail': VIEW_TOKEN_FAILURE_MESSAGE}, status=status.HTTP_400_BAD_REQUEST)

        try:
            verify_and_consume_owner_otp(email, otp)
        except ValidationError:
            logger.info(
                'View-token issue rejected (invalid OTP) ip=%s email=%s',
                ip,
                email,
            )
            return Response({'detail': VIEW_TOKEN_FAILURE_MESSAGE}, status=status.HTTP_400_BAD_REQUEST)

        owner = User.objects.filter(email__iexact=email, role=User.Role.RESTAURANT_OWNER).first()
        restaurant = get_owner_primary_restaurant(owner) if owner else None
        if not restaurant:
            logger.info(
                'View-token issue rejected (no application) ip=%s email=%s',
                ip,
                email,
            )
            return Response({'detail': VIEW_TOKEN_FAILURE_MESSAGE}, status=status.HTTP_400_BAD_REQUEST)

        view_token = issue_application_view_token(restaurant)
        logger.info(
            'View-token issued ip=%s email=%s restaurant_id=%s',
            ip,
            email,
            restaurant.id,
        )
        return Response(
            {
                'view_token': str(view_token),
                'expires_in_minutes': int(APPLICATION_VIEW_TOKEN_TTL.total_seconds() // 60),
            }
        )


class OwnerApplicationViewByTokenView(PublicAuthAPIView):
    """Read-only application view with short-lived, single-use token."""

    def get(self, request, token):
        ip = client_ip(request)

        if ratelimit_by_ip(request, group='owner_application_view', rate='30/10m', method='GET'):
            logger.warning('Application view rate-limited by IP ip=%s token=%s', ip, token)
            return error_response(VIEW_TOKEN_THROTTLE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)
        if ratelimit_by_view_token(request, group='owner_application_view', rate='10/10m', method='GET'):
            logger.warning('Application view rate-limited by token ip=%s token=%s', ip, token)
            return error_response(VIEW_TOKEN_THROTTLE_MESSAGE, status.HTTP_429_TOO_MANY_REQUESTS)

        try:
            with transaction.atomic():
                restaurant = (
                    Restaurant.objects.select_for_update()
                    .select_related('owner')
                    .prefetch_related('branches')
                    .get(application_view_token=token)
                )
                if not application_view_token_is_valid(restaurant):
                    logger.info(
                        'Application view rejected (invalid token state) ip=%s token=%s restaurant_id=%s',
                        ip,
                        token,
                        restaurant.id,
                    )
                    return Response(
                        {'detail': APPLICATION_VIEW_NOT_FOUND_MESSAGE},
                        status=status.HTTP_404_NOT_FOUND,
                    )

                detail = build_owner_registration_detail(restaurant, request)
                mark_application_view_token_used(restaurant)
        except (Restaurant.DoesNotExist, ValueError):
            logger.info('Application view rejected (not found) ip=%s token=%s', ip, token)
            return Response(
                {'detail': APPLICATION_VIEW_NOT_FOUND_MESSAGE},
                status=status.HTTP_404_NOT_FOUND,
            )

        logger.info(
            'Application view success ip=%s token=%s restaurant_id=%s',
            ip,
            token,
            restaurant.id,
        )
        return Response(detail)


class MediaProxyView(APIView):
    """
    Serves a media file with the correct Content-Type header.
    Used when files are saved with wrong extensions (e.g. image saved as .pdf).
    Only accessible to authenticated users.
    """
    permission_classes = []

    def get(self, request):
        from django.core.files.storage import default_storage
        from django.http import HttpResponse, Http404

        path = request.query_params.get('path', '').strip()
        content_type = request.query_params.get('content_type', 'application/octet-stream')

        if not path:
            raise Http404

        # Security: prevent path traversal
        safe_path = os.path.normpath(path).lstrip('/').lstrip('\\')
        if '..' in safe_path:
            raise Http404

        # Only allow known content types
        allowed_types = {'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf'}
        if content_type not in allowed_types:
            content_type = 'application/octet-stream'

        try:
            if not default_storage.exists(safe_path):
                raise Http404
            with default_storage.open(safe_path, 'rb') as f:
                data = f.read()
            response = HttpResponse(data, content_type=content_type)
            response['Content-Disposition'] = 'inline'
            response['Cache-Control'] = 'private, max-age=3600'
            return response
        except (FileNotFoundError, OSError):
            raise Http404


def serialize_owner_me(user):
    return {
        'id': user.id,
        'username': user.username,
        'full_name': user.full_name,
        'email': user.email,
        'phone': user.phone or '',
    }


class OwnerMeView(APIView):
    """Restaurant owner identity — no CustomerProfile side effects."""

    permission_classes = [IsAuthenticated, IsRestaurantOwner]

    def get(self, request):
        return success_response(serialize_owner_me(request.user))

    def patch(self, request):
        user = request.user
        updates = {}

        if 'full_name' in request.data:
            full_name = str(request.data['full_name']).strip()
            if not full_name:
                return validation_error_response({'full_name': ['This field may not be blank.']})
            updates['full_name'] = full_name

        if 'phone' in request.data:
            phone = str(request.data['phone']).strip()
            updates['phone'] = phone

        if 'email' in request.data:
            return validation_error_response({'email': ['Email cannot be changed here.']})

        if not updates:
            return error_response('No valid fields to update.', status.HTTP_400_BAD_REQUEST)

        for field, value in updates.items():
            setattr(user, field, value)
        user.save(update_fields=list(updates.keys()))
        return success_response(serialize_owner_me(user), message='Profile updated.')
