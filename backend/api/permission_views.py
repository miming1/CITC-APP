
from datetime import datetime, time

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime, parse_date

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import UserPermissions

from .permissions import *

from .views import (
    CAN_CREATE,
    _profile,
    _offices_for,
    deny,
    role_of,
)


# ============================================================
# DATE HELPERS
# ============================================================

def _parse_client_date(value, end_of_day=False):
    """
    Accept either:
        2026-12-06
        2026-12-06T10:30:00

    Date-only end dates are interpreted as the end of that day.
    """

    if not value:
        return None

    dt = parse_datetime(value)

    if dt is None:
        parsed_date = parse_date(value)

        if parsed_date:
            selected_time = (
                time.max if end_of_day else time.min
            )

            dt = datetime.combine(
                parsed_date,
                selected_time,
            )

    if dt is None:
        return None

    if timezone.is_naive(dt):
        dt = timezone.make_aware(dt)

    return dt


# ============================================================
# GET /permissions/defaults/?role_id=4&office_id=3
# ============================================================

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def permission_defaults(request):

    profile = _profile(request)

    if not profile or role_of(profile) not in CAN_CREATE:
        return deny("Unauthorized")

    try:
        role_id = int(request.query_params.get("role_id"))
        office_id = int(request.query_params.get("office_id"))
    except (TypeError, ValueError):
        return Response(
            {"error": "A valid role_id and office_id are required."},
            status=400,
        )

    # The creator must be allowed to create this role.
    if role_id not in CAN_CREATE[role_of(profile)]:
        return deny("You cannot create this account type.")

    # The office must also be within the creator's authorized
    # account-creation scope.
    allowed_offices = _offices_for(profile, role_id)

    if not allowed_offices.filter(pk=office_id).exists():
        return deny("You cannot assign this account to that office.")

    checklist = checklist_defaults(
        profile,
        role_id,
        office_id,
    )

    return Response(checklist)


# ============================================================
# GET /accounts/<uuid:user_id>/permissions/
# PUT /accounts/<uuid:user_id>/permissions/
# ============================================================

@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticated])
def account_permissions(request, user_id):

    profile = _profile(request)

    if not profile:
        return Response(
            {"error": "Profile not found."},
            status=404,
        )

    # Only accounts within the administrator's grant scope.
    target = grant_targets(profile).filter(
        user_id=user_id
    ).first()

    if not target:
        return deny("You cannot manage this account's permissions.")

    if request.method == "PUT":
        if not target.auth_user or not target.auth_user.is_active:
            return deny("Permissions cannot be changed for an inactive account.")

    # --------------------------------------------------------
    # GET: View current permissions
    # --------------------------------------------------------

    if request.method == "GET":

        now = timezone.now()

        temporary = UserPermissions.objects.filter(
            user=target,
            effect="grant",
            ends_at__isnull=False,
            ends_at__gte=now,
        ).order_by("ends_at")

        return Response({
            "checklist": checklist_for(profile, target),

            "temporary_only": (
                role_of(profile) == DEAN
                and role_of(target) == FACULTY
            ),

            "temporary": [
                {
                    "permission": item.permission,
                    "starts_at": item.starts_at,
                    "ends_at": item.ends_at,
                    "note": item.note,
                }
                for item in temporary
            ],
        })

    # --------------------------------------------------------
    # PUT: Add/remove additional permissions
    # --------------------------------------------------------

    wanted = request.data.get("permissions") or {}

    if not isinstance(wanted, dict):
        return Response(
            {"error": "permissions must be an object."},
            status=400,
        )

    if not all(
        isinstance(value, bool)
        for value in wanted.values()
    ):
        return Response(
            {"error": "Each permission value must be true or false."},
            status=400,
        )

    starts_raw = request.data.get("starts_at")
    ends_raw = request.data.get("ends_at")

    starts_at = None
    ends_at = None

    # --------------------------------------------------------
    # Validate interim dates
    # --------------------------------------------------------

    if starts_raw or ends_raw:

        if role_of(profile) not in (DEAN, CHAIR):
            return deny(
                "Only the Dean and Chairperson can grant interim permissions."
            )

        if not ends_raw:
            return Response(
                {"error": "An interim permission needs an end date."},
                status=400,
            )

        starts_at = (
            _parse_client_date(starts_raw)
            if starts_raw
            else timezone.now()
        )

        ends_at = _parse_client_date(
            ends_raw,
            end_of_day=True,
        )

        if not starts_at or not ends_at:
            return Response(
                {"error": "Invalid start or end date."},
                status=400,
            )

        if ends_at <= starts_at:
            return Response(
                {"error": "The end date must be after the start date."},
                status=400,
            )

        if ends_at <= timezone.now():
            return Response(
                {"error": "The end date must be in the future."},
                status=400,
            )

        # Interim permissions are additional grants only.
        if any(value is False for value in wanted.values()):
            return Response(
                {
                    "error": (
                        "Interim permissions can only add permissions. "
                        "They cannot remove existing permissions."
                    )
                },
                status=400,
            )

    # --------------------------------------------------------
    # Apply changes
    # --------------------------------------------------------

    note = (
        request.data.get("note") or ""
    ).strip() or None

    try:
        with transaction.atomic():

            apply_permission_changes(
                granter=profile,
                target=target,
                wanted=wanted,
                starts_at=starts_at,
                ends_at=ends_at,
                note=note,
            )

    except PermissionError as error:
        return deny(str(error))

    return Response({
        "message": "Permissions updated.",
        "checklist": checklist_for(profile, target),
    })
