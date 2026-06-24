from django.utils import timezone

from rb.order_models import DeliveryAgent, DeliveryAgentProfile


def _map_vehicle_type(raw: str) -> str:
    key = (raw or '').strip().lower()
    choices = {c.value for c in DeliveryAgentProfile.VehicleType}
    if key in choices:
        return key
    if key == 'bike':
        return DeliveryAgentProfile.VehicleType.BIKE
    return DeliveryAgentProfile.VehicleType.BIKE


def _map_availability(raw: str) -> str:
    key = (raw or '').strip().lower()
    if key in ('part_time', 'weekend'):
        return DeliveryAgentProfile.AvailabilityType.PART_TIME
    return DeliveryAgentProfile.AvailabilityType.FULL_TIME


def _map_approval_status(agent: DeliveryAgent) -> str:
    return {
        DeliveryAgent.Status.PENDING: DeliveryAgentProfile.ApprovalStatus.PENDING,
        DeliveryAgent.Status.APPROVED: DeliveryAgentProfile.ApprovalStatus.APPROVED,
        DeliveryAgent.Status.REJECTED: DeliveryAgentProfile.ApprovalStatus.REJECTED,
    }[agent.status]


def _assign_file(target, field_name, source, source_field_name=None):
    source_field_name = source_field_name or field_name
    file_field = getattr(source, source_field_name, None)
    if file_field:
        setattr(target, field_name, file_field)


def sync_delivery_agent_profile(agent: DeliveryAgent) -> DeliveryAgentProfile | None:
    if not agent.user_id:
        return None

    user = agent.user
    profile, _created = DeliveryAgentProfile.objects.get_or_create(
        user=user,
        defaults={'submitted_at': agent.created_at or timezone.now()},
    )

    profile.date_of_birth = agent.date_of_birth
    profile.aadhar_number = agent.aadhar_number or ''
    profile.pan_number = agent.pan_number or ''
    profile.driving_license_number = agent.driving_license_number or ''
    profile.vehicle_type = _map_vehicle_type(agent.vehicle_type)
    profile.vehicle_number = agent.vehicle_number or ''
    profile.city = agent.city or ''
    profile.areas = agent.preferred_areas or ([agent.area] if agent.area else [])
    profile.availability = _map_availability(agent.availability_type)
    profile.account_holder_name = agent.account_holder_name or ''
    profile.account_number = agent.account_number or ''
    profile.ifsc_code = agent.ifsc_code or ''
    profile.bank_name = agent.bank_name or ''
    profile.approval_status = _map_approval_status(agent)
    profile.rejection_reason = agent.rejection_reason or ''
    profile.is_online = agent.is_available

    _assign_file(profile, 'profile_photo', agent)
    _assign_file(profile, 'aadhar_document', agent)
    _assign_file(profile, 'pan_document', agent)
    _assign_file(profile, 'driving_license_document', agent)
    _assign_file(profile, 'rc_document', agent)

    if agent.status == DeliveryAgent.Status.APPROVED:
        profile.approved_at = profile.approved_at or timezone.now()
        user.is_active = True
        user.full_name = agent.name
        user.phone = agent.phone
        user.save(update_fields=['is_active', 'full_name', 'phone'])
    elif agent.status == DeliveryAgent.Status.REJECTED:
        profile.approved_at = None
        user.is_active = False
        user.save(update_fields=['is_active'])
    else:
        profile.approved_at = None

    profile.save()
    return profile


def ensure_delivery_agent_profile(user) -> DeliveryAgentProfile | None:
    try:
        profile = user.delivery_profile
    except DeliveryAgentProfile.DoesNotExist:
        profile = None

    agent = DeliveryAgent.objects.filter(user=user).first()
    if agent:
        return sync_delivery_agent_profile(agent)

    return profile
