from django.contrib import admin

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuItem, MenuItemVariant

admin.site.register(MenuCategory)
admin.site.register(MenuItem)
admin.site.register(MenuItemVariant)
admin.site.register(AddOnGroup)
admin.site.register(AddOnOption)
