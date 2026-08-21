"""Display/canonical fixes for common menu item name typos (does not mutate DB)."""

# Keys are lowercased typo forms; values are canonical customer-facing names.
KNOWN_MENU_NAME_DISPLAY_FIXES: dict[str, str] = {
    'margrita': 'Margherita Pizza',
    'marghrita': 'Margherita Pizza',
    'margarita': 'Margherita Pizza',
}


def canonical_menu_item_display_name(name: str) -> str:
    stripped = (name or '').strip()
    if not stripped:
        return stripped
    return KNOWN_MENU_NAME_DISPLAY_FIXES.get(stripped.lower(), stripped)
