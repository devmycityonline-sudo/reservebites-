from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils.text import slugify


class Permission(models.Model):
    name = models.CharField(max_length=100)
    codename = models.CharField(max_length=100, unique=True)
    description = models.TextField(null=True, blank=True)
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
            self.Role.RESTAURANT_OWNER: 'Restaurant',
            self.Role.RESTAURANT_STAFF: 'Restaurant',
            self.Role.KITCHEN_STAFF: 'Restaurant',
            self.Role.DELIVERY_AGENT: 'Delivery',
            self.Role.CUSTOMER: None,
        }
        return mapping.get(self.role)

    def __str__(self):
        return self.username


class Restaurant(models.Model):
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='owned_restaurants')
    description = models.TextField(blank=True, null=True)
    logo = models.URLField(blank=True, null=True)
    banner = models.URLField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'restaurants'

    def save(self, *args, **kwargs):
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
    city = models.CharField(max_length=100, blank=True, default='')
    state = models.CharField(max_length=100, blank=True, default='')
    pincode = models.CharField(max_length=10, blank=True, default='')
    phone = models.CharField(max_length=20, blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'branches'

    def __str__(self):
        return self.name


class RestaurantStaff(models.Model):
    class StaffRole(models.TextChoices):
        MANAGER = 'manager', 'Manager'
        STAFF = 'staff', 'Staff'
        KITCHEN = 'kitchen', 'Kitchen'

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='staff_profiles')
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE, related_name='staff_members')
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name='staff_members')
    role = models.CharField(max_length=20, choices=StaffRole.choices, default=StaffRole.STAFF)
    is_active = models.BooleanField(default=True)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'restaurant_staff'

    def __str__(self):
        return f'{self.user.username} @ {self.restaurant.name}'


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
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'customer_profiles'

    @property
    def loyalty_tier(self):
        points = self.loyalty_points
        if points >= 5000:
            return self.LoyaltyTier.PLATINUM
        if points >= 2000:
            return self.LoyaltyTier.GOLD
        if points >= 1000:
            return self.LoyaltyTier.SILVER
        return self.LoyaltyTier.BRONZE

    def __str__(self):
        return f'{self.user.username} profile'


class CustomerAddress(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='addresses')
    label = models.CharField(max_length=50)
    address_line = models.TextField()
    city = models.CharField(max_length=100, blank=True, default='')
    state = models.CharField(max_length=100, blank=True, default='')
    pincode = models.CharField(max_length=10, blank=True, default='')
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'customer_addresses'
        ordering = ['-is_default', '-created_at']

    def save(self, *args, **kwargs):
        if self.is_default:
            CustomerAddress.objects.filter(user=self.user, is_default=True).exclude(pk=self.pk).update(
                is_default=False,
            )
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.label} ({self.user.username})'
