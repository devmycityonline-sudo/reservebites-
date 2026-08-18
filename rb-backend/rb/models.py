import uuid
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.exceptions import ValidationError
from django.db import models
from django.utils.text import slugify

from rb.media_url_utils import normalize_media_storage_path
from rb.storage_paths import (
    customer_profile_photo_upload_to,
    restaurant_cheque_upload_to,
    restaurant_aadhar_upload_to,
    restaurant_fssai_upload_to,
    restaurant_gst_upload_to,
    restaurant_pan_upload_to,
)


class Permission(models.Model):
    name = models.CharField(max_length=100)
    codename = models.CharField(max_length=100, unique=True)
    description = models.TextField(null=True, blank=True)
    applicable_panels = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'permissions'

    def __str__(self):
        return self.name


class Role(models.Model):
    name = models.CharField(max_length=100, unique=True)
    slug = models.CharField(max_length=100, unique=True)
    description = models.TextField(null=True, blank=True)
    panel = models.CharField(max_length=50, null=True, blank=True)
    permissions = models.ManyToManyField(Permission, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'roles'

    def save(self, *args, **kwargs):
        if self.name:
            base_slug = slugify(self.name)
            slug = base_slug
            counter = 1
            while Role.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base_slug}-{counter}'
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class UserManager(BaseUserManager):
    def create_user(self, username, password=None, **extra_fields):
        if not username:
            raise ValueError('Username is required')
        user = self.model(username=username, **extra_fields)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, username, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('is_active', True)
        extra_fields.setdefault('role', User.Role.SUPER_ADMIN)
        extra_fields.setdefault('auth_provider', User.AuthProvider.USERNAME_PASSWORD)
        if not password:
            raise ValueError('Superuser must have a password')
        return self.create_user(username, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        SUPER_ADMIN = 'super_admin', 'Super Admin'
        AREA_ADMIN = 'area_admin', 'Area Admin'
        RESTAURANT_OWNER = 'restaurant_owner', 'Restaurant Owner'
        RESTAURANT_STAFF = 'restaurant_staff', 'Restaurant Staff'
        KITCHEN_STAFF = 'kitchen_staff', 'Kitchen Staff'
        DELIVERY_AGENT = 'delivery_agent', 'Delivery Agent'
        CUSTOMER = 'customer', 'Customer'

    class AuthProvider(models.TextChoices):
        EMAIL_OTP = 'email_otp', 'Email OTP'
        GOOGLE = 'google', 'Google'
        USERNAME_PASSWORD = 'username_password', 'Username Password'

    username = models.CharField(max_length=150, unique=True)
    email = models.EmailField(unique=True, null=True, blank=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20, blank=True, null=True)
    role = models.CharField(max_length=30, choices=Role.choices, default=Role.CUSTOMER)
    auth_provider = models.CharField(
        max_length=30,
        choices=AuthProvider.choices,
        default=AuthProvider.USERNAME_PASSWORD,
    )
    google_id = models.CharField(max_length=255, blank=True, null=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    objects = UserManager()

    USERNAME_FIELD = 'username'
    REQUIRED_FIELDS = ['full_name']

    class Meta:
        db_table = 'users'

    @property
    def panel(self):
        mapping = {
            self.Role.SUPER_ADMIN: 'Admin',
            self.Role.AREA_ADMIN: 'Admin',
            self.Role.RESTAURANT_OWNER: 'Restaurant',
            self.Role.RESTAURANT_STAFF: 'Restaurant',
            self.Role.KITCHEN_STAFF: 'Restaurant',
            self.Role.DELIVERY_AGENT: 'Delivery',
            self.Role.CUSTOMER: None,
        }
        return mapping.get(self.role)

    @property
    def staff_profile(self):
        if self.role not in (self.Role.RESTAURANT_STAFF, self.Role.KITCHEN_STAFF):
            return None
        if not hasattr(self, '_staff_profile_cache'):
            self._staff_profile_cache = (
                self.staff_profiles.filter(is_active=True)
                .select_related('restaurant', 'branch')
                .first()
            )
        return self._staff_profile_cache

    def __str__(self):
        return self.username

    def _validate_super_admin_uniqueness(self):
        if self.role != self.Role.SUPER_ADMIN:
            return
        has_other_super_admin = User.objects.exclude(pk=self.pk).filter(
            role=self.Role.SUPER_ADMIN
        ).exists()
        if has_other_super_admin:
            raise ValidationError(
                {
                    'role': (
                        'Only one Super Admin account is allowed. '
                        'Demote the existing Super Admin first.'
                    )
                }
            )

    def save(self, *args, **kwargs):
        self._validate_super_admin_uniqueness()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.role == self.Role.SUPER_ADMIN:
            has_other_super_admin = User.objects.exclude(pk=self.pk).filter(
                role=self.Role.SUPER_ADMIN
            ).exists()
            if not has_other_super_admin:
                raise ValidationError(
                    {
                        'role': (
                            'Only one Super Admin account is allowed. '
                            'Demote the existing Super Admin first.'
                        )
                    }
                )
        return super().delete(*args, **kwargs)


class AreaAdmin(models.Model):
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='area_admin_profile',
    )
    cities = models.JSONField(default=list)
    states = models.JSONField(default=list)
    areas = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'area_admins'

    def __str__(self):
        return f'AreaAdmin ({self.user.username})'


def default_restaurant_service_types():
    return ['delivery', 'dine_in', 'takeaway']


class Restaurant(models.Model):
    class ApprovalStatus(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    class PriceRange(models.TextChoices):
        BUDGET = 'budget', 'Budget'
        MID = 'mid', 'Mid-range'
        PREMIUM = 'premium', 'Premium'

    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='owned_restaurants')
    description = models.TextField(blank=True, default='')
    logo = models.URLField(blank=True, null=True)
    banner = models.URLField(blank=True, null=True)
    is_active = models.BooleanField(default=False)
    approval_status = models.CharField(
        max_length=20,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.PENDING,
    )
    rejection_reason = models.TextField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='approved_restaurants',
    )
    fssai_number = models.CharField(max_length=20, blank=True, default='')
    fssai_document = models.FileField(upload_to=restaurant_fssai_upload_to, null=True, blank=True)
    gst_number = models.CharField(max_length=15, blank=True, default='')
    pan_number = models.CharField(max_length=10, blank=True, default='')
    pan_document = models.FileField(upload_to=restaurant_pan_upload_to, null=True, blank=True)
    aadhar_number = models.CharField(max_length=12, blank=True, default='')
    aadhar_document = models.FileField(upload_to=restaurant_aadhar_upload_to, null=True, blank=True)
    service_types = models.JSONField(default=default_restaurant_service_types)
    cuisine_types = models.JSONField(default=list)
    avg_cost_for_two = models.PositiveIntegerField(null=True, blank=True)
    price_range = models.CharField(
        max_length=10,
        choices=PriceRange.choices,
        blank=True,
        default='',
    )
    operating_hours = models.JSONField(default=dict)
    is_temporarily_closed = models.BooleanField(default=False)
    temporarily_closed_until = models.DateTimeField(null=True, blank=True)
    seating_capacity = models.PositiveIntegerField(null=True, blank=True)
    seating_type = models.CharField(max_length=10, blank=True, default='')
    delivery_radius_km = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
    )
    # Physical proximity for walk-in QR / on-prem queue (meters; separate from delivery km).
    restaurant_radius_m = models.PositiveIntegerField(null=True, blank=True)
    max_party_size = models.PositiveIntegerField(default=8)
    advance_booking_days = models.PositiveIntegerField(default=30)
    # Owner-configurable ceiling for Table.capacity / min_capacity (create/edit).
    # Default 12 is the first-visit owner-facing prefill — not a platform hard cap.
    max_seats_per_table = models.PositiveIntegerField(default=12)
    delivery_type = models.CharField(max_length=20, blank=True, default='')
    bank_account_number = models.CharField(max_length=20, blank=True, default='')
    ifsc_code = models.CharField(max_length=11, blank=True, default='')
    account_holder_name = models.CharField(max_length=100, blank=True, default='')
    outlet_type = models.CharField(max_length=20, blank=True, default='')
    number_of_outlets = models.PositiveIntegerField(default=1)
    locality = models.CharField(max_length=120, blank=True, default='')
    address_line1 = models.CharField(max_length=255, blank=True, default='')
    address_line2 = models.CharField(max_length=255, blank=True, default='')
    city = models.CharField(max_length=100, blank=True, default='')
    state = models.CharField(max_length=100, blank=True, default='')
    pincode = models.CharField(max_length=10, blank=True, default='')
    google_maps_link = models.URLField(blank=True, default='')
    fssai_expiry = models.DateField(null=True, blank=True)
    owner_name_on_pan = models.CharField(max_length=150, blank=True, default='')
    gst_document = models.FileField(upload_to=restaurant_gst_upload_to, null=True, blank=True)
    business_type = models.CharField(max_length=30, blank=True, default='')
    account_type = models.CharField(max_length=20, blank=True, default='')
    bank_name = models.CharField(max_length=150, blank=True, default='')
    minimum_order_amount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    commission_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('15.00'))
    owner_notification_preferences = models.JSONField(default=dict, blank=True)
    cancelled_cheque_document = models.FileField(
        upload_to=restaurant_cheque_upload_to, null=True, blank=True
    )
    application_view_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    application_view_token_expires_at = models.DateTimeField(null=True, blank=True)
    application_view_token_used_at = models.DateTimeField(null=True, blank=True)
    restaurant_gallery = models.JSONField(default=list, blank=True)
    food_gallery = models.JSONField(default=list, blank=True)
    menu_gallery = models.JSONField(default=list, blank=True)
    assigned_area_admin = models.ForeignKey(
        AreaAdmin,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='assigned_restaurants',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'restaurants'

    def save(self, *args, **kwargs):
        # Keep only /media/... paths in DB for media URL fields.
        self.logo = normalize_media_storage_path(self.logo) if self.logo else None
        self.banner = normalize_media_storage_path(self.banner) if self.banner else None
        if self.restaurant_gallery:
            self.restaurant_gallery = [
                normalize_media_storage_path(path) for path in self.restaurant_gallery if path
            ]
        if self.food_gallery:
            self.food_gallery = [
                normalize_media_storage_path(path) for path in self.food_gallery if path
            ]
        if self.menu_gallery:
            self.menu_gallery = [
                normalize_media_storage_path(path) for path in self.menu_gallery if path
            ]
        if not self.slug and self.name:
            base_slug = slugify(self.name)
            slug = base_slug
            counter = 1
            while Restaurant.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f'{base_slug}-{counter}'
                counter += 1
            self.slug = slug
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name





class Branch(models.Model):
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name='branches')
    branch_code = models.SlugField(max_length=100, unique=True)
    name = models.CharField(max_length=200)
    address = models.TextField(blank=True, default='')
    address_line1 = models.CharField(max_length=255, blank=True, default='')
    address_line2 = models.CharField(max_length=255, blank=True, default='')
    locality = models.CharField(max_length=100, blank=True, default='')
    city = models.CharField(max_length=100, blank=True, default='')
    state = models.CharField(max_length=100, blank=True, default='')
    pincode = models.CharField(max_length=10, blank=True, default='')
    phone = models.CharField(max_length=20, blank=True, default='')
    email = models.EmailField(blank=True, default='')
    google_maps_link = models.URLField(blank=True, default='')
    latitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    longitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    delivery_radius_km = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
    )
    operating_hours = models.JSONField(default=dict)
    is_primary = models.BooleanField(default=False)
    is_active = models.BooleanField(default=False)
    is_warehouse = models.BooleanField(
        default=False,
        help_text='Central warehouse branch for inventory storage and transfers; not order-facing.',
    )
    # TODO: replace with full operating-hours logic for takeaway availability
    accepts_takeaway = models.BooleanField(default=True)
    kiosk_upi_vpa = models.CharField(max_length=100, blank=True, default='')
    walkin_qr_token = models.UUIDField(default=uuid.uuid4, unique=True, db_index=True, editable=False)
    pos_service_charge_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    pos_gst_percent = models.DecimalField(max_digits=5, decimal_places=2, default=5)
    pos_gst_mode = models.CharField(
        max_length=20,
        choices=[('intra_state', 'Intra State'), ('inter_state', 'Inter State')],
        default='intra_state',
    )
    # Shared branch manager PIN (hashed). Audit logs record the staff member who
    # submitted the discount, not which manager typed the shared PIN.
    pos_manager_pin = models.CharField(max_length=128, blank=True, default='')
    pos_discount_auto_limit_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal('10'),
    )
    # delivery fee from branch_settings.delivery_fee (stored on branches table)
    delivery_fee = models.DecimalField(max_digits=10, decimal_places=2, default=40)
    delivery_fee_type = models.CharField(max_length=20, default='flat')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'branches'

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.walkin_qr_token:
            self.walkin_qr_token = uuid.uuid4()
        super().save(*args, **kwargs)


class Kiosk(models.Model):
    class Status(models.TextChoices):
        ACTIVE = 'active', 'Active'
        INACTIVE = 'inactive', 'Inactive'
        MAINTENANCE = 'maintenance', 'Maintenance'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='kiosks')
    name = models.CharField(max_length=120)
    pin = models.CharField(max_length=6)
    qr_secret = models.CharField(max_length=64, unique=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.ACTIVE,
    )
    last_sync = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='created_kiosks',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'kiosks'
        ordering = ['name']
        constraints = [
            models.UniqueConstraint(fields=['branch', 'pin'], name='unique_kiosk_pin_per_branch'),
        ]

    def __str__(self):
        return f'{self.name} @ {self.branch.name}'


class KioskPaymentSession(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        ACKNOWLEDGED = 'acknowledged', 'Acknowledged'
        PAID = 'paid', 'Paid'
        EXPIRED = 'expired', 'Expired'
        FAILED = 'failed', 'Failed'

    class Method(models.TextChoices):
        CARD = 'card', 'Card'
        UPI = 'upi', 'UPI'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kiosk = models.ForeignKey(Kiosk, on_delete=models.CASCADE, related_name='payment_sessions')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_method = models.CharField(max_length=20, choices=Method.choices)
    reference = models.CharField(max_length=32, unique=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    order = models.ForeignKey(
        'rb.Order',
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='kiosk_payment_sessions',
    )
    razorpay_order_id = models.CharField(max_length=64, blank=True, default='')
    razorpay_payment_id = models.CharField(max_length=64, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    acknowledged_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'kiosk_payment_sessions'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.reference} ({self.status})'


class PaidUnfulfilledKioskPaymentSession(KioskPaymentSession):
    """Proxy for Django admin: status=paid and no linked order."""

    class Meta:
        proxy = True
        verbose_name = 'Paid kiosk session (no order)'
        verbose_name_plural = 'Paid kiosk sessions (no order)'


class Floor(models.Model):
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='floors')
    name = models.CharField(max_length=100)
    display_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'floors'
        ordering = ['display_order', 'name']

    def __str__(self):
        return f'{self.name} @ {self.branch.name}'


class Table(models.Model):
    class Status(models.TextChoices):
        AVAILABLE = 'available', 'Available'
        RESERVED = 'reserved', 'Reserved'
        OCCUPIED = 'occupied', 'Occupied'
        CLEANING = 'cleaning', 'Cleaning'
        INACTIVE = 'inactive', 'Inactive'

    class Shape(models.TextChoices):
        SQUARE = 'square', 'Square'
        ROUND = 'round', 'Round'
        RECTANGLE = 'rectangle', 'Rectangle'

    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='tables')
    floor = models.ForeignKey(
        Floor,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='tables',
    )
    table_number = models.CharField(max_length=50)
    capacity = models.PositiveIntegerField()
    min_capacity = models.PositiveIntegerField(default=1)
    zone = models.CharField(max_length=100, blank=True, default='')
    shape = models.CharField(max_length=20, choices=Shape.choices, default=Shape.SQUARE)
    position_x = models.FloatField(null=True, blank=True)
    position_y = models.FloatField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.AVAILABLE,
    )
    qr_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    merge_group_id = models.UUIDField(null=True, blank=True, db_index=True)
    is_merge_primary = models.BooleanField(default=False)
    guest_count = models.PositiveIntegerField(default=0)
    assigned_waiter = models.ForeignKey(
        'RestaurantStaff',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_tables',
    )
    notes = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=True)
    version = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'tables'
        unique_together = ('branch', 'table_number')

    def __str__(self):
        return f'{self.table_number} @ {self.branch.name}'

    def save(self, *args, **kwargs):
        if not self.qr_token:
            self.qr_token = uuid.uuid4()
        super().save(*args, **kwargs)


class WalkInQueue(models.Model):
    class Status(models.TextChoices):
        WAITING = 'waiting', 'Waiting'
        CALLED = 'called', 'Called'
        SEATED = 'seated', 'Seated'
        CANCELLED = 'cancelled', 'Cancelled'
        NO_SHOW = 'no_show', 'No Show'

    branch = models.ForeignKey(
        Branch, on_delete=models.CASCADE, related_name='walkin_queue'
    )
    guest_name = models.CharField(max_length=100)
    guest_phone = models.CharField(max_length=20, blank=True, default='')
    party_size = models.PositiveIntegerField()
    queue_position = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.WAITING,
    )
    token = models.UUIDField(default=uuid.uuid4, unique=True, db_index=True, editable=False)
    notes = models.TextField(blank=True, default='')
    assigned_table = models.ForeignKey(
        Table,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='walkin_assignments',
    )
    estimated_wait = models.PositiveIntegerField(null=True, blank=True)
    joined_at = models.DateTimeField(auto_now_add=True)
    called_at = models.DateTimeField(null=True, blank=True)
    seated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'walkin_queue'
        ordering = ['queue_position', 'joined_at']
        indexes = [
            models.Index(fields=['branch', 'status', 'queue_position']),
        ]

    def __str__(self):
        return f'#{self.queue_position} {self.guest_name} ({self.status})'

    def save(self, *args, **kwargs):
        if not self.pk:
            from django.db.models import Max

            last = (
                WalkInQueue.objects.filter(
                    branch=self.branch,
                    status=self.Status.WAITING,
                ).aggregate(Max('queue_position'))['queue_position__max']
                or 0
            )
            self.queue_position = last + 1
        if not self.token:
            self.token = uuid.uuid4()
        super().save(*args, **kwargs)


class TimeSlot(models.Model):
    class DayOfWeek(models.IntegerChoices):
        MONDAY = 0, 'Monday'
        TUESDAY = 1, 'Tuesday'
        WEDNESDAY = 2, 'Wednesday'
        THURSDAY = 3, 'Thursday'
        FRIDAY = 4, 'Friday'
        SATURDAY = 5, 'Saturday'
        SUNDAY = 6, 'Sunday'

    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='time_slots')
    day_of_week = models.IntegerField(choices=DayOfWeek.choices)
    start_time = models.TimeField()
    end_time = models.TimeField()
    # When True, end_time is on the following calendar day (e.g. Mon 22:00 → Tue 02:00).
    closes_next_day = models.BooleanField(default=False)
    slot_duration_minutes = models.PositiveIntegerField(default=60)
    max_capacity = models.PositiveIntegerField(default=20)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'time_slots'
        ordering = ['day_of_week', 'start_time']

    def __str__(self):
        suffix = ' (+1 day)' if self.closes_next_day else ''
        return (
            f'{self.branch} — {self.get_day_of_week_display()} '
            f'{self.start_time}–{self.end_time}{suffix}'
        )


class Reservation(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        CONFIRMED = 'confirmed', 'Confirmed'
        REJECTED = 'rejected', 'Rejected'
        CANCELLED = 'cancelled', 'Cancelled'
        NO_SHOW = 'no_show', 'No Show'
        COMPLETED = 'completed', 'Completed'
        SEATED = 'seated', 'Seated'

    class Source(models.TextChoices):
        ONLINE = 'online', 'Online'
        WALK_IN = 'walk_in', 'Walk-In'
        PHONE = 'phone', 'Phone'
        STAFF = 'staff', 'Staff'

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reservations',
    )
    branch = models.ForeignKey(Branch, on_delete=models.CASCADE, related_name='reservations')
    table = models.ForeignKey(
        Table,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reservations',
    )
    reservation_number = models.CharField(max_length=20, unique=True)
    guest_name = models.CharField(max_length=100)
    guest_phone = models.CharField(max_length=20)
    guest_email = models.EmailField(blank=True, default='')
    party_size = models.PositiveIntegerField()
    reservation_date = models.DateField()
    reservation_time = models.TimeField()
    duration_minutes = models.PositiveIntegerField(default=60)
    special_requests = models.TextField(blank=True, default='')
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    source = models.CharField(
        max_length=20,
        choices=Source.choices,
        default=Source.ONLINE,
    )
    confirmation_code = models.CharField(max_length=10, blank=True, default='')
    rejection_reason = models.TextField(blank=True, default='')
    internal_notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    seated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'reservations'
        ordering = ['-reservation_date', '-reservation_time']

    def __str__(self):
        return f'{self.reservation_number} — {self.guest_name} @ {self.branch}'

    def save(self, *args, **kwargs):
        if not self.reservation_number:
            self.reservation_number = self._generate_reservation_number()
        if not self.confirmation_code:
            import secrets
            import string

            alphabet = string.ascii_uppercase + string.digits
            self.confirmation_code = ''.join(secrets.choice(alphabet) for _ in range(6))
        super().save(*args, **kwargs)

    @staticmethod
    def _generate_reservation_number():
        import random

        from django.utils import timezone

        year = timezone.now().year
        num = random.randint(10000, 99999)
        candidate = f'RB-{year}-{num}'
        while Reservation.objects.filter(reservation_number=candidate).exists():
            num = random.randint(10000, 99999)
            candidate = f'RB-{year}-{num}'
        return candidate

    @property
    def can_cancel(self):
        import datetime

        from django.utils import timezone

        if self.status not in (self.Status.PENDING, self.Status.CONFIRMED):
            return False
        reservation_dt = timezone.make_aware(
            datetime.datetime.combine(self.reservation_date, self.reservation_time)
        )
        return reservation_dt > timezone.now() + datetime.timedelta(hours=2)


class ReservationStatusAuditLog(models.Model):
    reservation = models.ForeignKey(
        Reservation,
        on_delete=models.CASCADE,
        related_name='status_audit_logs',
    )
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reservation_status_changes',
    )
    from_status = models.CharField(max_length=20, blank=True, default='')
    to_status = models.CharField(max_length=20)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'reservation_status_audit_logs'
        ordering = ['-created_at']


class RestaurantStaff(models.Model):
    class StaffRole(models.TextChoices):
        MANAGER = 'manager', 'Manager'
        STAFF = 'staff', 'Staff'
        KITCHEN = 'kitchen', 'Kitchen'
        POS_MANAGER = 'pos_manager', 'POS Manager'

    # Fallback when permissions JSON is empty/unset. Prefer the waiter preset
    # (orders + tables only) so unconfigured accounts are not treated as managers.
    DEFAULT_PERMISSIONS = {
        'orders': True,
        'menu': False,
        'tables': True,
        'reservations': False,
        'takeaway': False,
        'pos': False,
        'kds': False,
        'inventory': False,
    }

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='staff_profiles')
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name='staff_members')
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name='staff_members')
    role = models.CharField(max_length=20, choices=StaffRole.choices, default=StaffRole.STAFF)
    is_active = models.BooleanField(default=True)
    permissions = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_staff',
    )
    joined_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'restaurant_staff'

    def __str__(self):
        return f'{self.user.username} @ {self.restaurant.name}'

    def get_permissions(self):
        if not self.permissions:
            return dict(self.DEFAULT_PERMISSIONS)
        perms = {key: bool(self.permissions.get(key, False)) for key in self.DEFAULT_PERMISSIONS}
        # Staff created before inventory module may lack the key; infer from role presets.
        if 'inventory' not in self.permissions:
            if perms.get('pos'):
                perms['inventory'] = True
            elif perms.get('kds') and perms.get('menu') and not perms.get('tables'):
                perms['inventory'] = True
        return perms


class StaffPosPin(models.Model):
    """Per-staff, per-branch hashed PIN required after normal login to unlock POS."""

    staff_user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='pos_pins',
    )
    branch = models.ForeignKey(
        Branch,
        on_delete=models.CASCADE,
        related_name='staff_pos_pins',
    )
    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='staff_pos_pins',
    )
    pin_hash = models.CharField(max_length=128)
    set_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pos_pins_set',
    )
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'staff_pos_pins'
        constraints = [
            models.UniqueConstraint(
                fields=['staff_user', 'branch'],
                name='uniq_staff_pos_pin_user_branch',
            ),
        ]

    def __str__(self):
        return f'POS PIN user={self.staff_user_id} branch={self.branch_id}'


class StaffPosPinAuditLog(models.Model):
    class Action(models.TextChoices):
        SET = 'set', 'PIN set'
        RESET = 'reset', 'PIN reset'
        REVOKE = 'revoke', 'PIN revoked'
        VERIFY_SUCCESS = 'verify_success', 'PIN verified'
        VERIFY_FAILED = 'verify_failed', 'PIN verify failed'
        LOCKOUT = 'lockout', 'PIN lockout triggered'
        LOGOUT_CONFIRMED = 'logout_confirmed', 'POS logout confirmed with PIN'

    action = models.CharField(max_length=32, choices=Action.choices)
    staff_user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='pos_pin_audit_events',
    )
    branch = models.ForeignKey(
        Branch,
        on_delete=models.CASCADE,
        related_name='pos_pin_audit_events',
    )
    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name='pos_pin_audit_events',
    )
    actor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pos_pin_actions_performed',
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'staff_pos_pin_audit_logs'
        ordering = ['-created_at']


class OTP(models.Model):
    email = models.CharField(max_length=254)
    otp = models.CharField(max_length=6)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    is_used = models.BooleanField(default=False)

    class Meta:
        db_table = 'otps'

    def __str__(self):
        return self.email


class CustomerProfile(models.Model):
    class LoyaltyTier(models.TextChoices):
        BRONZE = 'bronze', 'Bronze Member'
        SILVER = 'silver', 'Silver Member'
        GOLD = 'gold', 'Gold Member'
        PLATINUM = 'platinum', 'Platinum Member'

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='customer_profile')
    loyalty_points = models.PositiveIntegerField(default=0)
    lifetime_points_earned = models.PositiveIntegerField(default=0)
    date_of_birth = models.DateField(null=True, blank=True)
    preferred_city = models.CharField(max_length=100, blank=True, default='')
    cuisine_preferences = models.JSONField(default=list)
    profile_photo = models.ImageField(
        upload_to=customer_profile_photo_upload_to,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'customer_profiles'

    @property
    def loyalty_tier(self):
        from rb.loyalty_services import resolve_tier_for_lifetime_points

        config = resolve_tier_for_lifetime_points(self.lifetime_points_earned)
        if config is None:
            return self.LoyaltyTier.BRONZE
        tier_map = {
            'bronze': self.LoyaltyTier.BRONZE,
            'silver': self.LoyaltyTier.SILVER,
            'gold': self.LoyaltyTier.GOLD,
            'platinum': self.LoyaltyTier.PLATINUM,
        }
        return tier_map.get(config.tier, self.LoyaltyTier.BRONZE)

    def __str__(self):
        return f'{self.user.username} profile'


class CustomerAddress(models.Model):
    ADDRESS_TYPES = [
        ('home', 'Home'),
        ('work', 'Work'),
        ('other', 'Other'),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='addresses')
    label = models.CharField(max_length=10, choices=ADDRESS_TYPES, default='home')
    nickname = models.CharField(
        max_length=50,
        blank=True,
        default='',
        help_text='Custom name for "Other" addresses (e.g. Mom\'s House).',
    )
    house_no = models.CharField(max_length=100)
    floor = models.CharField(max_length=50, blank=True, default='')
    building = models.CharField(max_length=200, blank=True, default='')
    landmark = models.CharField(max_length=200, blank=True, default='')
    area = models.CharField(max_length=200)
    city = models.CharField(max_length=100)
    state = models.CharField(max_length=100)
    pincode = models.CharField(max_length=6)
    latitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    longitude = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'customer_addresses'
        ordering = ['-is_default', '-created_at']

    def save(self, *args, **kwargs):
        if self.is_default:
            CustomerAddress.objects.filter(
                user=self.user, is_default=True,
            ).exclude(pk=self.pk).update(is_default=False)
        super().save(*args, **kwargs)

    @property
    def full_address(self):
        parts = filter(None, [
            self.house_no,
            self.floor,
            self.building,
            self.landmark,
            self.area,
            self.city,
            f'{self.state} - {self.pincode}',
        ])
        return ', '.join(parts)

    def __str__(self):
        return f'{self.label} ({self.user.username})'


class RestaurantDraft(models.Model):
    owner = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='drafts',
    )
    data = models.JSONField(default=dict)
    restaurant_name = models.CharField(max_length=200, blank=True, default='')
    current_step = models.IntegerField(default=1)
    completed_steps = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'restaurant_drafts'

    def __str__(self):
        return self.restaurant_name or f'Draft {self.pk}'


class Notification(models.Model):
    class NotificationType(models.TextChoices):
        APPLICATION_APPROVED = 'application_approved', 'Application Approved'
        APPLICATION_REJECTED = 'application_rejected', 'Application Rejected'
        NEW_RESTAURANT_APPLICATION = 'new_restaurant_application', 'New Restaurant Application'
        NEW_DELIVERY_AGENT_APPLICATION = 'new_delivery_agent_application', 'New Delivery Agent Application'
        NEW_ORDER = 'new_order', 'New Order'
        RESERVATION_CREATED = 'reservation_created', 'Reservation Created'
        RESERVATION_UPDATE = 'reservation_update', 'Reservation Update'
        LOYALTY_POINTS_EXPIRING = 'loyalty_points_expiring', 'Loyalty Points Expiring'
        LOYALTY_POINTS_EARNED = 'loyalty_points_earned', 'Loyalty Points Earned'
        LOYALTY_TIER_UPGRADED = 'loyalty_tier_upgraded', 'Loyalty Tier Upgraded'
        LOYALTY_POINTS_REDEEMED = 'loyalty_points_redeemed', 'Loyalty Points Redeemed'
        LOYALTY_ADMIN_ADJUSTMENT = 'loyalty_admin_adjustment', 'Loyalty Admin Adjustment'
        LOYALTY_BIRTHDAY_BONUS = 'loyalty_birthday_bonus', 'Loyalty Birthday Bonus'
        SAAS_TRIAL_REMINDER = 'saas_trial_reminder', 'SaaS Trial Reminder'
        WAITER_CALLED = 'waiter_called', 'Waiter Called'
        ORDER_CANCELLED = 'order_cancelled', 'Order Cancelled'
        ORDER_REJECTED = 'order_rejected', 'Order Rejected'
        NEW_CATEGORY_REQUEST = 'new_category_request', 'New Category Request'
        CATEGORY_REQUEST_APPROVED = 'category_request_approved', 'Category Request Approved'
        CATEGORY_REQUEST_REJECTED = 'category_request_rejected', 'Category Request Rejected'

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    type = models.CharField(max_length=40, choices=NotificationType.choices)
    title = models.CharField(max_length=200)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    redirect_url = models.CharField(max_length=500, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notifications'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.type} → {self.user.username}'


class FoodCategory(models.Model):
    name = models.CharField(max_length=100, unique=True)
    image = models.ImageField(upload_to='food_categories/', blank=True, null=True)
    is_disabled = models.BooleanField(default=False)
    default_tax_category = models.ForeignKey(
        'rb.TaxCategory',
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name='food_categories',
        help_text='Default tax category applied to new menu items in this platform category.',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'food_categories'
        ordering = ['name']

    def __str__(self):
        return self.name


class CategoryRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        APPROVED = 'approved', 'Approved'
        REJECTED = 'rejected', 'Rejected'

    requested_name = models.CharField(max_length=100)
    requested_hsn = models.CharField(max_length=20, blank=True, default='')
    restaurant = models.ForeignKey(
        'rb.Restaurant',
        on_delete=models.CASCADE,
        related_name='category_requests',
    )
    branch = models.ForeignKey(
        'rb.Branch',
        on_delete=models.CASCADE,
        related_name='category_requests',
    )
    requested_by = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='category_requests_submitted',
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    admin_note = models.TextField(blank=True, default='')
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='category_requests_reviewed',
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    resulting_food_category = models.ForeignKey(
        FoodCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='source_requests',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'category_requests'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.requested_name} ({self.status}) — {self.branch_id}'


class CatalogRestaurant(models.Model):
    name = models.CharField(max_length=200)
    location = models.CharField(max_length=255)
    rating = models.DecimalField(max_digits=3, decimal_places=1, default=4.0)
    image = models.ImageField(upload_to='catalog_restaurants/', blank=True, null=True)
    categories = models.JSONField(default=list)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'catalog_restaurants'
        ordering = ['name']

    def __str__(self):
        return self.name


class FoodItem(models.Model):
    restaurant = models.ForeignKey(
        CatalogRestaurant,
        on_delete=models.CASCADE,
        related_name='food_items',
    )
    name = models.CharField(max_length=200)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    image = models.ImageField(upload_to='food_items/', blank=True, null=True)
    category = models.CharField(max_length=100)
    tax_category = models.ForeignKey(
        'rb.TaxCategory',
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name='food_items',
        help_text='Optional item-level tax override; null uses category then platform default.',
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'food_items'
        ordering = ['name']

    def __str__(self):
        return self.name


# Order models imported here to keep them in the rb app namespace
from rb.order_models import (  # noqa: E402, F401
    Cart,
    CartItem,
    Order,
    OrderItem,
    OrderNumberSequence,
    OrderStatusLog,
    TakeawaySettings,
    DriveThroughSettings,
    CustomerVehicle,
    RestaurantFavorite,
    DriveThroughQueue,
    KitchenPrepBatch,
    CustomerCheckoutPaymentSession,
    PaidUnfulfilledCheckoutSession,
    PaidCancelledOrRejectedOrder,
)

from rb.delivery_earnings_models import (  # noqa: E402, F401
    AgentMilestoneAchievement,
    AgentPayout,
    DeliveryAgentEarning,
    DeliveryPricingConfig,
    DeliveryPricingConfigLog,
    DeliveryTip,
    MilestoneRule,
    PeakHourRule,
    SpecialBonus,

)

from rb.offer_models import Offer, OfferRedemption  # noqa: E402, F401
from rb.loyalty_models import (  # noqa: E402, F401
    LoyaltyAdjustmentLog,
    LoyaltyCampaign,
    LoyaltyExpiryConfig,
    LoyaltyProgramConfig,
    LoyaltyRedemptionConfig,
    LoyaltySettingsAuditLog,
    LoyaltyTierConfig,
    LoyaltyTransaction,
)
from rb.platform_models import (  # noqa: E402, F401
    PlatformBanner,
    PlatformOffer,
    PlatformSettings,
    SupportTicket,
    TicketMessage,
)
from rb.device_provisioning_models import (  # noqa: E402, F401
    BillingAdjustmentLog,
    BranchDeviceAllocation,
    SuperadminPricingConfig,
)
from rb.saas_billing_models import (  # noqa: E402, F401
    AddonModule,
    BranchAddonSubscription,
    Invoice,
    InvoiceLineItem,
    PendingAddonProration,
    PendingBillingAdjustment,
    PricingOffer,
    RedeemedOffer,
    RestaurantSubscription,
    SaaSBillingConfig,
    SubscriptionPlan,
)
from rb.tax_models import (  # noqa: E402, F401
    BranchInvoiceSequence,
    CancelledInvoiceNumber,
    OrderFeeTaxLine,
    TaxCategory,
    TaxCategoryAuditLog,
    TaxCategoryVersion,
)
