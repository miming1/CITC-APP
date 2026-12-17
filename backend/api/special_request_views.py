"""Special Requests and unified request tracking endpoints for CITC-APP.

This module intentionally reuses the existing Requests and RequestDocuments
models. It does not create a separate request table.
"""

import re
import uuid
from datetime import timedelta

from django.db import connection, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .models import (
    Documents,
    OfficeProcedures,
    Offices,
    ProcedureDocuments,
    Procedures,
    RequestDocuments,
    Requests,
    Users,
    Notifications,
    AdminAuditLog,
)

STUDENT = 1
OPERATIONAL = 2
DEAN = 3
CHAIR = 4
STAFF = 5
FACULTY = 6

SPECIAL_ADMIN_ROLES = (DEAN, CHAIR, STAFF, FACULTY)


def _profile(request):
    if not request.user or not request.user.is_authenticated:
        return None

    return (
        Users.objects
        .select_related("role", "office")
        .filter(auth_user_id=request.user.id)
        .first()
    )


def _role(profile):
    return getattr(profile.role, "role_id", None) if profile else None


def _is_special_admin(profile):
    return _role(profile) in SPECIAL_ADMIN_ROLES


def _can_create_special(profile):
    return bool(
        profile
        and _role(profile) in (STUDENT, *SPECIAL_ADMIN_ROLES)
    )


def _can_manage_special(profile):
    return _is_special_admin(profile)


def _can_view_special(profile):
    return _is_special_admin(profile)


def _global_scope(profile):
    # Dean retains the existing global oversight behavior.
    # Operational Admin is deliberately excluded from Special Requests.
    return _role(profile) == DEAN


def _can_access_special(profile, req):
    if not profile or _role(profile) == OPERATIONAL:
        return False

    if _role(profile) == DEAN:
        return True

    return bool(
        profile.office_id
        and req.office_id == profile.office_id
    )


def _audit_special_request(
    actor,
    action,
    req,
    before_data=None,
    after_data=None,
    details=None,
):
    if not actor:
        return

    AdminAuditLog.objects.create(
        actor=actor,
        actor_name=(
            f"{actor.first_name} {actor.last_name}".strip()
        ),
        actor_role=(
            actor.role.role_name if actor.role_id else ""
        ),
        actor_office=(
            actor.office.office_name if actor.office_id else ""
        ),
        category="request",
        action=action,
        object_type="SpecialRequest",
        object_id=str(req.request_id),
        object_label=req.procedure_name_snapshot or "Special Request",
        before_data=before_data,
        after_data=after_data,
        details=details or {},
    )


def _make_special_reference_code():
    """Use the existing DDDD-NNNNNNNN shape; 0000 is reserved for specials.

    A PostgreSQL sequence prevents collisions when multiple requests are
    submitted concurrently. The sequence is created by migration 0026.
    """
    with connection.cursor() as cursor:
        cursor.execute("SELECT nextval('special_request_tracking_seq')")
        number = cursor.fetchone()[0]
    return f"0000-{number:08d}"


def _request_payload(req, public=False):
    data = req.special_request_data or {}

    doc = (
        RequestDocuments.objects
        .filter(request=req, archived=False)
        .select_related("document", "receiver", "assignee")
        .order_by("req_doc_id")
        .first()
    )

    office_name = (
        req.office.office_name
        if req.office_id
        else None
    )

    if not office_name and req.procedure_id:
        assignment = (
            OfficeProcedures.objects
            .select_related("office")
            .filter(procedure_id=req.procedure_id)
            .first()
        )
        office_name = (
            assignment.office.office_name
            if assignment and assignment.office
            else None
        )

    title = (
        req.procedure.procedure_name
        if req.procedure_id
        else req.procedure_name_snapshot or "Untitled Request"
    )

    is_special = req.request_type == "special"

    status = (
        req.status
        if is_special
        else doc.status if doc else req.status
    )

    reference_code = (
        req.reference_code
        or (doc.reference_code if doc else None)
    )

    document_name = (
        doc.document.document_name
        if doc and doc.document_id
        else doc.document_name_snapshot
        if doc
        else title if is_special
        else None
    )

    if is_special:
        requester = data.get("requester") or {}
        attachments = data.get("attachments") or []
    else:
        requester = {}
        attachments = []

    result = {
        "request_id": req.request_id,
        "request_type": req.request_type or "regular",
        "procedure_name": title,
        "document_name": document_name,
        "office_name": office_name,
        "reference_code": reference_code,
        "status": status,
        "remarks": req.remarks if is_special else (
            doc.remarks if doc else None
        ),
        "created_at": req.created_at,
        "updated_at": doc.updated_at if doc else req.updated_at,

        # Keep these fields for regular submissions.
        # They are deliberately not used as Special Request subject fields.
        "student_name": (
            f"{req.user.first_name} {req.user.last_name}".strip()
            if req.user_id and not is_special
            else None
        ),
        "id_number": (
            req.user.id_number
            if req.user_id and not is_special
            else None
        ),
        "student_id_number": (
            req.user.id_number
            if req.user_id and not is_special
            else None
        ),
        "program": (
            req.user.program
            if req.user_id and not is_special
            else None
        ),
        "year_level": (
            req.user.year_level
            if req.user_id and not is_special
            else None
        ),
        "email": (
            req.user.email
            if req.user_id and not is_special
            else None
        ),

        "requester": requester if is_special else None,
        "intended_for": data.get("intended_for") if is_special else None,
        "receiver": data.get("receiver") if is_special else None,
        "description": data.get("description") if is_special else None,
        "requirements": data.get("requirements", []) if is_special else [],
        "steps": data.get("steps", []) if is_special else [],
        "attachments": attachments if is_special else [],
        "special_request_data": data if is_special else None,
        "days_remaining": None,
    }

    if doc and (doc.status or "").lower() == "rejected" and doc.rejected_at:
        result["days_remaining"] = max(
            (
                doc.rejected_at
                + timedelta(days=7)
                - timezone.now()
            ).days,
            0,
        )

    if public:
        # Public tracking must not reveal account details or contact details.
        return {
            "reference_code": reference_code,
            "title": title,
            "request_type": req.request_type or "regular",
            "office_name": office_name,
            "status": status,
            "remarks": result["remarks"],
            "created_at": req.created_at,
            "description": (
                data.get("description") if is_special else None
            ),
            "intended_for": (
                data.get("intended_for") if is_special else None
            ),
            "requirements": [
                {
                    "name": item.get("name"),
                    "status": item.get("status", "Pending"),
                }
                for item in data.get("requirements", [])
            ] if is_special else [],
            "steps": [
                {
                    "step_number": item.get("step_number"),
                    "description": item.get("description"),
                    "status": item.get("status", "Pending"),
                }
                for item in data.get("steps", [])
            ] if is_special else [],
        }

    return result


def _normalise_items(items, key_name):
    if items is None:
        return []

    if not isinstance(items, list):
        raise ValueError(f"{key_name} must be a list.")

    cleaned = []

    for index, item in enumerate(items, start=1):
        if isinstance(item, str):
            item = {
                "name" if key_name == "requirements" else "description": item
            }

        if not isinstance(item, dict):
            raise ValueError(
                f"Each {key_name[:-1]} must be an object or text."
            )

        if key_name == "requirements":
            name = str(item.get("name", "")).strip()

            if not name:
                raise ValueError("Every requirement needs a name.")

            cleaned.append({
                "id": str(item.get("id") or uuid.uuid4()),
                "name": name,
                "is_document": bool(item.get("is_document", False)),
                "status": item.get("status", "Pending"),
                "remarks": str(item.get("remarks", "")),
            })

        elif key_name == "steps":
            description = str(item.get("description", "")).strip()

            if not description:
                raise ValueError(
                    "Every processing step needs a description."
                )

            cleaned.append({
                "step_number": index,
                "description": description,
                "office_location": str(
                    item.get("office_location", "")
                ),
                "reference_link": str(
                    item.get("reference_link", "")
                ),
                "status": item.get("status", "Pending"),
                "remarks": str(item.get("remarks", "")),
            })

    return cleaned


@api_view(["GET"])
@permission_classes([AllowAny])
def special_request_offices(request):
    profile = _profile(request)

    if profile and _role(profile) == OPERATIONAL:
        return Response(
            {"error": "Operational Admin cannot access Special Requests."},
            status=403,
        )

    offices = Offices.objects.order_by("office_name")

    # Students and guests can select any receiving office.
    if not profile or _role(profile) == STUDENT:
        return Response(
            list(offices.values("office_id", "office_name"))
        )

    # Administrators use their assigned office.
    if _is_special_admin(profile):
        if not profile.office_id:
            return Response(
                {"error": "Your account has no assigned office."},
                status=400,
            )

        offices = offices.filter(office_id=profile.office_id)

        return Response(
            list(offices.values("office_id", "office_name"))
        )

    return Response(
        {"error": "You are not allowed to access Special Requests."},
        status=403,
    )


class GuestSpecialRequestThrottle(AnonRateThrottle):
    scope = "guest_special_requests"


@api_view(["GET", "POST"])
@permission_classes([AllowAny])
@throttle_classes([GuestSpecialRequestThrottle])
def special_requests(request):
    profile = _profile(request)

    if request.method == "GET":
        if not profile or not _can_view_special(profile):
            return Response(
                {"error": "You are not allowed to view Special Requests."},
                status=403,
            )

        qs = (
            Requests.objects
            .filter(request_type="special")
            .select_related("user", "office", "procedure")
            .order_by("-created_at")
        )

        if not _global_scope(profile):
            qs = qs.filter(office_id=profile.office_id)

        return Response([
            _request_payload(item)
            for item in qs
        ])

    authenticated = bool(
        request.user and request.user.is_authenticated
    )

    # Registered users must have a valid CITC profile.
    if authenticated and not profile:
        return Response(
            {"error": "Your account profile was not found."},
            status=404,
        )

    if authenticated and not _can_create_special(profile):
        return Response(
            {"error": "You are not allowed to create Special Requests."},
            status=403,
        )

    if profile and _role(profile) == OPERATIONAL:
        return Response(
            {"error": "Operational Admin cannot create Special Requests."},
            status=403,
        )

    payload = request.data

    title = str(payload.get("title", "")).strip()
    description = str(payload.get("description", "")).strip()

    if not title or not description:
        return Response(
            {"error": "Request title and description are required."},
            status=400,
        )

    # Students and guests choose an office.
    # Administrators cannot override their assigned office.
    if profile and _is_special_admin(profile):
        if not profile.office_id:
            return Response(
                {"error": "Your account has no assigned office."},
                status=400,
            )

        office = Offices.objects.filter(
            pk=profile.office_id
        ).first()

    else:
        office_id = payload.get("office_id")

        if not office_id:
            return Response(
                {"error": "Please select a responsible office."},
                status=400,
            )

        office = Offices.objects.filter(pk=office_id).first()

    if not office:
        return Response(
            {"error": "Invalid responsible office."},
            status=400,
        )

    requester = payload.get("requester") or {}

    if not isinstance(requester, dict):
        return Response(
            {"error": "Requester details must be an object."},
            status=400,
        )

    if profile and _role(profile) == STUDENT:
        requester = {
            "name": f"{profile.first_name} {profile.last_name}".strip(),
            "contact": profile.email or "",
            "email": profile.email or "",
        }

    else:
        requester_name = str(
            requester.get("name", "")
        ).strip()

        if not requester_name:
            return Response(
                {"error": "Requester name is required."},
                status=400,
            )

        requester = {
            "name": requester_name,
            "contact": str(
                requester.get("contact", "")
            ).strip(),
            "email": str(
                requester.get("email", "")
            ).strip(),
        }

    
    is_admin_creator = bool(
        profile and _is_special_admin(profile)
    )

    target_account = None

    if is_admin_creator:
        intended_for_user_id = payload.get("intended_for_user_id")

        if not intended_for_user_id:
            return Response(
                {"error": "Please select an account for Intended For."},
                status=400,
            )

        target_account = Users.objects.filter(
            user_id=intended_for_user_id,
            office_id=profile.office_id,
            auth_user__is_active=True,
        ).first()

        if not target_account:
            return Response(
                {"error": "The selected account does not belong to your office."},
                status=400,
            )

        intended_for_name = (
            f"{target_account.first_name} {target_account.last_name}"
        ).strip()

        receiver_name = (
            f"{profile.first_name} {profile.last_name}"
        ).strip()

    else:
        # Preserve existing behavior for students and guests.
        intended_for_name = str(
            payload.get("intended_for", "")
        ).strip()

        receiver_name = str(
            payload.get("receiver", "")
        ).strip()

    # Normalize requirements and steps for ALL request creators.
    try:
        requirements = _normalise_items(
            payload.get("requirements", []),
            "requirements",
        )
        steps = _normalise_items(
            payload.get("steps", []),
            "steps",
        )
    except ValueError as exc:
        return Response({"error": str(exc)}, status=400)

    # Only student submissions are linked to Requests.user.
    # Admin-created requests must not be linked to the intended recipient.
    creator = (
        profile
        if authenticated and _role(profile) == STUDENT
        else None
    )

    data = {
        "description": description,
        "requester": requester,
        "intended_for": intended_for_name,
        "receiver": receiver_name,
        "requirements": requirements,
        "steps": steps,
        "attachments": [],
    }

    # Save both account identities for admin-created requests.
    if is_admin_creator:
        data["intended_for_user_id"] = str(target_account.user_id)
        data["receiver_user_id"] = str(profile.user_id)

    with transaction.atomic():
        reference_code = _make_special_reference_code()

        tracking_number = int(
            reference_code.split("-")[1]
        )

        req = Requests.objects.create(
            user=creator,
            user_id_number_snapshot=(
                creator.id_number if creator else None
            ),
            procedure=None,
            procedure_name_snapshot=title,
            request_type="special",
            office=office,
            special_request_data=data,
            reference_code=reference_code,
            tracking_number=tracking_number,
            status="Pending",
        )

        _audit_special_request(
            actor=profile if is_admin_creator else None,
            action="special_request_created",
            req=req,
            after_data={
                "title": title,
                "office": office.office_name,
                "reference_code": reference_code,
                "requester": requester.get("name"),
            },
            details={
                "created_by_role": _role(profile) if profile else None,
                "guest_submission": not authenticated,
            },
        )

    return Response(
        {
            "request_id": req.request_id,
            "reference_code": req.reference_code,
            "status": req.status,
            "message": "Special Request created successfully.",
        },
        status=201,
    )

@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def update_special_request(request, request_id):
    profile = _profile(request)

    if not profile or not _can_manage_special(profile):
        return Response(
            {"error": "You are not authorized to manage Special Requests."},
            status=403,
        )

    req = (
        Requests.objects
        .filter(
            pk=request_id,
            request_type="special",
        )
        .select_related("office", "user")
        .first()
    )

    if not req:
        return Response(
            {"error": "Special Request not found."},
            status=404,
        )

    if not _can_access_special(profile, req):
        return Response(
            {"error": "This request belongs to another office."},
            status=403,
        )

    if (req.status or "").lower() in (
        "approved",
        "rejected",
        "completed",
    ):
        return Response(
            {"error": "Finalized requests cannot be edited."},
            status=400,
        )

    before_data = {
        "title": req.procedure_name_snapshot,
        "status": req.status,
        "remarks": req.remarks,
        "special_request_data": req.special_request_data or {},
    }

    data = dict(req.special_request_data or {})

    if "title" in request.data:
        title = str(request.data.get("title", "")).strip()

        if not title:
            return Response(
                {"error": "Title cannot be empty."},
                status=400,
            )

        req.procedure_name_snapshot = title

    if "description" in request.data:
        description = str(
            request.data.get("description", "")
        ).strip()

        if not description:
            return Response(
                {"error": "Description cannot be empty."},
                status=400,
            )

        data["description"] = description

    if "intended_for" in request.data:
        data["intended_for"] = str(
            request.data.get("intended_for", "")
        ).strip()

    if "receiver" in request.data:
        data["receiver"] = str(
            request.data.get("receiver", "")
        ).strip()

    if "requester" in request.data:
        requester = request.data.get("requester") or {}

        if not isinstance(requester, dict):
            return Response(
                {"error": "Requester details must be an object."},
                status=400,
            )

        data["requester"] = {
            "name": str(requester.get("name", "")).strip(),
            "contact": str(requester.get("contact", "")).strip(),
            "email": str(requester.get("email", "")).strip(),
        }

    try:
        if "requirements" in request.data:
            data["requirements"] = _normalise_items(
                request.data["requirements"],
                "requirements",
            )

        if "steps" in request.data:
            data["steps"] = _normalise_items(
                request.data["steps"],
                "steps",
            )

    except ValueError as exc:
        return Response({"error": str(exc)}, status=400)

    if "remarks" in request.data:
        req.remarks = request.data.get("remarks")

    if "status" in request.data:
        status_value = str(
            request.data.get("status", "")
        ).strip().title()

        if status_value not in (
            "Pending",
            "Approved",
            "Rejected",
        ):
            return Response(
                {"error": "Invalid Special Request status."},
                status=400,
            )

        req.status = status_value

    req.special_request_data = data

    with transaction.atomic():
        req.save()

        _audit_special_request(
            actor=profile,
            action="special_request_updated",
            req=req,
            before_data=before_data,
            after_data={
                "title": req.procedure_name_snapshot,
                "status": req.status,
                "remarks": req.remarks,
                "special_request_data": data,
            },
        )

        # Requests.user is the creator, not a linked student.
        if req.user_id:
            Notifications.objects.create(
                user=req.user,
                request=req,
                message=(
                    f"Your Special Request "
                    f"'{req.procedure_name_snapshot}' has been updated."
                ),
                is_read=False,
            )

    return Response(_request_payload(req))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def submit_regular_request(request):
    """Existing one-document request flow with a request-level shared code."""
    profile = _profile(request)
    if not profile:
        return Response({"error": "Profile not found."}, status=404)
    procedure_id = request.data.get("procedure")
    document_id = request.data.get("document")
    if not procedure_id or not document_id:
        return Response({"error": "Procedure and document are required."}, status=400)
    procedure = Procedures.objects.filter(pk=procedure_id).first()
    document = Documents.objects.filter(pk=document_id).first()
    if not procedure or not document:
        return Response({"error": "Invalid procedure or document."}, status=400)
    assignment = ProcedureDocuments.objects.filter(
        procedure=procedure, document=document
    ).select_related("office").first()
    if not assignment:
        return Response({"error": "This document is not available for the selected procedure."}, status=400)

    with transaction.atomic():
        # Lock the document row so two submissions for the same document do
        # not receive the same sequential tracking number.
        Documents.objects.select_for_update().get(pk=document.pk)
        last = RequestDocuments.objects.filter(document=document).order_by(
            "-tracking_number"
        ).first()
        next_number = (last.tracking_number or 0) + 1 if last else 1
        reference_code = f"{document.document_id:04d}-{next_number:08d}"
        req = Requests.objects.create(
            user=profile,
            user_id_number_snapshot=profile.id_number,
            procedure=procedure,
            procedure_name_snapshot=procedure.procedure_name,
            request_type="regular",
            office=assignment.office,
            reference_code=reference_code,
            tracking_number=next_number,
            status="Pending",
        )
        req_doc = RequestDocuments.objects.create(
            request=req,
            document=document,
            document_name_snapshot=document.document_name,
            tracking_number=next_number,
            reference_code=reference_code,
            status="Pending",
        )
    return Response({
        "request_id": req.request_id,
        "reference_code": reference_code,
        "tracking_number": next_number,
        "status": req_doc.status,
    }, status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def track_requests(request):
    profile = _profile(request)
    if not profile:
        return Response({"error": "Profile not found."}, status=404)
    qs = Requests.objects.select_related("procedure", "user", "office").order_by("-created_at")
    if _role(profile) == OPERATIONAL:
        qs = qs.exclude(request_type="special")
    if _role(profile) == STUDENT:
        qs = qs.filter(user=profile)
    elif not _global_scope(profile):
        qs = qs.filter(Q(office_id=profile.office_id) | Q(
            procedure_id__in=OfficeProcedures.objects.filter(
                office_id=profile.office_id
            ).values_list("procedure_id", flat=True)
        ))
    return Response([_request_payload(req) for req in qs])



@api_view(["GET"])
@permission_classes([IsAuthenticated])
def active_requests(request):
    profile = _profile(request)

    if not profile:
        return Response(
            {"error": "Profile not found."},
            status=404,
        )

    cutoff = timezone.now() - timedelta(days=7)

    qs = (
        Requests.objects
        .select_related("procedure", "user", "office")
        .prefetch_related("requestdocuments_set")
        .order_by("-created_at")
    )

    # Students can only see their own submissions.
    if _role(profile) == STUDENT:
        qs = qs.filter(user=profile)

    # Operational Admin must not see Special Requests.
    elif _role(profile) == OPERATIONAL:
        qs = qs.exclude(request_type="special")

    # Other administrators are restricted to their assigned office,
    # except the Dean, who retains global oversight.
    elif not _global_scope(profile):
        office_docs = ProcedureDocuments.objects.filter(
            office_id=profile.office_id
        ).values_list("document_id", flat=True)

        qs = qs.filter(
            Q(
                request_type="special",
                office_id=profile.office_id,
            )
            | Q(
                requestdocuments__document_id__in=office_docs,
                request_type="regular",
            )
        ).distinct()

    active = []

    for req in qs:

        # -----------------------------------------
        # SPECIAL REQUESTS
        # -----------------------------------------
        if req.request_type == "special":

            # Only authorized Special Request administrators
            # may see these submissions.
            if not _can_manage_special(profile):
                continue

            if not _can_access_special(profile, req):
                continue

            status_value = (req.status or "").strip().lower()

            if status_value == "pending":
                active.append(req)

            elif (
                status_value == "rejected"
                and req.updated_at
                and req.updated_at >= cutoff
            ):
                active.append(req)

            continue

        # -----------------------------------------
        # REGULAR REQUESTS
        # -----------------------------------------
        doc = (
            RequestDocuments.objects
            .filter(
                request=req,
                archived=False,
            )
            .order_by("req_doc_id")
            .first()
        )

        if not doc:
            continue

        doc_status = (doc.status or "").strip().lower()

        if doc_status == "pending":
            active.append(req)

        elif (
            doc_status == "rejected"
            and doc.updated_at
            and doc.updated_at >= cutoff
        ):
            active.append(req)

    return Response([
        _request_payload(req)
        for req in active
    ])


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def search_request_by_reference(request):
    profile = _profile(request)
    if not profile or not _can_view_special(profile):
        return Response({"error": "Not allowed."}, status=403)
    code = str(request.data.get("reference_code", "")).strip().upper()
    if not code:
        return Response({"error": "Reference code is required."}, status=400)
    req = Requests.objects.filter(reference_code__iexact=code).select_related(
        "procedure", "user", "office"
    ).first()
    if (
        req.request_type == "special"
        and _role(profile) == OPERATIONAL
    ):
        return Response(
            {"error": "Operational Admin cannot access Special Requests."},
            status=403,
        )
    if not req:
        legacy = RequestDocuments.objects.filter(reference_code__iexact=code).select_related(
            "request", "request__procedure", "request__user", "request__office"
        ).first()
        req = legacy.request if legacy else None
    if not req:
        return Response({"error": "Request not found."}, status=404)
    if not _global_scope(profile):
        if req.request_type == "special":
            if req.office_id != profile.office_id:
                return Response({"error": "This request belongs to another office."}, status=403)
        elif not RequestDocuments.objects.filter(
            request=req,
            document_id__in=ProcedureDocuments.objects.filter(
                office_id=profile.office_id
            ).values_list("document_id", flat=True),
        ).exists():
            return Response({"error": "This request belongs to another office."}, status=403)
    return Response(_request_payload(req))


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def update_request_status(request, request_id):
    profile = _profile(request)
    if not profile or not _can_manage_special(profile):
        return Response({"error": "Only authorized office staff can update requests."}, status=403)
    req = Requests.objects.filter(pk=request_id).select_related("office", "user").first()
    if not req:
        return Response({"error": "Request not found."}, status=404)
    if req.request_type == "special":
        if not _can_access_special(profile, req):
            return Response({"error": "This request belongs to another office."}, status=403)
        status_value = str(request.data.get("status", "")).strip().title()
        if status_value not in ("Approved", "Rejected"):
            return Response({"error": "Status must be Approved or Rejected."}, status=400)
        req.status = status_value
        if "remarks" in request.data:
            req.remarks = request.data.get("remarks")
        req.save()
        if req.user_id:
            Notifications.objects.create(
                user=req.user, request=req,
                message=f"Your special request '{req.procedure_name_snapshot}' has been {status_value.lower()}.",
                is_read=False,
            )
        return Response({"message": "Special Request updated successfully."})

    doc = RequestDocuments.objects.filter(request=req, archived=False).select_related(
        "document"
    ).first()
    if not doc:
        return Response({"error": "No document request was found."}, status=404)
    if not _global_scope(profile) and not ProcedureDocuments.objects.filter(
        office_id=profile.office_id, document_id=doc.document_id
    ).exists():
        return Response({"error": "This document belongs to another office."}, status=403)
    status_value = str(request.data.get("status", "")).strip().lower()
    if status_value not in ("approved", "rejected"):
        return Response({"error": "Status must be Approved or Rejected."}, status=400)
    now = timezone.now()
    if status_value == "approved":
        doc.status = "Approved"
        doc.is_followed_up = True
        doc.followed_up_at = now
        doc.history_at = now
        doc.follow_up_deadline = None
        doc.rejected_at = None
    else:
        doc.status = "Rejected"
        doc.is_followed_up = False
        doc.followed_up_at = None
        doc.rejected_at = now
        doc.follow_up_deadline = now + timedelta(days=7)
        doc.history_at = None
    if "remarks" in request.data:
        doc.remarks = request.data.get("remarks")
    doc.updated_by = profile
    doc.updated_by_id_snapshot = profile.id_number
    doc.save()
    if req.user_id:
        name = doc.document.document_name if doc.document_id else doc.document_name_snapshot
        Notifications.objects.create(
            user=req.user, request=req,
            message=f"Your request for {name} has been {status_value}.",
            is_read=False,
        )
    return Response({"message": "Request updated successfully."})


class GuestTrackingThrottle(AnonRateThrottle):
    scope = "guest_tracking"


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([GuestTrackingThrottle])
def check_request(request):
    code = str(request.data.get("reference_code", "")).strip().upper()
    if not re.fullmatch(r"\d{4,}-\d{8}", code):
        return Response({"error": "Enter a valid tracking code."}, status=400)
    req = Requests.objects.filter(reference_code__iexact=code).select_related(
        "procedure", "office"
    ).first()
    if not req:
        legacy = RequestDocuments.objects.filter(reference_code__iexact=code).select_related(
            "request", "request__procedure", "request__office"
        ).first()
        req = legacy.request if legacy else None
    if not req:
        return Response({"error": "No request was found for that tracking code."}, status=404)
    return Response(_request_payload(req, public=True))


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def user_submission_history(request):
    profile = _profile(request)
    if not profile:
        return Response({"error": "Profile not found."}, status=404)
    docs = RequestDocuments.objects.filter(request__user=profile).filter(
        Q(status__iexact="approved") | Q(status__iexact="rejected")
    ).select_related("request", "request__procedure", "document").order_by("-updated_at")
    data = []
    for doc in docs:
        req = doc.request
        data.append({
            "req_doc_id": doc.req_doc_id,
            "reference_code": req.reference_code or doc.reference_code,
            "status": doc.status,
            "remarks": doc.remarks,
            "updated_at": doc.updated_at,
            "procedure_name": req.procedure.procedure_name if req.procedure_id else req.procedure_name_snapshot,
            "document_name": doc.document.document_name if doc.document_id else doc.document_name_snapshot,
        })
    specials = (
        Requests.objects
        .filter(
            user=profile,
            request_type="special",
        )
        .filter(
            Q(status__iexact="approved")
            | Q(status__iexact="rejected")
        )
        .order_by("-updated_at")
    )
    for req in specials:
        data.append({
            "req_doc_id": f"special-{req.request_id}",
            "request_id": req.request_id,
            "request_type": "special",
            "reference_code": req.reference_code,
            "status": req.status,
            "remarks": req.remarks,
            "updated_at": req.updated_at,
            "procedure_name": req.procedure_name_snapshot,
            "document_name": req.procedure_name_snapshot,
            "office_name": (
                req.office.office_name if req.office_id else None
            ),
        })
    data.sort(key=lambda item: str(item.get("updated_at") or ""), reverse=True)
    return Response(data)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def admin_transaction_history(request):
    profile = _profile(request)
    if not profile or _role(profile) == STUDENT:
        return Response({"error": "Unauthorized."}, status=403)
    cutoff = timezone.now() - timedelta(days=7)
    docs = ProcedureDocuments.objects.all()
    if not _global_scope(profile):
        docs = docs.filter(office_id=profile.office_id)
    allowed = docs.values_list("document_id", flat=True)
    req_docs = RequestDocuments.objects.filter(document_id__in=allowed).filter(
        Q(status__iexact="approved") | Q(status__iexact="rejected", rejected_at__lte=cutoff)
    ).select_related("request", "request__user", "document")
    data = []
    for doc in req_docs:
        req = doc.request
        student = req.user if req else None
        data.append({
            "req_doc_id": doc.req_doc_id,
            "document_name": doc.document.document_name if doc.document_id else doc.document_name_snapshot,
            "reference_code": (req.reference_code if req else None) or doc.reference_code,
            "tracking_number": doc.tracking_number,
            "status": doc.status,
            "updated_at": doc.updated_at,
            "remarks": doc.remarks,
            "first_name": student.first_name if student else None,
            "last_name": student.last_name if student else None,
            "student_name": f"{student.first_name} {student.last_name}".strip() if student else None,
            "student_id_number": student.id_number if student else (req.user_id_number_snapshot if req else None),
            "program": student.program if student else None,
            "year_level": student.year_level if student else None,
            "email": student.email if student else None,
            "created_at": req.created_at if req else None,
        })
    specials = Requests.objects.filter(request_type="special").filter(
        Q(status__iexact="approved")
        | Q(status__iexact="rejected", updated_at__lte=cutoff)
    ).select_related("user", "office")
    if _role(profile) == OPERATIONAL:
        specials = specials.none()
    if not _global_scope(profile):
        specials = specials.filter(office_id=profile.office_id)
    for req in specials:
        item = _request_payload(req)
        data.append({
            "req_doc_id": f"special-{req.request_id}",
            "request_id": req.request_id,
            "request_type": "special",

            "document_name": item["document_name"],
            "procedure_name": item["procedure_name"],
            "reference_code": item["reference_code"],

            "status": item["status"],
            "updated_at": item["updated_at"],
            "remarks": item["remarks"],

            "office_name": item["office_name"],
            "requester": item["requester"],
            "intended_for": item["intended_for"],
            "receiver": item["receiver"],
            "description": item["description"],

            "created_at": item["created_at"],
        })
    data.sort(key=lambda item: str(item.get("updated_at") or ""), reverse=True)
    return Response(data)

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def special_request_office_accounts(request):
    profile = _profile(request)

    if not profile or not _can_manage_special(profile):
        return Response({"error": "Not authorized."}, status=403)

    if not profile.office_id:
        return Response(
            {"error": "Your account has no assigned office."},
            status=400,
        )

    accounts = (
        Users.objects
        .filter(
            office_id=profile.office_id,
            auth_user__is_active=True,
        )
        .select_related("role")
        .order_by("first_name", "last_name")
    )

    return Response({
        "office": {
            "office_id": profile.office_id,
            "office_name": profile.office.office_name,
        },
        "receiver": {
            "user_id": str(profile.user_id),
            "name": f"{profile.first_name} {profile.last_name}".strip(),
            "role": profile.role.role_name if profile.role_id else "",
        },
        "accounts": [
            {
                "user_id": str(account.user_id),
                "name": f"{account.first_name} {account.last_name}".strip(),
                "id_number": account.id_number,
                "role": account.role.role_name if account.role_id else "",
            }
            for account in accounts
        ],
    })