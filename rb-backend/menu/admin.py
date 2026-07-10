from django.contrib import admin

from menu.models import AddOnGroup, AddOnOption, MenuCategory, MenuComboComponent, MenuItem, MenuItemVariant

admin.site.register(MenuCategory)
admin.site.register(MenuItem)
admin.site.register(MenuItemVariant)
admin.site.register(MenuComboComponent)
admin.site.register(AddOnGroup)
admin.site.register(AddOnOption)
