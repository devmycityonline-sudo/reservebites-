import csv
import datetime
import logging
from io import StringIO

from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from rb.admin_scope import reservations_queryset_for_admin
from rb.models import Branch, Reservation, ReservationStatusAuditLog, Table, TimeSlot, User
from rb.reservation_notifications import create_reservation_notification
from rb.reservation_serializers import (
    OwnerReservationUpdateSerializer,
    ReservationCreateSerializer,
    ReservationSerializer,
    ReservationTableSerializer,
    StaffReservationCreateSerializer,
    TimeSlotSerializer,
    _reservation_overlaps,
)
from rb.reservation_services import create_reservation_atomically
from rb.reservation_table_sync import release_table_if_clear, sync_tables_for_reservation_status
from rb.permissions import IsAdminOrAreaAdmin, get_branch_queryset_for_admin
from rb.restaurant_permissions import (
    IsBranchStaffOrOwnerForReservations,
    get_branch_for_user,
    staff_has_module_for_branch,
    user_owns_branch,
)
from rb.utils import error_response, success_response, validation_error_response

logger = logging.getLogger(__name__)


def _parse_iso_date_param(value: str | None):
    if not value:
        return None
    return datetime.date.fromisoformat(value)


def _apply_reservation_list_date_filters(qs, request, *, invalid_returns_400: bool = True):
    """
    Apply date / from_date / to_date query params to a reservation queryset.

    Returns (queryset, error_response_or_None).
    """
    date_filter = request.query_params.get('date')
    from_date_raw = request.query_params.get('from_date')
    to_date_raw = request.query_params.get('to_date')

    try:
        if date_filter:
            qs = qs.filter(reservation_date=_parse_iso_date_param(date_filter))
        if from_date_raw:
            qs = qs.filter(reservation_date__gte=_parse_iso_date_param(from_date_raw))
        if to_date_raw:
            qs = qs.filter(reservation_date__lte=_parse_iso_date_param(to_date_raw))
    except (TypeError, ValueError):
        if invalid_returns_400:
            return qs, error_response('Invalid date format.', 400)
        return qs, None

    return qs, None


def _get_branch_for_time_slot_access(request, restaurant_id, branch_id):
    """
    Resolve branch for owner/staff time-slot CRUD.
    Staff with reservations module permission may manage time slots.
    """
    if user_owns_branch(request.user, restaurant_id, branch_id):
        branch = Branch.objects.filter(pk=branch_id, restaurant_id=restaurant_id).first()
        if branch is None:
            return None, error_response('Branch not found.', status.HTTP_404_NOT_FOUND)
        return branch, None

    if request.user.role == User.Role.SUPER_ADMIN:
        branch = Branch.objects.filter(pk=branch_id, restaurant_id=restaurant_id).first()
        if branch is None:
            return None, error_response('Branch not found.', status.HTTP_404_NOT_FOUND)
        return branch, None

    if request.user.role == User.Role.AREA_ADMIN:
        branch = (
            get_branch_queryset_for_admin(request.user)
            .filter(pk=branch_id, restaurant_id=restaurant_id)
            .first()
        )
        if branch is None:
            return None, error_response('Branch not found.', status.HTTP_404_NOT_FOUND)
        return branch, None

    if staff_has_module_for_branch(request.user, restaurant_id, branch_id, 'reservations'):
        branch = Branch.objects.filter(pk=branch_id, restaurant_id=restaurant_id).first()
        if branch is None:
            return None, error_response('Branch not found.', status.HTTP_404_NOT_FOUND)
        return branch, None

    return None, error_response('Access denied.', 403)


def _record_reservation_status_audit(reservation, from_status, to_status, user):
    if from_status == to_status:
        return
    ReservationStatusAuditLog.objects.create(
        reservation=reservation,
        changed_by=user,
        from_status=from_status or '',
        to_status=to_status,
    )


def _apply_reservation_status_update(reservation, new_status, user):
    old_status = reservation.status
    extra = {}
    if new_status == Reservation.Status.CONFIRMED and reservation.status == Reservation.Status.PENDING:
        extra['confirmed_at'] = timezone.now()
    elif new_status == Reservation.Status.SEATED:
        extra['seated_at'] = timezone.now()
    elif new_status == Reservation.Status.CANCELLED:
        extra['cancelled_at'] = timezone.now()

    reservation.status = new_status
    for field, value in extra.items():
        setattr(reservation, field, value)
    reservation.save()
    sync_tables_for_reservation_status(reservation, new_status)
    _record_reservation_status_audit(reservation, old_status, new_status, user)
    return reservation, old_status


class PublicAvailableTablesView(APIView):
    """GET /api/reservations/branches/<branch_id>/available-tables/"""

    permission_classes = [AllowAny]

    def get(self, request, branch_id):
        date_str = request.query_params.get('date')
        party_size = request.query_params.get('party_size', 1)
        time_str = request.query_params.get('time')
        exclude_id_raw = request.query_params.get('exclude_id')
        include_unavailable = str(
            request.query_params.get('include_unavailable', '')
        ).lower() in ('1', 'true', 'yes')

        try:
            reservation_date = datetime.date.fromisoformat(date_str)
            party_size = int(party_size)
        except (TypeError, ValueError):
            return error_response('Provide valid date (YYYY-MM-DD) and party_size.', 400)

        exclude_id = None
        if exclude_id_raw not in (None, ''):
            try:
                exclude_id = int(exclude_id_raw)
            except (TypeError, ValueError):
                return error_response('Provide a valid exclude_id.', 400)

        branch = get_object_or_404(Branch, pk=branch_id, is_active=True, is_warehouse=False)

        reservation_time = None
        duration = int(request.query_params.get('duration_minutes', 60))
        if time_str:
            try:
                parts = time_str.split(':')
                hour = int(parts[0])
                minute = int(parts[1]) if len(parts) > 1 else 0
                reservation_time = datetime.time(hour, minute)
            except (TypeError, ValueError, IndexError):
                return error_response('Provide valid time (HH:MM).', 400)

        from rb.reservation_utils import (
            get_branch_floors_for_booking,
            get_reservation_available_tables,
            get_reservation_tables_with_availability,
        )

        if include_unavailable:
            annotated = get_reservation_tables_with_availability(
                branch,
                reservation_date,
                party_size,
                reservation_time=reservation_time,
                duration_minutes=duration,
                exclude_id=exclude_id,
            )
            tables = [row['table'] for row in annotated]
            floors = get_branch_floors_for_booking(branch, tables)
            serialized = ReservationTableSerializer(tables, many=True).data
            by_id = {row['table'].id: row for row in annotated}
            for item in serialized:
                meta = by_id.get(item['id'], {})
                item['is_available'] = bool(meta.get('is_available'))
                item['unavailable_reason'] = meta.get('unavailable_reason')
            return success_response({'floors': floors, 'tables': serialized})

        tables = get_reservation_available_tables(
            branch,
            reservation_date,
            party_size,
            reservation_time=reservation_time,
            duration_minutes=duration,
            exclude_id=exclude_id,
        )
        floors = get_branch_floors_for_booking(branch, tables)
        return success_response(
            {
                'floors': floors,
                'tables': ReservationTableSerializer(tables, many=True).data,
            }
        )


class PublicBranchReservationSetupView(APIView):
    """GET /api/reservations/branches/<branch_id>/reservation-setup/"""

    permission_classes = [AllowAny]

    def get(self, request, branch_id):
        branch = get_object_or_404(
            Branch.objects.select_related('restaurant'),
            pk=branch_id,
            is_active=True,
            is_warehouse=False,
        )
        from rb.reservation_utils import branch_has_online_reservation_slots

        configured = branch_has_online_reservation_slots(branch)
        return success_response(
            {
                'online_reservations_configured': configured,
                'message': (
                    None
                    if configured
                    else "This restaurant hasn't set up online reservations yet."
                ),
            }
        )


class PublicBranchTimeSlotsView(APIView):
    """GET /api/reservations/branches/<branch_id>/time-slots/"""

    permission_classes = [AllowAny]

    def get(self, request, branch_id):
        date_str = request.query_params.get('date')
        try:
            reservation_date = datetime.date.fromisoformat(date_str)
            weekday = reservation_date.weekday()
        except (TypeError, ValueError):
            return error_response('Provide valid date (YYYY-MM-DD).', 400)

        branch = get_object_or_404(
            Branch.objects.select_related('restaurant'),
            pk=branch_id,
            is_active=True,
            is_warehouse=False,
        )

        from rb.reservation_utils import (
            annotate_slots_with_capacity,
            branch_has_online_reservation_slots,
            expand_configured_time_slots,
        )
        from rb.reservation_services import reservation_local_now, reservation_timezone_name

        party_size = request.query_params.get('party_size')
        online_configured = branch_has_online_reservation_slots(branch)
        day_slots = TimeSlot.objects.filter(
            branch=branch,
            day_of_week=weekday,
            is_active=True,
        )
        tz_name = reservation_timezone_name(branch=branch)
        if not day_slots.exists():
            return success_response(
                {
                    'slots': [],
                    'online_reservations_configured': online_configured,
                    'timezone': tz_name,
                    'message': (
                        'No reservation times available on this date — try another day.'
                        if online_configured
                        else "This restaurant hasn't set up online reservations yet."
                    ),
                }
            )

        expanded_all = expand_configured_time_slots(
            day_slots,
            reservation_date,
            apply_lead_filter=False,
            branch=branch,
        )
        expanded = expand_configured_time_slots(
            day_slots,
            reservation_date,
            branch=branch,
        )
        annotated = annotate_slots_with_capacity(
            branch,
            reservation_date,
            expanded,
            party_size=party_size,
        )
        message = None
        if not annotated:
            if (
                reservation_date == reservation_local_now(branch=branch).date()
                and expanded_all
            ):
                message = 'No reservation times remain for today.'
            else:
                message = 'No reservation times available on this date — try another day.'
        return success_response(
            {
                'slots': annotated,
                'online_reservations_configured': True,
                'timezone': tz_name,
                'message': message,
            }
        )


class BranchStaffTimeSlotsView(APIView):
    """
    GET /api/restaurants/my/<rid>/branches/<bid>/reservations/time-slots/?date=

    Same slot expansion as the public picker, but with min_lead_minutes=0 so staff
    manual booking can select same-day times within the customer 30-minute buffer.
    Past slot starts are still excluded.
    """

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForReservations]

    def get(self, request, restaurant_id, branch_id):
        get_branch_for_user(request.user, restaurant_id, branch_id)
        date_str = request.query_params.get('date')
        try:
            reservation_date = datetime.date.fromisoformat(date_str)
            weekday = reservation_date.weekday()
        except (TypeError, ValueError):
            return error_response('Provide valid date (YYYY-MM-DD).', 400)

        branch = get_object_or_404(
            Branch.objects.select_related('restaurant'),
            pk=branch_id,
            restaurant_id=restaurant_id,
        )

        from rb.reservation_utils import (
            annotate_slots_with_capacity,
            branch_has_online_reservation_slots,
            expand_configured_time_slots,
        )
        from rb.reservation_services import reservation_local_now, reservation_timezone_name

        party_size = request.query_params.get('party_size')
        online_configured = branch_has_online_reservation_slots(branch)
        day_slots = TimeSlot.objects.filter(
            branch=branch,
            day_of_week=weekday,
            is_active=True,
        )
        tz_name = reservation_timezone_name(branch=branch)
        if not day_slots.exists():
            return success_response(
                {
                    'slots': [],
                    'online_reservations_configured': online_configured,
                    'timezone': tz_name,
                    'message': (
                        'No reservation times available on this date — try another day.'
                        if online_configured
                        else "This restaurant hasn't set up online reservations yet."
                    ),
                }
            )

        expanded_all = expand_configured_time_slots(
            day_slots,
            reservation_date,
            apply_lead_filter=False,
            branch=branch,
        )
        expanded = expand_configured_time_slots(
            day_slots,
            reservation_date,
            apply_lead_filter=True,
            min_lead_minutes=0,
            branch=branch,
        )
        annotated = annotate_slots_with_capacity(
            branch,
            reservation_date,
            expanded,
            party_size=party_size,
        )
        message = None
        if not annotated:
            if reservation_date == reservation_local_now(branch=branch).date() and expanded_all:
                message = 'No reservation times remain for today.'
            else:
                message = 'No reservation times available on this date — try another day.'
        return success_response(
            {
                'slots': annotated,
                'online_reservations_configured': True,
                'timezone': tz_name,
                'message': message,
            }
        )


class CustomerReservationCreateView(generics.CreateAPIView):
    """POST /api/reservations/create/"""

    serializer_class = ReservationCreateSerializer
    permission_classes = [IsAuthenticated]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        user = request.user
        payload = dict(serializer.validated_data)
        payload['guest_name'] = request.data.get('guest_name') or user.full_name or user.email
        try:
            reservation = create_reservation_atomically(
                **payload,
                customer=user,
                source=Reservation.Source.ONLINE,
            )
        except Exception as exc:
            from rest_framework.exceptions import ValidationError as DRFValidationError

            if isinstance(exc, DRFValidationError):
                return validation_error_response(exc.detail)
            if hasattr(exc, 'detail'):
                return validation_error_response(exc.detail)
            raise
        try:
            from rb.email_service import send_reservation_confirmation_email

            send_reservation_confirmation_email(reservation)
        except Exception as e:
            logger.error(
                'Email send failed for reservation %s: %s',
                getattr(reservation, 'reservation_number', reservation.pk),
                e,
                exc_info=True,
            )
        try:
            create_reservation_notification(reservation, event='created')
        except Exception:
            pass
        data = ReservationSerializer(reservation).data
        return success_response(data, 'Reservation created successfully.', status.HTTP_201_CREATED)


class CustomerReservationListView(generics.ListAPIView):
    """GET /api/reservations/my/"""

    serializer_class = ReservationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Reservation.objects.filter(customer=self.request.user).select_related(
            'branch', 'branch__restaurant', 'table'
        )
        status_filter = self.request.query_params.get('status')
        status_group = self.request.query_params.get('status_group')
        if status_filter:
            qs = qs.filter(status=status_filter)
        elif status_group == 'active':
            qs = qs.filter(
                status__in=(
                    Reservation.Status.PENDING,
                    Reservation.Status.CONFIRMED,
                    Reservation.Status.SEATED,
                )
            )
        elif status_group == 'past':
            qs = qs.filter(
                status__in=(
                    Reservation.Status.COMPLETED,
                    Reservation.Status.NO_SHOW,
                    Reservation.Status.REJECTED,
                    Reservation.Status.CANCELLED,
                )
            )
        return qs.order_by('-reservation_date', '-reservation_time', '-id')

    def list(self, request, *args, **kwargs):
        queryset = self.get_queryset()
        page = max(1, int(request.query_params.get('page', 1)))
        page_size = min(50, max(1, int(request.query_params.get('page_size', 20))))
        total = queryset.count()
        start = (page - 1) * page_size
        page_qs = queryset[start : start + page_size]
        return success_response(
            {
                'results': ReservationSerializer(page_qs, many=True).data,
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            }
        )


class CustomerReservationDetailView(generics.RetrieveAPIView):
    """GET /api/reservations/<pk>/"""

    serializer_class = ReservationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Reservation.objects.filter(customer=self.request.user).select_related(
            'branch', 'branch__restaurant', 'table'
        )

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        return success_response(ReservationSerializer(instance).data)


class CustomerCancelReservationView(APIView):
    """POST /api/reservations/<pk>/cancel/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        reservation = get_object_or_404(
            Reservation.objects.select_related('branch', 'branch__restaurant', 'customer', 'table'),
            pk=pk,
            customer=request.user,
        )
        if not reservation.can_cancel:
            return error_response('This reservation cannot be cancelled.', 400)
        reservation.status = Reservation.Status.CANCELLED
        reservation.cancelled_at = timezone.now()
        reservation.save(update_fields=['status', 'cancelled_at', 'updated_at'])
        if reservation.table_id:
            release_table_if_clear(reservation.table, exclude_reservation_id=reservation.id)
        try:
            create_reservation_notification(reservation, event='cancelled_by_customer')
        except Exception:
            pass
        # Confirm to the guest (owner alert above is unchanged).
        try:
            create_reservation_notification(reservation, event='cancelled')
        except Exception:
            pass
        from rb.email_service import send_reservation_cancellation_email

        try:
            send_reservation_cancellation_email(reservation, cancelled_by='customer')
        except Exception as e:
            logger.error(
                'Email send failed for reservation %s: %s',
                getattr(reservation, 'reservation_number', reservation.pk),
                e,
                exc_info=True,
            )
        return success_response({}, 'Reservation cancelled.')


class BranchReservationListView(APIView):
    """GET/POST /api/restaurants/my/<restaurant_id>/branches/<branch_id>/reservations/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForReservations]

    def get(self, request, restaurant_id, branch_id):
        get_branch_for_user(request.user, restaurant_id, branch_id)

        qs = Reservation.objects.filter(branch_id=branch_id).select_related(
            'customer', 'table', 'branch', 'branch__restaurant'
        )

        status_filter = request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)

        qs, date_err = _apply_reservation_list_date_filters(qs, request)
        if date_err:
            return date_err

        page = max(1, int(request.query_params.get('page', 1)))
        page_size = 20
        total = qs.count()
        start = (page - 1) * page_size
        page_qs = qs[start : start + page_size]

        return success_response(
            {
                'results': ReservationSerializer(page_qs, many=True).data,
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            }
        )

    def post(self, request, restaurant_id, branch_id):
        get_branch_for_user(request.user, restaurant_id, branch_id)
        payload = {**request.data, 'branch': branch_id}
        serializer = StaffReservationCreateSerializer(data=payload)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        if serializer.validated_data['branch'].id != branch_id:
            return error_response('Branch mismatch.', status.HTTP_400_BAD_REQUEST)
        try:
            reservation = create_reservation_atomically(
                **serializer.validated_data,
                customer=None,
                min_lead_minutes=0,
                allow_without_tables=True,
                enforce_advance_booking_limit=False,
            )
        except Exception as exc:
            from rest_framework.exceptions import ValidationError as DRFValidationError

            if isinstance(exc, DRFValidationError):
                return validation_error_response(exc.detail)
            if hasattr(exc, 'detail'):
                return validation_error_response(exc.detail)
            raise
        try:
            create_reservation_notification(reservation, event='created')
        except Exception:
            pass
        return success_response(
            ReservationSerializer(reservation).data,
            'Reservation created successfully.',
            status.HTTP_201_CREATED,
        )


class BranchReservationSummaryView(APIView):
    """GET /api/restaurants/my/<restaurant_id>/branches/<branch_id>/reservations/summary/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForReservations]

    def get(self, request, restaurant_id, branch_id):
        get_branch_for_user(request.user, restaurant_id, branch_id)
        today = timezone.localdate()
        qs = Reservation.objects.filter(branch_id=branch_id)
        return success_response(
            {
                'pending': qs.filter(status=Reservation.Status.PENDING).count(),
                'confirmed': qs.filter(status=Reservation.Status.CONFIRMED).count(),
                'today': qs.filter(reservation_date=today)
                .exclude(
                    status__in=(
                        Reservation.Status.CANCELLED,
                        Reservation.Status.REJECTED,
                    )
                )
                .count(),
            }
        )


class BranchReservationBookingLoadView(APIView):
    """
    GET .../reservations/booking-load/?date=YYYY-MM-DD
    GET .../reservations/booking-load/?from_date=YYYY-MM-DD&to_date=YYYY-MM-DD

    Per-slot table-unit occupancy (annotate_slots_with_capacity / compute_slot_capacity,
    party_size=1). Range mode returns one payload for up to 7 days.
    """

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForReservations]
    MAX_RANGE_DAYS = 7
    CAPACITY_NOTE = (
        'Counts are table-units (party size 1 inventory), not how many '
        'parties of a given size can still book.'
    )

    def _parse_date(self, value):
        return datetime.date.fromisoformat(value)

    def _build_day(self, branch, reservation_date, *, slots_by_weekday, online_configured):
        weekday = reservation_date.weekday()
        day_slots = slots_by_weekday.get(weekday, [])
        if not day_slots:
            return {
                'date': reservation_date.isoformat(),
                'slots': [],
                'day_rollup': {
                    'booked_units': 0,
                    'max_units': 0,
                    'remaining_units': 0,
                },
                'message': (
                    'No reservation times configured for this weekday.'
                    if online_configured
                    else "This restaurant hasn't set up online reservations yet."
                ),
            }

        from rb.reservation_utils import (
            annotate_slots_with_capacity,
            expand_configured_time_slots,
        )

        expanded = expand_configured_time_slots(
            day_slots,
            reservation_date,
            apply_lead_filter=False,
            branch=branch,
        )
        annotated = annotate_slots_with_capacity(
            branch,
            reservation_date,
            expanded,
            party_size=1,
        )

        slots_out = []
        booked_units = 0
        max_units = 0
        for slot in annotated:
            booked = int(slot.get('booked_count') or 0)
            max_cap = int(slot.get('max_capacity') or 0)
            remaining = int(slot.get('remaining_capacity') or 0)
            booked_units += booked
            max_units += max_cap
            slots_out.append(
                {
                    'start_time': slot.get('start_time'),
                    'end_time': slot.get('end_time'),
                    'slot_duration_minutes': slot.get('slot_duration_minutes'),
                    'booked_count': booked,
                    'max_capacity': max_cap,
                    'remaining_capacity': remaining,
                    'is_full': bool(slot.get('is_full')),
                    'unavailable_reason': slot.get('unavailable_reason'),
                    'seating_configured': slot.get('seating_configured'),
                }
            )

        return {
            'date': reservation_date.isoformat(),
            'slots': slots_out,
            'day_rollup': {
                'booked_units': booked_units,
                'max_units': max_units,
                'remaining_units': max(0, max_units - booked_units),
            },
            'message': None if slots_out else 'No reservation times available on this date.',
        }

    def get(self, request, restaurant_id, branch_id):
        get_branch_for_user(request.user, restaurant_id, branch_id)

        date_str = request.query_params.get('date')
        from_raw = request.query_params.get('from_date')
        to_raw = request.query_params.get('to_date')

        try:
            if from_raw or to_raw:
                if not from_raw or not to_raw:
                    return error_response('Provide both from_date and to_date (YYYY-MM-DD).', 400)
                from_date = self._parse_date(from_raw)
                to_date = self._parse_date(to_raw)
                if to_date < from_date:
                    return error_response('to_date must be on or after from_date.', 400)
                span = (to_date - from_date).days + 1
                if span > self.MAX_RANGE_DAYS:
                    return error_response(
                        f'Date range cannot exceed {self.MAX_RANGE_DAYS} days.',
                        400,
                    )
                dates = [
                    from_date + datetime.timedelta(days=offset) for offset in range(span)
                ]
            elif date_str:
                dates = [self._parse_date(date_str)]
            else:
                return error_response(
                    'Provide date=YYYY-MM-DD or from_date & to_date.',
                    400,
                )
        except (TypeError, ValueError):
            return error_response('Invalid date format. Use YYYY-MM-DD.', 400)

        branch = get_object_or_404(
            Branch.objects.select_related('restaurant'),
            pk=branch_id,
            restaurant_id=restaurant_id,
        )

        from rb.reservation_utils import branch_has_online_reservation_slots

        online_configured = branch_has_online_reservation_slots(branch)
        # One TimeSlot query for the whole range — group by weekday.
        configured = list(
            TimeSlot.objects.filter(branch=branch, is_active=True).order_by(
                'day_of_week', 'start_time'
            )
        )
        slots_by_weekday = {}
        for row in configured:
            slots_by_weekday.setdefault(row.day_of_week, []).append(row)

        days = [
            self._build_day(
                branch,
                day,
                slots_by_weekday=slots_by_weekday,
                online_configured=online_configured,
            )
            for day in dates
        ]

        if len(days) == 1:
            day = days[0]
            return success_response(
                {
                    **day,
                    'online_reservations_configured': online_configured,
                    'capacity_note': self.CAPACITY_NOTE,
                }
            )

        return success_response(
            {
                'from_date': dates[0].isoformat(),
                'to_date': dates[-1].isoformat(),
                'days': days,
                'online_reservations_configured': online_configured,
                'capacity_note': self.CAPACITY_NOTE,
            }
        )


class BranchReservationUpdateView(APIView):
    """PATCH /api/restaurants/my/<restaurant_id>/branches/<branch_id>/reservations/<pk>/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForReservations]

    def patch(self, request, restaurant_id, branch_id, pk):
        get_branch_for_user(request.user, restaurant_id, branch_id)
        reservation = get_object_or_404(
            Reservation.objects.select_related('branch', 'branch__restaurant', 'customer', 'table'),
            pk=pk,
            branch_id=branch_id,
        )

        serializer = OwnerReservationUpdateSerializer(
            reservation,
            data=request.data,
            partial=True,
            context={'is_staff_action': True, 'request': request},
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        old_status = reservation.status
        new_status = serializer.validated_data.get('status', old_status)

        updatable_fields = (
            'table',
            'internal_notes',
            'rejection_reason',
            'guest_name',
            'guest_phone',
            'guest_email',
            'party_size',
            'reservation_date',
            'reservation_time',
            'special_requests',
        )
        for field in updatable_fields:
            if field in serializer.validated_data:
                setattr(reservation, field, serializer.validated_data[field])

        if new_status != old_status:
            updated, _ = _apply_reservation_status_update(reservation, new_status, request.user)
        else:
            reservation.save()
            updated = reservation

        if new_status != old_status:
            try:
                create_reservation_notification(updated, event=new_status)
            except Exception:
                pass
            if new_status == Reservation.Status.CANCELLED:
                from rb.email_service import send_reservation_cancellation_email

                try:
                    send_reservation_cancellation_email(updated, cancelled_by='restaurant')
                except Exception as e:
                    logger.error(
                        'Email send failed for reservation %s: %s',
                        getattr(updated, 'reservation_number', updated.pk),
                        e,
                        exc_info=True,
                    )

        message = (
            'Reservation updated.'
            if new_status == old_status
            else f'Reservation {new_status}.'
        )
        return success_response(
            ReservationSerializer(updated).data,
            message,
        )


class BranchTimeSlotListCreateView(APIView):
    """GET/POST /api/restaurants/my/<restaurant_id>/branches/<branch_id>/time-slots/"""

    permission_classes = [IsAuthenticated]

    def get(self, request, restaurant_id, branch_id):
        branch, err = _get_branch_for_time_slot_access(request, restaurant_id, branch_id)
        if err:
            return err

        slots = TimeSlot.objects.filter(branch=branch)
        return success_response(TimeSlotSerializer(slots, many=True).data)

    def post(self, request, restaurant_id, branch_id):
        branch, err = _get_branch_for_time_slot_access(request, restaurant_id, branch_id)
        if err:
            return err

        serializer = TimeSlotSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        slot = serializer.save(branch=branch)
        return success_response(TimeSlotSerializer(slot).data, 'Time slot created.', status.HTTP_201_CREATED)


class SeedTimeSlotsFromHoursView(APIView):
    """POST /api/restaurants/my/<rid>/branches/<bid>/time-slots/seed-from-hours/"""

    permission_classes = [IsAuthenticated]

    def post(self, request, restaurant_id, branch_id):
        branch, err = _get_branch_for_time_slot_access(request, restaurant_id, branch_id)
        if err:
            return err

        from rb.reservation_utils import seed_time_slots_from_operating_hours

        try:
            created = seed_time_slots_from_operating_hours(branch)
        except ValueError as exc:
            return error_response(str(exc), status.HTTP_400_BAD_REQUEST)

        return success_response(
            {
                'created': len(created),
                'slots': TimeSlotSerializer(created, many=True).data,
            },
            f'{len(created)} time slot windows created from operating hours.',
            status.HTTP_201_CREATED,
        )


class BranchTimeSlotDetailView(APIView):
    """PATCH/DELETE /api/restaurants/my/<restaurant_id>/branches/<branch_id>/time-slots/<pk>/"""

    permission_classes = [IsAuthenticated]

    def _get_slot(self, request, restaurant_id, branch_id, pk):
        branch, err = _get_branch_for_time_slot_access(request, restaurant_id, branch_id)
        if err:
            return None, err
        slot = TimeSlot.objects.filter(pk=pk, branch=branch).first()
        if slot is None:
            return None, error_response('Time slot not found.', status.HTTP_404_NOT_FOUND)
        return slot, None

    def patch(self, request, restaurant_id, branch_id, pk):
        slot, err = self._get_slot(request, restaurant_id, branch_id, pk)
        if err:
            return err
        serializer = TimeSlotSerializer(slot, data=request.data, partial=True)
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)
        slot = serializer.save()
        return success_response(TimeSlotSerializer(slot).data, 'Time slot updated.')

    def delete(self, request, restaurant_id, branch_id, pk):
        slot, err = self._get_slot(request, restaurant_id, branch_id, pk)
        if err:
            return err
        slot.delete()
        return success_response(None, 'Time slot deleted.')


class AdminReservationListView(APIView):
    """GET /api/admin/reservations/"""

    permission_classes = [IsAuthenticated]
    MAX_CSV_EXPORT_ROWS = 5000

    def _filtered_queryset(self, request):
        qs = reservations_queryset_for_admin(request.user)

        status_filter = request.query_params.get('status')
        search = request.query_params.get('search')

        if status_filter:
            qs = qs.filter(status=status_filter)

        qs, _ = _apply_reservation_list_date_filters(qs, request, invalid_returns_400=False)

        if search:
            qs = qs.filter(
                Q(reservation_number__icontains=search)
                | Q(guest_name__icontains=search)
                | Q(guest_phone__icontains=search)
            )
        return qs.order_by('-reservation_date', '-reservation_time', '-id')

    def _csv_response(self, rows):
        buffer = StringIO()
        writer = csv.writer(buffer)
        writer.writerow(
            [
                'Ref',
                'Guest name',
                'Guest phone',
                'Restaurant',
                'Branch',
                'Date',
                'Time',
                'Party size',
                'Status',
                'Confirmation code',
                'Guest email',
                'Source',
                'Table',
                'Created at',
            ]
        )
        for row in rows:
            reservation_time = row.get('reservation_time') or ''
            if isinstance(reservation_time, datetime.time):
                reservation_time = reservation_time.strftime('%H:%M')
            elif isinstance(reservation_time, str) and len(reservation_time) >= 5:
                reservation_time = reservation_time[:5]

            created_at = row.get('created_at') or ''
            writer.writerow(
                [
                    row.get('reservation_number', ''),
                    row.get('guest_name', ''),
                    row.get('guest_phone', ''),
                    row.get('restaurant_name', ''),
                    row.get('branch_name', ''),
                    row.get('reservation_date', ''),
                    reservation_time,
                    row.get('party_size', ''),
                    row.get('status', ''),
                    row.get('confirmation_code', ''),
                    row.get('guest_email', ''),
                    row.get('source', ''),
                    row.get('table_number', '') or '',
                    created_at,
                ]
            )

        filename = f'admin-reservations-{datetime.date.today().isoformat()}.csv'
        response = HttpResponse(buffer.getvalue(), content_type='text/csv')
        response['Content-Disposition'] = f'attachment; filename="{filename}"'
        return response

    def get(self, request):
        if request.user.role not in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN):
            return error_response('Admin access only.', 403)

        qs = self._filtered_queryset(request)

        if request.query_params.get('export') == 'csv':
            total = qs.count()
            if total > self.MAX_CSV_EXPORT_ROWS:
                return error_response(
                    (
                        f'Export limit exceeded: {total} reservations match your filters '
                        f'(maximum {self.MAX_CSV_EXPORT_ROWS:,}). '
                        'Narrow your filters and try again.'
                    ),
                    status.HTTP_400_BAD_REQUEST,
                )
            rows = ReservationSerializer(qs, many=True).data
            return self._csv_response(rows)

        page = max(1, int(request.query_params.get('page', 1)))
        page_size = 25
        total = qs.count()
        start = (page - 1) * page_size
        page_qs = qs[start : start + page_size]

        return success_response(
            {
                'results': ReservationSerializer(page_qs, many=True).data,
                'total': total,
                'page': page,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            }
        )


class AdminReservationUpdateView(APIView):
    """PATCH /api/admin/reservations/<pk>/"""

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        if request.user.role not in (User.Role.SUPER_ADMIN, User.Role.AREA_ADMIN):
            return error_response('Admin access only.', 403)

        reservation = get_object_or_404(
            reservations_queryset_for_admin(request.user).select_related(
                'branch', 'branch__restaurant', 'customer', 'table'
            ),
            pk=pk,
        )

        serializer = OwnerReservationUpdateSerializer(
            reservation, data=request.data, partial=True
        )
        if not serializer.is_valid():
            return validation_error_response(serializer.errors)

        old_status = reservation.status
        new_status = serializer.validated_data.get('status', old_status)

        for field in ('table', 'internal_notes', 'rejection_reason'):
            if field in serializer.validated_data:
                setattr(reservation, field, serializer.validated_data[field])

        if new_status != old_status:
            updated, _ = _apply_reservation_status_update(reservation, new_status, request.user)
        else:
            reservation.save()
            updated = reservation

        if new_status != old_status:
            try:
                create_reservation_notification(updated, event=new_status)
            except Exception:
                pass
            if new_status == Reservation.Status.CANCELLED:
                from rb.email_service import send_reservation_cancellation_email

                try:
                    send_reservation_cancellation_email(updated, cancelled_by='admin')
                except Exception as e:
                    logger.error(
                        'Email send failed for reservation %s: %s',
                        getattr(updated, 'reservation_number', updated.pk),
                        e,
                        exc_info=True,
                    )

        return success_response(
            ReservationSerializer(updated).data,
            f'Reservation {new_status}.',
        )
