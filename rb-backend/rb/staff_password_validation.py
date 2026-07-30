"""Shared staff password strength rules (create + reset)."""

from __future__ import annotations

import re

from rest_framework import serializers


def validate_staff_password_strength(value: str) -> str:
    if len(value) < 8:
        raise serializers.ValidationError('Password must be at least 8 characters.')
    if not re.search(r'[A-Z]', value):
        raise serializers.ValidationError('Password must contain at least one uppercase letter.')
    if not re.search(r'[a-z]', value):
        raise serializers.ValidationError('Password must contain at least one lowercase letter.')
    if not re.search(r'\d', value):
        raise serializers.ValidationError('Password must contain at least one number.')
    if not re.search(r'[^A-Za-z0-9]', value):
        raise serializers.ValidationError('Password must contain at least one special character.')
    return value
