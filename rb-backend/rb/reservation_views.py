import datetime
import csv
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

        try:
            reservation_date = datetime.date.fromisoformat(date_str)
            party_size = int(party_size)
        except (TypeError, ValueError):
            return error_response('Provide valid date (YYYY-MM-DD) and party_size.', 400)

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
        )

        tables = get_reservation_available_tables(
            branch,
            reservation_date,
            party_size,
            reservation_time=reservation_time,
            duration_minutes=duration,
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
        from rb.reservation_services import reservation_local_now

        party_size = request.query_params.get('party_size')
        online_configured = branch_has_online_reservation_slots(branch)
        day_slots = TimeSlot.objects.filter(
            branch=branch,
            day_of_week=weekday,
            is_active=True,
        )
        if not day_slots.exists():
            return success_response(
                {
                    'slots': [],
                    'online_reservations_configured': online_configured,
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
        )
        expanded = expand_configured_time_slots(day_slots, reservation_date)
        annotated = annotate_slots_with_capacity(
            branch,
            reservation_date,
            expanded,
            party_size=party_size,
        )
        message = None
        if not annotated:
            if (
                reservation_date == reservation_local_now().date()
                and expanded_all
            ):
                message = 'No reservation times remain for today.'
            else:
                message = 'No reservation times available on this date — try another day.'
        return success_response(
            {
                'slots': annotated,
                'online_reservations_configured': True,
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
        except Exception:
            pass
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
        reservation = get_object_or_404(Reservation, pk=pk, customer=request.user)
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
        date_filter = request.query_params.get('date')
        if status_filter:
            qs = qs.filter(status=status_filter)
        if date_filter:
            try:
                qs = qs.filter(reservation_date=datetime.date.fromisoformat(date_filter))
            except ValueError:
                return error_response('Invalid date format.', 400)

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


class BranchReservationUpdateView(APIView):
    """PATCH /api/restaurants/my/<restaurant_id>/branches/<branch_id>/reservations/<pk>/"""

    permission_classes = [IsAuthenticated, IsBranchStaffOrOwnerForReservations]

    def patch(self, request, restaurant_id, branch_id, pk):
        get_branch_for_user(request.user, restaurant_id, branch_id)
        reservation = get_object_or_404(Reservation, pk=pk, branch_id=branch_id)

        serializer = OwnerReservationUpdateSerializer(
            reservation, data=request.data, partial=True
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
        date_filter = request.query_params.get('date')
        search = request.query_params.get('search')

        if status_filter:
            qs = qs.filter(status=status_filter)
        if date_filter:
            try:
                qs = qs.filter(reservation_date=datetime.date.fromisoformat(date_filter))
            except ValueError:
                pass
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
            reservations_queryset_for_admin(request.user).select_related('branch', 'table'),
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

        return success_response(
            ReservationSerializer(updated).data,
            f'Reservation {new_status}.',
        )
