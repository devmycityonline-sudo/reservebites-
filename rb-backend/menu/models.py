from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.text import slugify


def unique_slug_for_branch(model_cls, branch_id, name, pk=None):
    base_slug = slugify(name) or 'item'
    slug = base_slug
    counter = 1
    while model_cls.objects.filter(branch_id=branch_id, slug=slug).exclude(pk=pk).exists():
        slug = f'{base_slug}-{counter}'
        counter += 1
    return slug


class MenuCategory(models.Model):
    branch = models.ForeignKey('rb.Branch', on_delete=models.CASCADE, related_name='menu_categories')
    food_category = models.ForeignKey(
        'rb.FoodCategory',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='branch_menu_categories',
    )
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170)
    description = models.TextField(blank=True, default='')
    image = models.URLField(blank=True, default='')
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    is_disabled_by_admin = models.BooleanField(default=False)
    disabled_reason = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'menu_categories'
        ordering = ['sort_order', 'name']
        unique_together = ('branch', 'slug')
        constraints = [
            models.UniqueConstraint(
                fields=['branch', 'food_category'],
                name='unique_branch_food_category',
            ),
        ]

    def save(self, *args, **kwargs):
        if self.food_category_id:
            self.name = self.food_category.name
        if self.name and self.branch_id:
            self.slug = unique_slug_for_branch(MenuCategory, self.branch_id, self.name, self.pk)
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.name} ({self.branch_id})'


class MenuItem(models.Model):
    class FoodType(models.TextChoices):
        VEG = 'veg', 'Veg'
        NON_VEG = 'non_veg', 'Non Veg'
        EGG = 'egg', 'Egg'
        JAIN = 'jain', 'Jain'
        VEGAN = 'vegan', 'Vegan'

    class ItemType(models.TextChoices):
        STANDARD = 'standard', 'Standard'
        COMBO = 'combo', 'Combo'

    category = models.ForeignKey(MenuCategory, on_delete=models.CASCADE, related_name='items')
    branch = models.ForeignKey('rb.Branch', on_delete=models.CASCADE, related_name='menu_items')
    tax_category = models.ForeignKey(
        'rb.TaxCategory',
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name='menu_items',
    )
    tax_category_locked = models.BooleanField(
        default=True,
        help_text='When true, restaurant owners cannot change the tax category (platform-managed).',
    )
    name = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220)
    description = models.TextField(blank=True, default='')
    image = models.URLField(blank=True, default='')
    food_type = models.CharField(max_length=20, choices=FoodType.choices, default=FoodType.VEG)
    item_type = models.CharField(
        max_length=20,
        choices=ItemType.choices,
        default=ItemType.STANDARD,
    )
    base_price = models.DecimalField(max_digits=8, decimal_places=2)
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    is_available = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    prep_time_minutes = models.PositiveIntegerField(null=True, blank=True)
    calories = models.PositiveIntegerField(null=True, blank=True)
    tags = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'menu_items'
        ordering = ['sort_order', 'name']
        unique_together = ('branch', 'slug')

    @property
    def discounted_price(self):
        if self.discount_percent:
            return self.base_price * (Decimal('1') - (self.discount_percent / Decimal('100')))
        return self.base_price

    @property
    def is_veg(self):
        return self.food_type in (self.FoodType.VEG, self.FoodType.JAIN, self.FoodType.VEGAN)

    def save(self, *args, **kwargs):
        if self.category_id and self.branch_id and self.category.branch_id != self.branch_id:
            raise ValidationError('Menu item category must belong to the same branch as the item.')
        if self.name and self.branch_id:
            self.slug = unique_slug_for_branch(MenuItem, self.branch_id, self.name, self.pk)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class MenuItemVariant(models.Model):
    item = models.ForeignKey(MenuItem, on_delete=models.CASCADE, related_name='variants')
    name = models.CharField(max_length=100)
    price = models.DecimalField(max_digits=8, decimal_places=2)
    tax_category = models.ForeignKey(
        'rb.TaxCategory',
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name='menu_item_variants',
        help_text='Null = inherit parent menu item tax category.',
    )
    tax_category_locked = models.BooleanField(default=True)
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'menu_item_variants'
        ordering = ['sort_order', 'name']

    def clean(self):
        super().clean()
        parent = self.item if self.item_id else None
        if parent is None:
            return
        # When parent item is locked, variant cannot set its own tax category
        if parent.tax_category_locked and self.tax_category_id is not None:
            raise ValidationError(
                {
                    'tax_category': (
                        'Parent menu item tax category is locked; '
                        'variant must inherit (leave tax_category empty).'
                    )
                }
            )

    def save(self, *args, **kwargs):
        parent = None
        if self.item_id:
            parent = MenuItem.objects.filter(pk=self.item_id).only('tax_category_locked').first()
        if parent and parent.tax_category_locked:
            # Force inherit when parent is locked — never silently keep a divergent override
            if self.tax_category_id is not None:
                raise ValidationError(
                    {
                        'tax_category': (
                            'Parent menu item tax category is locked; '
                            'variant must inherit (leave tax_category empty).'
                        )
                    }
                )
            self.tax_category_locked = True
        super().save(*args, **kwargs)
        if self.is_default:
            MenuItemVariant.objects.filter(item=self.item).exclude(pk=self.pk).update(is_default=False)

    def __str__(self):
        return f'{self.item.name} — {self.name}'


class AddOnGroup(models.Model):
    item = models.ForeignKey(MenuItem, on_delete=models.CASCADE, related_name='addon_groups')
    name = models.CharField(max_length=150)
    is_required = models.BooleanField(default=False)
    min_select = models.PositiveIntegerField(default=0)
    max_select = models.PositiveIntegerField(default=1)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'addon_groups'
        ordering = ['sort_order', 'name']

    def __str__(self):
        return f'{self.item.name} — {self.name}'


class MenuComboComponent(models.Model):
    combo_item = models.ForeignKey(
        MenuItem,
        on_delete=models.CASCADE,
        related_name='combo_components',
    )
    component_item = models.ForeignKey(
        MenuItem,
        on_delete=models.CASCADE,
        related_name='included_in_combos',
    )
    quantity = models.PositiveIntegerField(default=1)
    variant = models.ForeignKey(
        MenuItemVariant,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='combo_component_links',
    )
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'menu_combo_components'
        ordering = ['sort_order', 'id']

    def clean(self):
        if self.combo_item_id and self.combo_item.item_type != MenuItem.ItemType.COMBO:
            raise ValidationError('combo_item must be a combo menu item.')
        if self.component_item_id and self.component_item.item_type != MenuItem.ItemType.STANDARD:
            raise ValidationError('component_item must be a standard menu item.')
        if self.combo_item_id and self.component_item_id and self.combo_item_id == self.component_item_id:
            raise ValidationError('A combo cannot include itself.')
        if self.combo_item_id and self.component_item_id:
            if self.combo_item.branch_id != self.component_item.branch_id:
                raise ValidationError('Combo components must belong to the same branch as the combo.')
        if self.variant_id and self.variant.item_id != self.component_item_id:
            raise ValidationError('Variant must belong to the component menu item.')

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.combo_item.name} → {self.component_item.name} x{self.quantity}'


class AddOnOption(models.Model):
    group = models.ForeignKey(AddOnGroup, on_delete=models.CASCADE, related_name='options')
    name = models.CharField(max_length=150)
    price = models.DecimalField(max_digits=7, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'addon_options'
        ordering = ['sort_order', 'name']

    def __str__(self):
        return self.name


class MasterFoodItem(models.Model):
    name = models.CharField(max_length=200, db_index=True)
    category = models.ForeignKey(
        'rb.FoodCategory',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='master_food_items',
    )
    food_type = models.CharField(
        max_length=20,
        choices=MenuItem.FoodType.choices,
        default=MenuItem.FoodType.VEG,
    )
    image = models.ImageField(upload_to='master_food_items/', blank=True, null=True)
    image_url = models.TextField(blank=True, default='')
    photos = models.JSONField(default=list, blank=True)
    description = models.TextField(blank=True, default='')
    tags = models.JSONField(default=list, blank=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        'rb.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_master_food_items',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'master_food_items'
        ordering = ['name']

    def __str__(self):
        return f'{self.name} ({self.get_food_type_display()})'

