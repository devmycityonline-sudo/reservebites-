"""API login helpers for presentation screenshot capture."""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

import requests

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "rb-backend"
CREDENTIALS_PATH = Path(__file__).resolve().parent / "credentials.json"


def load_credentials() -> dict:
    if not CREDENTIALS_PATH.exists():
        return {}
    with CREDENTIALS_PATH.open(encoding="utf-8") as fh:
        return json.load(fh)


def _api_base(creds: dict) -> str:
    return (creds.get("api_base") or "http://localhost:8000/api").rstrip("/")


def fetch_delivery_otp_from_db(email: str) -> str | None:
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "rb_backend.settings")
    try:
        import django

        django.setup()
        from django.utils import timezone
        from rb.order_models import DeliveryAgent

        agent = DeliveryAgent.objects.filter(email__iexact=email.strip()).first()
        if not agent or not agent.otp:
            return None
        if agent.otp_expiry and agent.otp_expiry < timezone.now():
            return None
        return agent.otp
    except Exception as exc:
        print(f"  Delivery OTP lookup failed for {email}: {exc}")
        return None


def fetch_otp_from_db(email: str) -> str | None:
    """Read latest unused OTP from local Django DB (dev only)."""
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "rb_backend.settings")
    try:
        import django

        django.setup()
        from django.utils import timezone
        from rb.models import OTP

        record = (
            OTP.objects.filter(email__iexact=email.strip(), is_used=False, expires_at__gt=timezone.now())
            .order_by("-created_at")
            .first()
        )
        return record.otp if record else None
    except Exception as exc:
        print(f"  DB OTP lookup failed for {email}: {exc}")
        return None


def _resolve_otp(email: str, otp: str | None, use_db: bool) -> str | None:
    if otp and str(otp).strip():
        return str(otp).strip()
    if use_db:
        return fetch_otp_from_db(email)
    return None


def _post_json(url: str, payload: dict, timeout: int = 60) -> dict:
    response = requests.post(url, json=payload, timeout=timeout)
    response.raise_for_status()
    data = response.json()
    if isinstance(data, dict) and data.get("success") is False:
        raise RuntimeError(data.get("error") or data.get("detail") or "API error")
    return data


def login_with_email_otp(
    *,
    api_base: str,
    send_path: str,
    verify_path: str,
    email: str,
    otp: str | None = None,
    use_db_otp: bool = True,
    send_payload: dict | None = None,
    verify_payload: dict | None = None,
) -> dict:
    send_body = send_payload or {"email": email.strip().lower()}
    _post_json(f"{api_base}{send_path}", send_body)

    code = _resolve_otp(email, otp, use_db_otp)
    if not code:
        raise RuntimeError(f"No OTP for {email}. Add otp in credentials.json or enable use_db_otp.")

    verify_body = verify_payload or {"email": email.strip().lower(), "otp": code}
    data = _post_json(f"{api_base}{verify_path}", verify_body)
    if "data" in data and isinstance(data["data"], dict) and "access" in data["data"]:
        return data["data"]
    return data


def login_admin(creds: dict) -> dict[str, Any]:
    module = creds.get("modules", {}).get("admin", {})
    email = module.get("email", "").strip()
    if not email:
        raise RuntimeError("admin email missing in credentials.json")
    data = login_with_email_otp(
        api_base=_api_base(creds),
        send_path="/auth/admin/send-otp/",
        verify_path="/auth/login/admin/",
        email=email,
        otp=module.get("otp"),
        use_db_otp=creds.get("use_db_otp", True),
    )
    return {"portal": "admin", "access": data["access"], "refresh": data["refresh"], "user": data["user"]}


def login_owner(creds: dict) -> dict[str, Any]:
    module = creds.get("modules", {}).get("owner", {})
    email = module.get("email", "").strip()
    if not email:
        raise RuntimeError("owner email missing in credentials.json")
    data = login_with_email_otp(
        api_base=_api_base(creds),
        send_path="/auth/owner/send-otp/",
        verify_path="/auth/login/restaurant/",
        email=email,
        otp=module.get("otp"),
        use_db_otp=creds.get("use_db_otp", True),
    )
    session = {"portal": "owner", "access": data["access"], "refresh": data["refresh"], "user": data["user"]}
    user = data.get("user") or {}
    restaurant = user.get("restaurant") or {}
    branch = user.get("branch") or {}
    branches = user.get("branches") or []
    if restaurant.get("id"):
        session["owner_restaurant_id"] = restaurant["id"]
        branch_id = branch.get("id") or (branches[0]["id"] if len(branches) == 1 else None)
        if branch_id:
            session["owner_branch_id"] = branch_id
    return session


def login_customer(creds: dict) -> dict[str, Any]:
    module = creds.get("modules", {}).get("customer", {})
    email = module.get("email", "").strip()
    if not email:
        raise RuntimeError("customer email missing in credentials.json")
    data = login_with_email_otp(
        api_base=_api_base(creds),
        send_path="/auth/customer/send-otp/",
        verify_path="/auth/customer/verify-otp/",
        email=email,
        otp=module.get("otp"),
        use_db_otp=creds.get("use_db_otp", True),
    )
    return {"portal": "customer", "access": data["access"], "refresh": data["refresh"], "user": data["user"]}


def login_delivery(creds: dict) -> dict[str, Any]:
    module = creds.get("modules", {}).get("delivery", {})
    email = module.get("email", "").strip()
    if not email:
        raise RuntimeError("delivery email missing in credentials.json")
    api_base = _api_base(creds)
    _post_json(f"{api_base}/delivery-agent/send-otp/", {"email": email.strip().lower()})
    code = _resolve_otp(email, module.get("otp"), creds.get("use_db_otp", True))
    if not code and creds.get("use_db_otp", True):
        code = fetch_delivery_otp_from_db(email)
    if not code:
        raise RuntimeError(f"No OTP for delivery agent {email}")
    data = _post_json(
        f"{api_base}/delivery-agent/verify-otp/",
        {"email": email.strip().lower(), "otp": code},
    )
    return {"portal": "delivery", "access": data["access"], "refresh": data["refresh"], "user": data["user"]}


def login_staff(creds: dict) -> dict[str, Any]:
    module = creds.get("modules", {}).get("staff", {})
    username = module.get("username", "").strip()
    password = module.get("password", "").strip()
    if not username or not password:
        raise RuntimeError("staff username/password missing in credentials.json")
    payload = {"username": username, "password": password}
    if module.get("restaurant_slug"):
        payload["restaurant_slug"] = module["restaurant_slug"]
    if module.get("branch_code"):
        payload["branch_code"] = module["branch_code"]
    data = _post_json(f"{_api_base(creds)}/auth/login/staff/", payload)
    if "data" in data:
        data = data["data"]
    return {"portal": "staff", **data}


def build_local_storage_script(session: dict) -> str:
    """JavaScript to seed localStorage for a portal session."""
    portal = session["portal"]
    lines = ["(() => {"]

    if portal == "admin":
        user = json.dumps(session["user"])
        lines += [
            f"localStorage.setItem('rb_admin_access', {json.dumps(session['access'])});",
            f"localStorage.setItem('rb_admin_refresh', {json.dumps(session['refresh'])});",
            f"localStorage.setItem('rb_admin_user', {json.dumps(user)});",
        ]
    elif portal == "owner":
        user = json.dumps(session["user"])
        lines += [
            f"localStorage.setItem('rb_access', {json.dumps(session['access'])});",
            f"localStorage.setItem('rb_refresh', {json.dumps(session['refresh'])});",
            f"localStorage.setItem('rb_user', {json.dumps(user)});",
        ]
        if session.get("owner_restaurant_id"):
            lines.append(
                f"localStorage.setItem('rb_owner_active_restaurant_id', {json.dumps(str(session['owner_restaurant_id']))});"
            )
        if session.get("owner_branch_id"):
            lines.append(
                f"localStorage.setItem('rb_owner_active_branch_id', {json.dumps(str(session['owner_branch_id']))});"
            )
    elif portal == "customer":
        user = json.dumps(session["user"])
        lines += [
            f"localStorage.setItem('rb_customer_access', {json.dumps(session['access'])});",
            f"localStorage.setItem('rb_customer_refresh', {json.dumps(session['refresh'])});",
            f"localStorage.setItem('rb_customer_user', {json.dumps(user)});",
        ]
    elif portal == "delivery":
        user = json.dumps(session["user"])
        lines += [
            f"localStorage.setItem('rb_delivery_access', {json.dumps(session['access'])});",
            f"localStorage.setItem('rb_delivery_refresh', {json.dumps(session['refresh'])});",
            f"localStorage.setItem('rb_delivery_user', {json.dumps(user)});",
        ]
    elif portal == "kiosk":
        branch = session.get("branch") or {}
        restaurant = session.get("restaurant") or {}
        kiosk = session.get("kiosk") or {}
        lines += [
            f"localStorage.setItem('rb_kiosk_token', {json.dumps(session['kiosk_token'])});",
            f"localStorage.setItem('rb_kiosk_branch_id', {json.dumps(str(branch.get('id', '')))});",
            f"localStorage.setItem('rb_kiosk_restaurant_slug', {json.dumps(restaurant.get('slug', ''))});",
            f"localStorage.setItem('rb_kiosk_restaurant_name', {json.dumps(restaurant.get('name', ''))});",
            f"localStorage.setItem('rb_kiosk_name', {json.dumps(kiosk.get('name', ''))});",
        ]
    elif portal == "staff":
        perms = json.dumps(session.get("permissions") or {})
        lines += [
            f"localStorage.setItem('staff_access', {json.dumps(session['access'])});",
            f"localStorage.setItem('staff_refresh', {json.dumps(session['refresh'])});",
            f"localStorage.setItem('staff_permissions', {json.dumps(perms)});",
            f"localStorage.setItem('staff_id', {json.dumps(str(session.get('staff_id', '')))});",
            f"localStorage.setItem('staff_user_id', {json.dumps(str(session.get('user_id', '')))});",
            f"localStorage.setItem('staff_restaurant_id', {json.dumps(str(session.get('restaurant_id', '')))});",
            f"localStorage.setItem('staff_restaurant_name', {json.dumps(session.get('restaurant_name', ''))});",
            f"localStorage.setItem('staff_restaurant_logo', {json.dumps(session.get('restaurant_logo') or '')});",
            f"localStorage.setItem('staff_restaurant_slug', {json.dumps(session.get('restaurant_slug', ''))});",
            f"localStorage.setItem('staff_branch_id', {json.dumps(str(session.get('branch_id') or ''))});",
            f"localStorage.setItem('staff_branch_name', {json.dumps(session.get('branch_name') or '')});",
            f"localStorage.setItem('staff_branch_code', {json.dumps(session.get('branch_code') or '')});",
            f"localStorage.setItem('staff_branch_address', {json.dumps(session.get('branch_address') or '')});",
            f"localStorage.setItem('staff_has_all_branches', {json.dumps('1' if session.get('has_all_branches') else '0')});",
            f"localStorage.setItem('staff_name', {json.dumps(session.get('name', ''))});",
            f"localStorage.setItem('staff_username', {json.dumps(session.get('username', ''))});",
        ]

    lines.append("})();")
    return "\n".join(lines)


def login_kiosk(creds: dict) -> dict[str, Any]:
    module = creds.get("modules", {}).get("kiosk", {})
    pin = str(module.get("pin") or creds.get("kiosk_pin") or "151289").strip()
    if len(pin) != 6 or not pin.isdigit():
        raise RuntimeError("kiosk pin must be a 6-digit code in credentials.json")
    payload: dict[str, Any] = {"pin": pin}
    if module.get("branch_id"):
        payload["branch_id"] = int(module["branch_id"])
    data = _post_json(f"{_api_base(creds)}/kiosk/activate/", payload)
    inner = data.get("data", data)
    return {"portal": "kiosk", **inner}


LOGIN_HANDLERS = {
    "admin": login_admin,
    "owner": login_owner,
    "customer": login_customer,
    "delivery": login_delivery,
    "staff": login_staff,
    "kiosk": login_kiosk,
}
