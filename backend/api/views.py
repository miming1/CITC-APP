import json
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from django.contrib.auth.hashers import make_password

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
from rest_framework import status

from .models  import Requests
from .models import AdminAuditLog
from django.utils import timezone
from datetime import timedelta
from django.db.models import Q
from django.db import transaction
import uuid
import random

import secrets

from django.contrib.auth.hashers import make_password, check_password
from django.db import transaction
from django.db.models import Q

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import (
    AdminAuditLog,
)

from django.core.paginator import Paginator, EmptyPage
from django.utils.dateparse import parse_date

from django.core.mail import get_connection, send_mail
from django.conf import settings

from .permissions import (
    grant_targets,
    DEAN,
    has_perm,
    TRACKING_UPDATE,
    TRACKING_VIEW_ASSIGNED,
    apply_permission_changes,
)

from .models import (
    OfficeProcedures,
    Offices,
    Procedures,
    ProcedureSteps,
    Requirements,
    ProcedureDocuments,
    Documents,
    FaqCategories,
    Faqs,
    Requests,
    RequestDocuments,
    Users,
    Roles,
    Notifications,
    AccountDeactivationRequests,
    AdminAuditLog,
)

from .serializers import (
    ProcedureSerializer,
    ProcedureStepSerializer,
    FAQCategorySerializer,
    FAQSerializer,
    RequestSerializer,
    ActiveRequestSerializer
)

from .services.procedure_service import get_full_procedure
from datetime import timedelta

def is_office_user(profile):
    """Any role except Student (1): Admin, Dean, Chairperson, Staff, Faculty."""
    role_id = getattr(profile.role, "role_id", None)
    return role_id is not None and role_id != 1


import re

STUDENT, OPERATIONAL, DEAN, CHAIR, STAFF, FACULTY = 1, 2, 3, 4, 5, 6


def _profile(request):
    return (
        Users.objects.select_related("role", "office")
        .filter(auth_user_id=request.user.id)
        .first()
    )


def role_of(p):
    return getattr(p.role, "role_id", None)


def deny(msg="Not allowed."):
    return Response({"error": msg}, status=403)


def _audit_payload(row):
    return {
        "audit_id": row.audit_id,
        "actor_name": row.actor_name or "Former / unavailable administrator",
        "actor_role": row.actor_role or "—",
        "actor_office": row.actor_office or "—",
        "category": row.category,
        "action": row.action,
        "object_type": row.object_type,
        "object_id": row.object_id,
        "object_label": row.object_label,
        "before_data": row.before_data,
        "after_data": row.after_data,
        "details": row.details,
        "created_at": row.created_at,
    }


def _filtered_audit_queryset(request):
    qs = AdminAuditLog.objects.all().order_by(
        "-created_at", "-audit_id"
    )

    date_from = request.query_params.get("date_from")
    date_to = request.query_params.get("date_to")
    search = (request.query_params.get("search") or "").strip()
    category = (request.query_params.get("category") or "").strip()

    if date_from:
        parsed_from = parse_date(date_from)
        if not parsed_from:
            raise ValueError("date_from must use YYYY-MM-DD format")
        qs = qs.filter(created_at__date__gte=parsed_from)

    if date_to:
        parsed_to = parse_date(date_to)
        if not parsed_to:
            raise ValueError("date_to must use YYYY-MM-DD format")
        qs = qs.filter(created_at__date__lte=parsed_to)

    if category in {"request", "account", "content"}:
        qs = qs.filter(category=category)

    if search:
        qs = qs.filter(
            Q(actor_name__icontains=search)
            | Q(actor_role__icontains=search)
            | Q(actor_office__icontains=search)
            | Q(action__icontains=search)
            | Q(object_type__icontains=search)
            | Q(object_id__icontains=search)
            | Q(object_label__icontains=search)
        )

    return qs


def _audit_page(request, queryset):
    try:
        page_number = max(int(request.query_params.get("page", 1)), 1)
        page_size = min(
            max(int(request.query_params.get("page_size", 25)), 1),
            100
        )
    except (TypeError, ValueError):
        return Response(
            {"error": "Invalid pagination values."},
            status=400
        )

    paginator = Paginator(queryset, page_size)

    try:
        page_obj = paginator.page(page_number)
    except EmptyPage:
        page_obj = paginator.page(paginator.num_pages or 1)

    return Response({
        "count": paginator.count,
        "page": page_obj.number,
        "page_size": page_size,
        "total_pages": paginator.num_pages,
        "results": [
            _audit_payload(row)
            for row in page_obj.object_list
        ],
    })

def record_admin_audit(
    actor,
    category,
    action,
    object_type,
    object_id=None,
    object_label="",
    before_data=None,
    after_data=None,
    details=None,
):
    if not actor:
        raise ValueError("An authenticated administrator is required.")

    return AdminAuditLog.objects.create(
        actor=actor,
        actor_name=f"{actor.first_name} {actor.last_name}".strip(),
        actor_role=actor.role.role_name if actor.role else "",
        actor_office=actor.office.office_name if actor.office else "",
        category=category,
        action=action,
        object_type=object_type,
        object_id=str(object_id or ""),
        object_label=str(object_label or ""),
        before_data=before_data,
        after_data=after_data,
        details=details,
    )

DEAN_OFFICE = "Dean's Office"
DEAN_OFFICE_ID = 2


def in_deans_office(p):
    """Checks whether the user belongs to the Dean's Office."""
    return p.office_id == DEAN_OFFICE_ID


def has_global_scope(p):
    """
    Operational Admin, Dean, and Dean's Office Staff
    can manage procedures across all offices.
    """
    r = role_of(p)

    return (
        r == OPERATIONAL
        or (r == DEAN and in_deans_office(p))
        or (r == STAFF and in_deans_office(p))
    )


def sees_all(p):
    """Can view every procedure / FAQ: Students plus authorized global users."""
    return role_of(p) == 1 or has_global_scope(p)


def can_edit_procedures(p):
    """
    CRUD on procedures / FAQs:
    Operational Admin, Dean, and Dean's Office Staff only.
    """
    r = role_of(p)

    return (
        r == OPERATIONAL
        or (r == DEAN and in_deans_office(p))
        or (r == STAFF and in_deans_office(p))
    )


def owns_procedure(p, procedure_id):
    return OfficeProcedures.objects.filter(
        office_id=p.office_id,
        procedure_id=procedure_id
    ).exists()


def can_edit_procedure(p, procedure_id):
    if not can_edit_procedures(p):
        return False

    if has_global_scope(p):
        return True

    return owns_procedure(p, procedure_id)


def acting_office(p):
    """Office a newly created procedure is assigned to (Operational Admin has none -> Dean's Office)."""
    if p.office_id:
        return p.office
    return Offices.objects.filter(office_name__iexact=DEAN_OFFICE).first()


def handles_all_requests(p):
    """Requests across every office: Operational Admin (view) and Dean."""
    return role_of(p) in (OPERATIONAL, DEAN)


def can_handle_requests(p):
    """Approve / reject tracked requests. Dean: all offices. Others: own office only."""
    r = role_of(p)
    if r == DEAN:
        return True
    return r in (CHAIR, STAFF, FACULTY) and bool(p.office_id)


SPECIAL_ACTIVE_STATUSES = [
    "Pending",
    "Pending Requirements",
    "Under Review",
    "In Progress",
    "On Hold",
]


def get_special_request_for_staff(profile, request_id):
    """
    Retrieve a special request only when the staff member
    is allowed to handle its originating office.
    """
    details = (
        SpecialRequestDetails.objects
        .select_related(
            "request",
            "originating_office",
            "created_by",
        )
        .filter(request_id=request_id)
        .first()
    )

    if not details:
        return None

    if not handles_all_requests(profile):
        if details.originating_office_id != profile.office_id:
            return None

    return details


def validate_special_request_status(value):
    allowed = [
        "Pending",
        "Pending Requirements",
        "Under Review",
        "In Progress",
        "On Hold",
        "Approved",
        "Rejected",
        "Completed",
        "Cancelled",
    ]

    return value in allowed


# =========================
# REGISTER
# =========================
@api_view(['POST'])
def register(request):

    id_number = request.data.get("id_number")
    email = request.data.get("email")
    password = request.data.get("password")

    # =========================
    # VALIDATION
    # =========================
    if not id_number or not email or not password:
        return Response(
            {"error": "All fields are required"},
            status=400
        )

    if User.objects.filter(username=str(id_number)).exists():
        return Response(
            {"error": "ID Number already exists"},
            status=400
        )

    if Users.objects.filter(id_number=id_number).exists():
        return Response(
            {"error": "Profile already exists"},
            status=400
        )

    if Users.objects.filter(email=email).exists():
        return Response(
            {"error": "Email already exists"},
            status=400
        )

    try:

        # =========================
        # CREATE DJANGO USER
        # =========================
        auth_user = User.objects.create_user(
            username=str(id_number),
            email=email,
            password=password
        )

        # =========================
        # WAIT FOR SIGNAL THEN ASSIGN ROLE
        # =========================
        role_user = Roles.objects.get(role_id=1)

        Users.objects.filter(auth_user_id=auth_user.id).update(
            role=role_user
        )

        profile = Users.objects.get(auth_user_id=auth_user.id)

        return Response({
            "message": "User registered successfully",
            "user_id": str(profile.user_id),
            "role_id": profile.role.role_id if profile.role else None
        }, status=201)

    except Roles.DoesNotExist:
        return Response(
            {"error": "Default role not found"},
            status=500
        )

    except Exception as e:
        return Response(
            {"error": str(e)},
            status=500
        )

# =========================
# LOGIN
# =========================
@api_view(['POST'])
def user_login(request):

    id_number = request.data.get("id_number")
    password = request.data.get("password")

    if not id_number or not password:
        return Response(
            {"error": "ID Number and password are required"},
            status=400
        )

    # =========================
    # AUTHENTICATE VIA AUTH_USER
    # =========================
    auth_user = authenticate(
        username=str(id_number),
        password=password
    )

    if not auth_user:
        return Response(
            {"error": "Invalid credentials"},
            status=401
        )

    # =========================
    # CREATE TOKEN
    # =========================
    token, _ = Token.objects.get_or_create(user=auth_user)

    # =========================
    # FETCH USER PROFILE
    # =========================
    try:

        profile = Users.objects.get(
            auth_user_id=auth_user.id
        )

    except Users.DoesNotExist:

        return Response({
            "error": "User profile not found"
        }, status=404)

    return Response({
        "token": token.key,
        "user_id": str(profile.user_id),
        "id_number": profile.id_number,
        "email": profile.email,
        "role_id": profile.role.role_id if profile.role else None,
        "office_id": profile.office_id
    })


# =========================
# CURRENT USER
# =========================
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me(request):

    try:

        profile = Users.objects.get(
            auth_user_id=request.user.id
        )

    except Users.DoesNotExist:

        return Response({
            "error": "Profile not found"
        }, status=404)

    return Response({
        "user_id": str(profile.user_id),
        "id_number": profile.id_number,
        "email": profile.email,
        "first_name": profile.first_name,
        "last_name": profile.last_name,
        "program": profile.program,
        "year_level": profile.year_level,
        "role_id": profile.role.role_id if profile.role else None,
        "office_id": profile.office_id
    })


# =========================
# PROCEDURES
# =========================

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_procedures(request):
    profile = _profile(request)
    if not profile:
        return Response({"error": "Profile not found"}, status=404)

    if sees_all(profile):
        procedures = Procedures.objects.all()
    else:
        if not profile.office_id:
            return Response([])
        procedures = Procedures.objects.filter(
            officeprocedures__office_id=profile.office_id
        ).distinct()

    data = list(ProcedureSerializer(procedures, many=True).data)
    mine = set(
        OfficeProcedures.objects.filter(office_id=profile.office_id)
        .values_list("procedure_id", flat=True)
    ) if profile.office_id else set()
    for item in data:
        item["is_mine"] = item["procedure_id"] in mine
    return Response(data)


@api_view(['PUT', 'PATCH'])
@permission_classes([IsAuthenticated])
def update_procedure(request, pk):
    profile = _profile(request)
    if not profile or not can_edit_procedure(profile, pk):
        return deny("You are not allowed to edit this procedure.")
    try:
        procedure = Procedures.objects.get(pk=pk)
    except Procedures.DoesNotExist:
        return Response({'error': 'Procedure not found'}, status=404)
    serializer = ProcedureSerializer(procedure, data=request.data, partial=True)
    if serializer.is_valid():
        serializer.save()
        return Response(serializer.data)
    return Response(serializer.errors, status=400)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def delete_procedure(request, pk):
    profile = _profile(request)
    if not profile or not can_edit_procedure(profile, pk):
        return deny("You are not allowed to delete this procedure.")
    try:
        procedure = Procedures.objects.get(pk=pk)
    except Procedures.DoesNotExist:
        return Response({'error': 'Procedure not found'}, status=404)
    procedure.delete()
    return Response(status=204)


# =========================
# CREATE FULL PROCESS (ADMIN)
# =========================

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_full_process(request):

    try:
        profile = Users.objects.get(
            auth_user_id=request.user.id
        )

    except Users.DoesNotExist:
        return Response(
            {"error": "Profile not found"},
            status=404
        )


    role_id = getattr(
        profile.role,
        "role_id",
        None
    )


    if not can_edit_procedures(profile):
        return deny("You are not allowed to create processes.")

    data = request.data

    # Get selected office IDs from the frontend
    office_ids = data.get("office_ids", [])

    if not isinstance(office_ids, list) or not office_ids:
        return Response(
            {"error": "Please select at least one office."},
            status=400
        )

    try:
        office_ids = list(set(int(office_id) for office_id in office_ids))
    except (TypeError, ValueError):
        return Response(
            {"error": "Invalid office selection."},
            status=400
        )

    # Check if all selected offices exist
    assigned_offices = list(
        Offices.objects.filter(office_id__in=office_ids)
    )

    if len(assigned_offices) != len(office_ids):
        return Response(
            {"error": "One or more selected offices do not exist."},
            status=400
        )


    print("INCOMING REQUIREMENTS:")
    print(data.get("requirements"))


    procedure_name = (
        data.get("procedure_name") or ""
    ).strip()


    description = (
        data.get("description") or ""
    )


    category_name = (
        data.get("category_name") or ""
    ).strip() or procedure_name



    requirements = data.get(
        "requirements",
        []
    )


    steps = data.get(
        "steps",
        []
    )



    if not procedure_name:
        return Response(
            {"error": "Procedure name is required"},
            status=400
        )



    # =========================
    # CREATE PROCEDURE
    # =========================

    procedure = Procedures.objects.create(
        procedure_name=procedure_name,
        description=description,
        created_at=timezone.now(),
        updated_at=timezone.now(),
    )



    # =========================
    # LINK TO ADMIN'S OFFICE
    # =========================

    for office in assigned_offices:
        OfficeProcedures.objects.get_or_create(
            office=office,
            procedure=procedure,
        )



    # =========================
    # CREATE REQUIREMENTS + DOCUMENTS
    # =========================

    for req in requirements:


        req_name = (
            req.get("requirement_name") or ""
        ).strip()


        is_document = req.get(
            "is_document",
            False
        )


        if not req_name:
            continue



        # =========================
        # CREATE REQUIREMENT
        # =========================

        requirement = Requirements.objects.create(
            procedure=procedure,
            requirement_name=req_name,
        )



        # =========================
        # IF MARKED AS DOCUMENT
        # CREATE TRACKABLE DOCUMENT
        # =========================

        if is_document:


            document, _ = Documents.objects.get_or_create(
                document_name=req_name
            )


            for office in assigned_offices:
                ProcedureDocuments.objects.get_or_create(
                    procedure=procedure,
                    document=document,
                    office=office,
                )



    # =========================
    # CREATE STEPS
    # =========================

    for idx, step in enumerate(
        steps,
        start=1
    ):


        step_description = (
            step.get("step_description") or ""
        ).strip()


        if not step_description:
            continue



        ProcedureSteps.objects.create(
            procedure=procedure,
            step_number=step.get(
                "step_number"
            ) or idx,

            step_description=step_description,

            office_location=step.get(
                "office_location"
            ) or "",

            reference_link=step.get(
                "reference_link"
            ) or "",
        )



    # =========================
    # AUTO-CREATE EMPTY FAQ CATEGORY
    # =========================

    faq_category = FaqCategories.objects.create(
        category_name=category_name,
        procedure=procedure,
    )

    record_admin_audit(
        actor=profile,
        category="content",
        action="procedure_created",
        object_type="procedure",
        object_id=procedure.procedure_id,
        object_label=procedure.procedure_name,
        after_data={
            "procedure_name": procedure.procedure_name,
            "description": procedure.description,
        },
    )

    return Response(
        {
            "message": "Process created successfully",
            "procedure": ProcedureSerializer(procedure).data,
            "category_id": faq_category.category_id,
            "category_name": faq_category.category_name,
        },
        status=201
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_special_request(request):
    profile = _profile(request)

    if not profile:
        return Response(
            {"error": "Profile not found."},
            status=404,
        )

    title = (request.data.get("request_title") or "").strip()
    description = (request.data.get("description") or "").strip()
    requester_type = request.data.get("requester_type", "student")

    requirement_list = request.data.get("requirements", [])
    step_list = request.data.get("steps", [])

    if not title or not description:
        return Response(
            {"error": "Title and description are required."},
            status=400,
        )

    if not isinstance(requirement_list, list):
        return Response(
            {"error": "Requirements must be a list."},
            status=400,
        )

    if not isinstance(step_list, list):
        return Response(
            {"error": "Steps must be a list."},
            status=400,
        )

    if requester_type not in ["student", "guest"]:
        return Response(
            {"error": "Invalid requester type."},
            status=400,
        )

    # Student requests must belong to the logged-in student.
    if requester_type == "student":
        if role_of(profile) != STUDENT:
            return Response(
                {"error": "Only students may submit student requests."},
                status=403,
            )

        requester_name = (
            f"{profile.first_name} {profile.last_name}"
        ).strip()

        requester_contact = profile.email
        student_id_number = profile.id_number
        office_id = request.data.get("originating_office")

        created_by = None
        request_user = profile
        guest_token = None

    # Guest requests can only be encoded by authorized staff.
    else:
        if not can_handle_requests(profile):
            return Response(
                {"error": "You are not allowed to encode guest requests."},
                status=403,
            )

        requester_name = (
            request.data.get("requester_name") or ""
        ).strip()

        requester_contact = (
            request.data.get("requester_contact") or ""
        ).strip()

        student_id_number = None
        office_id = request.data.get("originating_office")

        created_by = profile
        request_user = None

        if not requester_name:
            return Response(
                {"error": "Guest requester name is required."},
                status=400,
            )

        guest_token = secrets.token_urlsafe(32)

    if not office_id:
        if requester_type == "student":
            return Response(
                {"error": "Please select the responsible office."},
                status=400,
            )

        office_id = profile.office_id

    try:
        office = Offices.objects.get(pk=office_id)
    except Offices.DoesNotExist:
        return Response(
            {"error": "Invalid office."},
            status=400,
        )

    # Staff must not create requests for an office outside
    # their permitted scope.
    if requester_type == "guest" and not handles_all_requests(profile):
        if office.office_id != profile.office_id:
            return Response(
                {"error": "You cannot create requests for another office."},
                status=403,
            )

    # Validate all custom fields before writing anything.
    for requirement in requirement_list:
        if (
            not isinstance(requirement, dict)
            or not str(requirement.get("requirement_name", "")).strip()
        ):
            return Response(
                {"error": "Each requirement needs a name."},
                status=400,
            )

    for index, step in enumerate(step_list, start=1):
        if (
            not isinstance(step, dict)
            or not str(step.get("step_description", "")).strip()
        ):
            return Response(
                {"error": f"Step {index} needs a description."},
                status=400,
            )

    reference_code = f"SPC-{secrets.token_hex(6).upper()}"

    try:
        with transaction.atomic():
            main_request = Requests.objects.create(
                user=request_user,
                procedure=None,
                procedure_name_snapshot=title,
                reference_code=reference_code,
                status="Pending",
                remarks=None,
            )

            details = SpecialRequestDetails.objects.create(
                request=main_request,
                request_title=title,
                description=description,
                requester_type=requester_type,
                requester_name=requester_name,
                requester_contact=requester_contact or None,
                student_id_number=student_id_number,
                originating_office=office,
                created_by=created_by,
                guest_tracking_token_hash=(
                    make_password(guest_token)
                    if guest_token else None
                ),
            )

            for item in requirement_list:
                SpecialRequestRequirements.objects.create(
                    special_request=details,
                    requirement_name=item["requirement_name"].strip(),
                    status="Not Submitted",
                )

            for index, item in enumerate(step_list, start=1):
                SpecialRequestSteps.objects.create(
                    special_request=details,
                    step_number=index,
                    step_description=item["step_description"].strip(),
                    office_location=item.get("office_location") or None,
                    person_in_charge=item.get("person_in_charge") or None,
                    status="Not Started",
                )

    except Exception:
        # The transaction rolls back if a related record fails.
        raise

    response_data = {
        "message": "Special request created successfully.",
        "request_id": main_request.request_id,
        "reference_code": reference_code,
        "status": main_request.status,
        "special_request": SpecialRequestSerializer(details).data,
    }

    # Only return the raw token during guest-request creation.
    if guest_token:
        response_data["guest_tracking_token"] = guest_token

    return Response(response_data, status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def list_special_requests(request):
    profile = _profile(request)

    if not profile:
        return Response(
            {"error": "Profile not found."},
            status=404,
        )

    qs = (
        SpecialRequestDetails.objects
        .select_related(
            "request",
            "originating_office",
            "created_by",
        )
        .prefetch_related("requirements", "steps")
        .order_by("-request__created_at")
    )

    if role_of(profile) == STUDENT:
        qs = qs.filter(request__user=profile)
    else:
        if not handles_all_requests(profile):
            qs = qs.filter(
                originating_office_id=profile.office_id
            )

    status_filter = request.query_params.get("status")
    search = (request.query_params.get("search") or "").strip()

    if status_filter:
        qs = qs.filter(request__status__iexact=status_filter)

    if search:
        qs = qs.filter(
            Q(request_title__icontains=search)
            | Q(request__reference_code__icontains=search)
            | Q(requester_name__icontains=search)
        )

    return Response(
        SpecialRequestSerializer(qs, many=True).data
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def special_request_detail(request, request_id):
    profile = _profile(request)

    if not profile:
        return Response({"error": "Profile not found."}, status=404)

    details = get_special_request_for_staff(profile, request_id)

    if role_of(profile) == STUDENT:
        details = (
            SpecialRequestDetails.objects
            .filter(request_id=request_id, request__user=profile)
            .select_related("request", "originating_office")
            .prefetch_related("requirements", "steps")
            .first()
        )

    if not details:
        return Response({"error": "Request not found."}, status=404)

    return Response(SpecialRequestSerializer(details).data)


# =========================
# UPDATE FULL PROCESS (ADMIN)
# =========================

@api_view(['PUT'])
@permission_classes([IsAuthenticated])
def update_full_process(request, procedure_id):

    try:
        profile = Users.objects.get(auth_user_id=request.user.id)
    except Users.DoesNotExist:
        return Response({"error": "Profile not found"}, status=404)

    if not can_edit_procedure(profile, procedure_id):
        return deny("You are not allowed to do this.")

    try:
        procedure = Procedures.objects.get(procedure_id=procedure_id)

        before_procedure = {
            "procedure_name": procedure.procedure_name,
            "description": procedure.description,
        }

    except Procedures.DoesNotExist:
        return Response({"error": "Procedure not found"}, status=404)

    # Documents belong to the procedure's owning office, not to whoever edits it
    owner_link = OfficeProcedures.objects.filter(
        procedure_id=procedure_id
    ).select_related("office").first()
    owner_office = owner_link.office if owner_link else acting_office(profile)

    data = request.data

    # =========================
    # UPDATE PROCEDURE
    # =========================

    procedure.procedure_name = data.get("procedure_name", procedure.procedure_name)
    procedure.description = data.get("description", procedure.description)
    procedure.updated_at = timezone.now()
    procedure.save()


    # =========================
    # SYNC REQUIREMENTS + DOCUMENTS
    # =========================

    incoming_requirements = data.get("requirements", [])

    existing_requirements = Requirements.objects.filter(
        procedure=procedure
    )

    existing_documents = ProcedureDocuments.objects.filter(
        procedure=procedure
    )

    incoming_requirement_ids = []
    linked_document_ids = []


    for req in incoming_requirements:

        requirement_name = (req.get("requirement_name") or "").strip()
        is_document = req.get("is_document", False)

        if not requirement_name:
            continue


        requirement, _ = Requirements.objects.get_or_create(
            procedure=procedure,
            requirement_name=requirement_name
        )

        incoming_requirement_ids.append(
            requirement.requirement_id
        )


        if is_document:

            document, _ = Documents.objects.get_or_create(
                document_name=requirement_name
            )

            linked_document_ids.append(
                document.document_id
            )

            ProcedureDocuments.objects.get_or_create(
                procedure=procedure,
                document=document,
                office=owner_office
            )


    # Remove deleted requirements

    existing_requirements.exclude(
        requirement_id__in=incoming_requirement_ids
    ).delete()


    # Remove document links when unchecked

    existing_documents.exclude(
        document_id__in=linked_document_ids
    ).delete()



    # =========================
    # SYNC STEPS
    # =========================

    incoming_steps = data.get("steps", [])

    existing_steps = ProcedureSteps.objects.filter(
        procedure=procedure
    )

    incoming_step_ids = []


    for step in incoming_steps:

        step_id = step.get("step_id")


        if step_id:

            try:
                obj = ProcedureSteps.objects.get(
                    step_id=step_id,
                    procedure=procedure
                )

            except ProcedureSteps.DoesNotExist:
                continue


            obj.step_description = step.get(
                "step_description",
                obj.step_description
            )

            obj.office_location = step.get(
                "office_location",
                obj.office_location
            )

            obj.reference_link = step.get(
                "reference_link",
                obj.reference_link
            )

            obj.step_number = step.get(
                "step_number",
                obj.step_number
            )

            obj.save()

            incoming_step_ids.append(obj.step_id)


        else:

            new_step = ProcedureSteps.objects.create(
                procedure=procedure,
                step_number=step.get("step_number"),
                step_description=step.get("step_description"),
                office_location=step.get("office_location"),
                reference_link=step.get("reference_link"),
            )

            incoming_step_ids.append(
                new_step.step_id
            )


    # Remove deleted steps

    existing_steps.exclude(
        step_id__in=incoming_step_ids
    ).delete()

    record_admin_audit(
        actor=profile,
        category="content",
        action="procedure_updated",
        object_type="procedure",
        object_id=procedure.procedure_id,
        object_label=procedure.procedure_name,
        before_data=before_procedure,
        after_data={
            "procedure_name": procedure.procedure_name,
            "description": procedure.description,
        },
    )

    return Response(
        {
            "message": "Process updated successfully"
        },
        status=200
    )

# =========================
# DELETE FULL PROCESS (ADMIN)
# =========================

@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def delete_full_process(request, procedure_id):

    try:
        profile = Users.objects.get(auth_user_id=request.user.id)
    except Users.DoesNotExist:
        return Response({"error": "Profile not found"}, status=404)

    if not can_edit_procedure(profile, procedure_id):
        return deny("You are not allowed to do this.")

    try:
        procedure = Procedures.objects.get(
            procedure_id=procedure_id
        )

        deleted_procedure = {
            "procedure_name": procedure.procedure_name,
            "description": procedure.description,
        }

        deleted_procedure_name = procedure.procedure_name
    except Procedures.DoesNotExist:
        return Response({"error": "Procedure not found"}, status=404)


    # =========================
    # DELETE RELATED DATA
    # =========================

    ProcedureDocuments.objects.filter(
        procedure=procedure
    ).delete()

    Requirements.objects.filter(
        procedure=procedure
    ).delete()

    ProcedureSteps.objects.filter(
        procedure=procedure
    ).delete()

    OfficeProcedures.objects.filter(
        procedure=procedure
    ).delete()

    FaqCategories.objects.filter(
        procedure=procedure
    ).delete()


    # =========================
    # DELETE PROCEDURE
    # =========================

    procedure.delete()

    record_admin_audit(
        actor=profile,
        category="content",
        action="procedure_deleted",
        object_type="procedure",
        object_id=procedure_id,
        object_label=deleted_procedure_name,
        before_data=deleted_procedure,
    )

    return Response(
        {
            "message": "Process deleted successfully"
        },
        status=200
    )

# =========================
# DISPLAY PROCEDURE OFFICES
# =========================
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_procedure_offices(request, procedure_id):

    offices = (
        OfficeProcedures.objects
        .filter(procedure_id=procedure_id)
        .select_related("office")
    )

    return Response([
        {
            "office_id": item.office.office_id,
            "office_name": item.office.office_name,
        }
        for item in offices
    ])



# =========================
# DISPLAY ALL OFFICES WITH THEIR ASSIGNED PROCEDURES
# =========================

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_offices_with_procedures(request):
    profile = _profile(request)

    if not profile:
        return Response({"error": "Profile not found"}, status=404)

    offices = Offices.objects.all().order_by("office_name")

    result = {
        office.office_id: {
            "office_id": office.office_id,
            "office_name": office.office_name,
            "procedures": [],
        }
        for office in offices
    }

    assignments = (
        OfficeProcedures.objects
        .filter(
            office_id__in=list(result.keys()),
            procedure__isnull=False,
        )
        .select_related("procedure")
        .order_by("procedure__procedure_name")
    )

    for assignment in assignments:
        result[assignment.office_id]["procedures"].append({
            "procedure_id": assignment.procedure_id,
            "procedure_name": assignment.procedure.procedure_name,
        })

    return Response(list(result.values()))

# =========================
# FAQ CATEGORIES
# =========================
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_faq_categories(request):
    profile = _profile(request)
    if not profile:
        return Response({"error": "Profile not found"}, status=404)

    categories = FaqCategories.objects.all()
    if not sees_all(profile):
        if not profile.office_id:
            return Response([])
        categories = categories.filter(
            procedure_id__in=OfficeProcedures.objects.filter(
                office_id=profile.office_id
            ).values_list("procedure_id", flat=True)
        )

    data = []
    for category in categories:
        data.append({
            "category_id": category.category_id,
            "category_name": category.category_name,
            "procedure": int(category.procedure_id) if category.procedure_id else None,
            "faq_count": Faqs.objects.filter(category=category).count(),
            "can_edit": bool(category.procedure_id)
                        and can_edit_procedure(profile, category.procedure_id),
            # "can_grant": account.user_id in grantable_ids,
        })
    return Response(data)


# =========================
# FAQS
# =========================
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_faqs(request):
    profile = _profile(request)
    if not profile:
        return Response({"error": "Profile not found"}, status=404)

    faqs = Faqs.objects.all()
    if not sees_all(profile):
        if not profile.office_id:
            return Response([])
        allowed = OfficeProcedures.objects.filter(
            office_id=profile.office_id
        ).values_list("procedure_id", flat=True)
        faqs = faqs.filter(category__procedure_id__in=allowed)

    category_id = request.query_params.get("category_id")
    if category_id:
        faqs = faqs.filter(category_id=category_id)

    return Response(FAQSerializer(faqs, many=True).data)


def _faq_procedure_id(category_id):
    return (
        FaqCategories.objects.filter(pk=category_id)
        .values_list("procedure_id", flat=True).first()
    )


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_faq(request):
    profile = _profile(request)
    pid = _faq_procedure_id(request.data.get("category"))
    if not profile or not pid or not can_edit_procedure(profile, pid):
        return deny("You can only add FAQs to your own office's procedures.")
    data = request.data.copy()
    if data.get('answer') is None:
        data['answer'] = ""
    serializer = FAQSerializer(data=data)
    if serializer.is_valid():
        serializer.save()

        faq = serializer.instance

        record_admin_audit(
            actor=profile,
            category="content",
            action="faq_created",
            object_type="faq",
            object_id=faq.faq_id,
            object_label=faq.question,
            after_data={
                "question": faq.question,
                "answer": faq.answer,
                "category_id": faq.category_id,
            },
        )

        return Response(serializer.data, status=201)

    return Response(serializer.errors, status=400)


@api_view(['PUT', 'PATCH'])
@permission_classes([IsAuthenticated])
def update_faq(request, pk):
    profile = _profile(request)
    faq = Faqs.objects.filter(pk=pk).select_related("category").first()
    if not faq:
        return Response({'error': 'FAQ not found'}, status=404)
    pid = faq.category.procedure_id if faq.category else None
    if not profile or not pid or not can_edit_procedure(profile, pid):
        return deny()

    before_faq = {
        "question": faq.question,
        "answer": faq.answer,
        "category_id": faq.category_id,
    }

    serializer = FAQSerializer(faq, data=request.data, partial=True)

    if serializer.is_valid():
        serializer.save()

        faq = serializer.instance

        record_admin_audit(
            actor=profile,
            category="content",
            action="faq_updated",
            object_type="faq",
            object_id=faq.faq_id,
            object_label=faq.question,
            before_data=before_faq,
            after_data={
                "question": faq.question,
                "answer": faq.answer,
                "category_id": faq.category_id,
            },
        )

        return Response(serializer.data)

    return Response(serializer.errors, status=400)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def delete_faq(request, pk):
    profile = _profile(request)
    faq = Faqs.objects.filter(pk=pk).select_related("category").first()
    if not faq:
        return Response({'error': 'FAQ not found'}, status=404)
    pid = faq.category.procedure_id if faq.category else None
    if not profile or not pid or not can_edit_procedure(profile, pid):
        return deny()

    faq_id = faq.faq_id
    faq_question = faq.question
    faq_answer = faq.answer
    faq_category_id = faq.category_id

    faq.delete()

    record_admin_audit(
        actor=profile,
        category="content",
        action="faq_deleted",
        object_type="faq",
        object_id=faq_id,
        object_label=faq_question,
        before_data={
            "question": faq_question,
            "answer": faq_answer,
            "category_id": faq_category_id,
        },
    )

    return Response(status=204)


# =========================
# REQUESTS
# =========================


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def submit_request(request):
    try:
        profile = Users.objects.get(auth_user_id=request.user.id)
    except Users.DoesNotExist:
        return Response({"error": "Profile not found"}, status=404)

    procedure_id = request.data.get("procedure")
    attachments = request.data.get("documents")

    if not procedure_id or not isinstance(attachments, list) or not attachments:
        return Response(
            {"error": "Procedure and at least one attachment are required."},
            status=400,
        )

    try:
        procedure = Procedures.objects.get(pk=procedure_id)
    except Procedures.DoesNotExist:
        return Response({"error": "Invalid procedure."}, status=400)

    # Validate every attachment before creating the request.
    validated_attachments = []
    seen_document_ids = set()

    for item in attachments:
        if not isinstance(item, dict):
            return Response({"error": "Invalid attachment format."}, status=400)

        document_id = item.get("document")
        quantity = item.get("quantity", 1)

        try:
            document_id = int(document_id)
            quantity = int(quantity)
        except (TypeError, ValueError):
            return Response(
                {"error": "Document IDs and quantities must be valid numbers."},
                status=400,
            )

        if quantity < 1:
            return Response(
                {"error": "Attachment quantity must be at least 1."},
                status=400,
            )

        if document_id in seen_document_ids:
            return Response(
                {"error": "Each attachment type should appear only once. Use quantity instead."},
                status=400,
            )

        document = Documents.objects.filter(pk=document_id).first()

        if not document:
            return Response(
                {"error": f"Invalid document ID: {document_id}."},
                status=400,
            )

        if not ProcedureDocuments.objects.filter(
            procedure=procedure,
            document=document,
        ).exists():
            return Response(
                {"error": f"{document.document_name} is not available for this procedure."},
                status=400,
            )

        seen_document_ids.add(document_id)
        validated_attachments.append((document, quantity))

    now = timezone.now()
    reference_code = f"REQ-{uuid.uuid4().hex[:12].upper()}"

    with transaction.atomic():
        new_request = Requests.objects.create(
            user=profile,
            procedure=procedure,
            reference_code=reference_code,
            status="Pending",
            created_at=now,
        )

        created_attachments = []

        for document, quantity in validated_attachments:
            request_document = RequestDocuments.objects.create(
                request=new_request,
                document=document,
                document_name_snapshot=document.document_name,
                quantity=quantity,
                status="Pending",
                updated_at=now,
            )

            created_attachments.append({
                "document_id": document.document_id,
                "document_name": document.document_name,
                "quantity": quantity,
            })

    return Response(
        {
            "request_id": new_request.request_id,
            "reference_code": new_request.reference_code,
            "status": new_request.status,
            "attachments": created_attachments,
        },
        status=201,
    )

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def track_requests(request):

    try:
        profile = Users.objects.get(auth_user_id=request.user.id)
    except Users.DoesNotExist:
        return Response({"error": "Profile not found"}, status=404)

    # user requests only
    requests = Requests.objects.filter(user=profile)

    if is_office_user(profile):

        allowed = OfficeProcedures.objects.filter(
            office_id=profile.office_id
        ).values_list(
            "procedure_id",
            flat=True
        )

        requests = Requests.objects.filter(
            procedure_id__in=allowed
        )

    else:
        requests = Requests.objects.filter(
            user=profile
        )

    return Response(
        RequestSerializer(requests, many=True).data
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def active_requests(request):
    profile = _profile(request)

    if not profile:
        return Response({"error": "Profile not found"}, status=404)

    cutoff = timezone.now() - timedelta(days=7)

    if role_of(profile) == STUDENT:
        requests = (
            Requests.objects
            .filter(user=profile)
            .select_related("procedure", "user")
            .prefetch_related("requestdocuments_set")
            .order_by("-created_at")
        )

        special_qs = (
            Requests.objects
            .filter(
                special_details__isnull=False,
                status__in=SPECIAL_ACTIVE_STATUSES,
            )
            .select_related(
                "procedure",
                "user",
                "special_details",
                "special_details__originating_office",
            )
            .prefetch_related(
                "requestdocuments_set",
                "special_details__requirements",
                "special_details__steps",
            )
            .order_by("-created_at")
        )

        if role_of(profile) == STUDENT:
            special_qs = special_qs.filter(user=profile)
        else:
            if not handles_all_requests(profile):
                special_qs = special_qs.filter(
                    special_details__originating_office_id=profile.office_id
                )

    else:
        docs = ProcedureDocuments.objects.all()

        if not handles_all_requests(profile):
            docs = docs.filter(office_id=profile.office_id)

        allowed_documents = docs.values_list(
            "document_id",
            flat=True
        )

        requests = (
            Requests.objects
            .filter(
                requestdocuments__document_id__in=allowed_documents,
                requestdocuments__archived=False,
            )
            .select_related("procedure", "user")
            .prefetch_related("requestdocuments_set")
            .order_by("-created_at")
            .distinct()
        )

    active = []

    for req in requests:

        active_docs = req.requestdocuments_set.filter(
            archived=False
        )

        has_pending = active_docs.filter(
            status__iexact="pending"
        ).exists()

        has_recent_rejection = active_docs.filter(
            status__iexact="rejected",
            updated_at__gte=cutoff
        ).exists()

        if has_pending or has_recent_rejection:
            active.append(req)

    return Response(
        ActiveRequestSerializer(active, many=True).data
    )

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def search_request_by_reference(request):
    profile = _profile(request)
    if not profile or not (can_handle_requests(profile) or role_of(profile) == OPERATIONAL):
        return deny("Not allowed.")

    reference_code = request.data.get("reference_code")
    if not reference_code:
        return Response({"error": "Reference code is required"}, status=400)

    try:
        req_doc = (
            RequestDocuments.objects
            .select_related("request", "request__procedure", "document")
            .get(reference_code=reference_code)
        )
    except RequestDocuments.DoesNotExist:
        return Response({"error": "Request not found"}, status=404)

    if not handles_all_requests(profile) and not ProcedureDocuments.objects.filter(
        office_id=profile.office_id, document_id=req_doc.document_id
    ).exists():
        return deny("This document belongs to another office.")

    return Response(ActiveRequestSerializer(req_doc.request).data)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def update_request_status(request, request_id):
    profile = _profile(request)
    if not profile or not can_handle_requests(profile):
        return deny("Only office staff can approve or reject requests.")

    req_doc = (
        RequestDocuments.objects
        .select_related("request", "document")
        .filter(request_id=request_id)
        .first()
    )
    if not req_doc:
        return Response({"error": "Request not found"}, status=404)

    if not handles_all_requests(profile) and not ProcedureDocuments.objects.filter(
        office_id=profile.office_id, document_id=req_doc.document_id
    ).exists():
        return deny("This document belongs to another office.")

    before = {
        "status": req_doc.status,
        "remarks": req_doc.remarks,
    }

    new_status = (request.data.get("status") or "").strip().lower()
    remarks = request.data.get("remarks")

    if new_status not in ("approved", "rejected"):
        return Response({"error": "Status must be Approved or Rejected."}, status=400)

    now = timezone.now()
    if new_status == "approved":
        req_doc.status = "Approved"
        req_doc.is_followed_up = True
        req_doc.followed_up_at = now
        req_doc.history_at = now
        req_doc.follow_up_deadline = None
        req_doc.rejected_at = None
    else:
        req_doc.status = "Rejected"
        req_doc.is_followed_up = False
        req_doc.followed_up_at = None
        req_doc.rejected_at = now
        req_doc.follow_up_deadline = now + timedelta(days=7)
        req_doc.history_at = None

    if remarks is not None:
        req_doc.remarks = remarks

    req_doc.updated_by = profile
    req_doc.updated_by_id_snapshot = profile.id_number
    req_doc.updated_at = now
    req_doc.save()
        
    doc_name = (
        req_doc.document.document_name if req_doc.document
        else req_doc.document_name_snapshot or "Request document"
    )

    record_admin_audit(
        actor=profile,
        category="request",
        action="request_status_updated",
        object_type="request_document",
        object_id=req_doc.req_doc_id,
        object_label=doc_name,
        before_data=before,
        after_data={
            "status": req_doc.status,
            "remarks": req_doc.remarks,
        },
        details={
            "request_id": req_doc.request_id,
            "reference_code": req_doc.reference_code,
            "tracking_number": req_doc.tracking_number,
            "student_id_number": (
                req_doc.request.user.id_number
                if req_doc.request and req_doc.request.user
                else None
            ),
        },
    )

    student = req_doc.request.user if req_doc.request else None
    if student:
        doc_name = (
            req_doc.document.document_name if req_doc.document
            else req_doc.document_name_snapshot
        )
        message = f"Your request for {doc_name} has been {new_status}."
        if new_status == "rejected" and req_doc.remarks:
            message += f" Remarks: {req_doc.remarks}"
        Notifications.objects.create(
            user=student, request=req_doc.request, message=message, is_read=False
        )

    return Response({"message": "Request updated successfully"})


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def update_special_request_status(request, request_id):
    profile = _profile(request)

    if not profile or not can_handle_requests(profile):
        return Response(
            {"error": "Only authorized staff can update this request."},
            status=403,
        )

    details = get_special_request_for_staff(profile, request_id)

    if not details:
        return Response({"error": "Request not found."}, status=404)

    new_status = (request.data.get("status") or "").strip()
    remarks = request.data.get("remarks")

    if not validate_special_request_status(new_status):
        return Response(
            {"error": "Invalid request status."},
            status=400,
        )

    main_request = details.request
    before_status = main_request.status
    before_remarks = main_request.remarks

    main_request.status = new_status

    if remarks is not None:
        main_request.remarks = remarks

    main_request.save(update_fields=["status", "remarks"])

    record_admin_audit(
        actor=profile,
        category="request",
        action="special_request_status_updated",
        object_type="special_request",
        object_id=main_request.request_id,
        object_label=details.request_title,
        before_data={
            "status": before_status,
            "remarks": before_remarks,
        },
        after_data={
            "status": main_request.status,
            "remarks": main_request.remarks,
        },
    )

    return Response({
        "message": "Special request status updated.",
        "status": main_request.status,
        "remarks": main_request.remarks,
    })


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def add_special_requirement(request, request_id):
    profile = _profile(request)

    if not profile or not can_handle_requests(profile):
        return Response({"error": "Not allowed."}, status=403)

    details = get_special_request_for_staff(profile, request_id)

    if not details:
        return Response({"error": "Request not found."}, status=404)

    name = (request.data.get("requirement_name") or "").strip()

    if not name:
        return Response(
            {"error": "Requirement name is required."},
            status=400,
        )

    item = SpecialRequestRequirements.objects.create(
        special_request=details,
        requirement_name=name,
        updated_by=profile,
    )

    return Response(
        SpecialRequestRequirementSerializer(item).data,
        status=201,
    )


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def update_special_requirement(request, requirement_id):
    profile = _profile(request)

    if not profile or not can_handle_requests(profile):
        return Response({"error": "Not allowed."}, status=403)

    item = (
        SpecialRequestRequirements.objects
        .select_related("special_request")
        .filter(pk=requirement_id)
        .first()
    )

    if not item:
        return Response({"error": "Requirement not found."}, status=404)

    if (
        not handles_all_requests(profile)
        and item.special_request.originating_office_id != profile.office_id
    ):
        return Response({"error": "Not allowed."}, status=403)

    allowed = [
        "Not Submitted",
        "Submitted",
        "Under Verification",
        "Verified",
        "Rejected",
        "Not Required",
    ]

    new_status = request.data.get("status")

    if new_status is not None and new_status not in allowed:
        return Response({"error": "Invalid requirement status."}, status=400)

    if "requirement_name" in request.data:
        item.requirement_name = request.data["requirement_name"].strip()

    if new_status is not None:
        item.status = new_status

    if "remarks" in request.data:
        item.remarks = request.data["remarks"]

    item.updated_by = profile
    item.save()

    return Response(SpecialRequestRequirementSerializer(item).data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def add_special_step(request, request_id):
    profile = _profile(request)

    if not profile or not can_handle_requests(profile):
        return Response({"error": "Not allowed."}, status=403)

    details = get_special_request_for_staff(profile, request_id)

    if not details:
        return Response({"error": "Request not found."}, status=404)

    description = (
        request.data.get("step_description") or ""
    ).strip()

    if not description:
        return Response(
            {"error": "Step description is required."},
            status=400,
        )

    last_step = (
        details.steps.order_by("-step_number").first()
    )

    next_number = last_step.step_number + 1 if last_step else 1

    item = SpecialRequestSteps.objects.create(
        special_request=details,
        step_number=next_number,
        step_description=description,
        office_location=request.data.get("office_location") or None,
        person_in_charge=request.data.get("person_in_charge") or None,
        updated_by=profile,
    )

    return Response(
        SpecialRequestStepSerializer(item).data,
        status=201,
    )


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def update_special_step(request, step_id):
    profile = _profile(request)

    if not profile or not can_handle_requests(profile):
        return Response({"error": "Not allowed."}, status=403)

    item = (
        SpecialRequestSteps.objects
        .select_related("special_request")
        .filter(pk=step_id)
        .first()
    )

    if not item:
        return Response({"error": "Step not found."}, status=404)

    if (
        not handles_all_requests(profile)
        and item.special_request.originating_office_id != profile.office_id
    ):
        return Response({"error": "Not allowed."}, status=403)

    allowed = [
        "Not Started",
        "In Progress",
        "Completed",
        "On Hold",
        "Skipped",
    ]

    new_status = request.data.get("status")

    if new_status is not None and new_status not in allowed:
        return Response({"error": "Invalid step status."}, status=400)

    if "step_description" in request.data:
        item.step_description = request.data["step_description"].strip()

    if "office_location" in request.data:
        item.office_location = request.data["office_location"]

    if "person_in_charge" in request.data:
        item.person_in_charge = request.data["person_in_charge"]

    if new_status is not None:
        item.status = new_status

    if "remarks" in request.data:
        item.remarks = request.data["remarks"]

    item.updated_by = profile
    item.save()

    return Response(SpecialRequestStepSerializer(item).data)


@api_view(["POST"])
@permission_classes([])
def guest_track_special_request(request):
    reference_code = (
        request.data.get("reference_code") or ""
    ).strip()

    token = (request.data.get("tracking_token") or "").strip()

    if not reference_code or not token:
        return Response(
            {"error": "Reference code and tracking token are required."},
            status=400,
        )

    details = (
        SpecialRequestDetails.objects
        .select_related("request", "originating_office")
        .prefetch_related("requirements", "steps")
        .filter(
            request__reference_code=reference_code,
            requester_type="guest",
        )
        .first()
    )

    if not details:
        return Response(
            {"error": "Invalid tracking credentials."},
            status=404,
        )

    if not details.guest_tracking_token_hash:
        return Response(
            {"error": "Invalid tracking credentials."},
            status=404,
        )

    if not check_password(
        token,
        details.guest_tracking_token_hash,
    ):
        return Response(
            {"error": "Invalid tracking credentials."},
            status=404,
        )

    return Response({
        "reference_code": details.request.reference_code,
        "request_title": details.request_title,
        "status": details.request.status,
        "office": details.originating_office.office_name,
        "created_at": details.request.created_at,
        "requirements": [
            {
                "requirement_name": item.requirement_name,
                "status": item.status,
            }
            for item in details.requirements.all()
        ],
        "steps": [
            {
                "step_number": item.step_number,
                "step_description": item.step_description,
                "office_location": item.office_location,
                "status": item.status,
            }
            for item in details.steps.all()
        ],
    })

# =========================
# PROCESS SCREEN
# =========================
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def get_process_screen(request, procedure_id):
    profile = _profile(request)
    if not profile:
        return Response({"error": "Profile not found"}, status=404)

    if not sees_all(profile) and not owns_procedure(profile, procedure_id):
        return Response({"error": "Not allowed"}, status=403)

    try:
        data = get_full_procedure(procedure_id)
    except Procedures.DoesNotExist:
        return Response({"error": "Procedure not found"}, status=404)

    faq_categories = []
    for category in FaqCategories.objects.filter(procedure_id=procedure_id):
        faqs = Faqs.objects.filter(category=category)
        faq_categories.append({
            "category_id": category.category_id,
            "category_name": category.category_name,
            "faqs": FAQSerializer(faqs, many=True).data,
        })

    return Response({
        "procedure": ProcedureSerializer(data["procedure"]).data,
        "steps": ProcedureStepSerializer(data["steps"], many=True).data,
        "requirements": data["requirements"],
        "faq_categories": faq_categories,
        "can_edit": can_edit_procedure(profile, procedure_id),
    })


# =========================
# DOCUMENTS
# =========================

@api_view(["GET"])
def get_procedure_documents(request, procedure_id):
    docs = {}
    rows = (
        ProcedureDocuments.objects
        .filter(procedure_id=procedure_id)
        .select_related("document")
    )
    for item in rows:
        docs[item.document.document_id] = item.document.document_name

    return Response([
        {"document_id": k, "document_name": v} for k, v in docs.items()
    ])
# =========================
# PROFILE
# =========================
@api_view(['PUT', 'PATCH'])
@permission_classes([IsAuthenticated])
def update_profile(request):

    try:
        profile = Users.objects.get(auth_user_id=request.user.id)
        auth_user = User.objects.get(id=request.user.id)

    except Users.DoesNotExist:
        return Response({"error": "Profile not found"}, status=404)

    except User.DoesNotExist:
        return Response({"error": "Auth user not found"}, status=404)

    data = request.data

    new_email = data.get("email")
    new_id_number = data.get("id_number")
    new_password = data.get("password")
    new_first_name = data.get("first_name")
    new_last_name = data.get("last_name")
    new_program = data.get("program")
    new_year_level = data.get("year_level")

    # =========================
    # EMAIL
    # =========================
    if new_email:
        if Users.objects.filter(email=new_email).exclude(user_id=profile.user_id).exists():
            return Response({"error": "Email already exists"}, status=400)

        profile.email = new_email
        auth_user.email = new_email

    # =========================
    # ID NUMBER
    # =========================
    if new_id_number:
        if User.objects.filter(username=str(new_id_number)).exclude(id=auth_user.id).exists():
            return Response({"error": "ID Number already exists"}, status=400)

        profile.id_number = new_id_number
        auth_user.username = str(new_id_number)

    # =========================
    # PASSWORD
    # =========================
    if new_password:
        auth_user.password = make_password(new_password)

    # =========================
    # FIRST NAME
    # =========================
    if new_first_name is not None:
        profile.first_name = new_first_name

    # =========================
    # LAST NAME
    # =========================
    if new_last_name is not None:
        profile.last_name = new_last_name

    # =========================
    # PROGRAM
    # =========================
    if new_program is not None:
        profile.program = new_program

    # =========================
    # YEAR LEVEL
    # =========================
    if new_year_level is not None:
        try:
            profile.year_level = int(new_year_level)
        except (ValueError, TypeError):
            return Response({"error": "Invalid year level"}, status=400)

    # SAVE EVERYTHING
    auth_user.save()
    profile.save()

    return Response({
        "message": "Profile updated successfully",
        "user_id": str(profile.user_id),
        "email": profile.email,
        "id_number": profile.id_number,
        "first_name": profile.first_name,
        "last_name": profile.last_name,
        "program": profile.program,
        "year_level": profile.year_level,
    })


# =========================
# VERIFY PASSWORD
# =========================
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def verify_password(request):

    user = request.user

    return Response({
        "valid": user.check_password(request.data.get("password"))
    })

from .models import Notifications
from .serializers import NotificationSerializer
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):

        user_profile = request.user.profile

        notifications = Notifications.objects.filter(
            user=user_profile
        ).order_by("-created_at")

        serializer = NotificationSerializer(
            notifications,
            many=True
        )

        return Response(serializer.data)

@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def mark_notifications_read(request):

    profile = request.user.profile

    Notifications.objects.filter(
        user=profile,
        is_read=False
    ).update(is_read=True)

    return Response({
        "message": "Notifications marked as read."
    })

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def admin_statistics(request):
    profile = _profile(request)
    if not profile or role_of(profile) in (None, 1):
        return deny("Unauthorized")

    if sees_all(profile):
        data = {
            "procedures": Procedures.objects.count(),
            "faqs": Faqs.objects.count(),
            "requests": Requests.objects.count(),
        }
    else:
        ids = list(
            OfficeProcedures.objects.filter(office_id=profile.office_id)
            .values_list("procedure_id", flat=True)
        )
        data = {
            "procedures": len(ids),
            "faqs": Faqs.objects.filter(category__procedure_id__in=ids).count(),
            "requests": Requests.objects.filter(procedure_id__in=ids).count(),
        }

    if role_of(profile) == OPERATIONAL:
        def count(r):
            return Users.objects.filter(role_id=r).count()

        data["accounts"] = {
            "students": count(1), "deans": count(DEAN),
            "chairpersons": count(CHAIR), "staff": count(STAFF),
            "faculty": count(FACULTY),
        }
        offices = []
        for o in Offices.objects.order_by("office_name"):
            docs = ProcedureDocuments.objects.filter(office=o).values_list("document_id", flat=True)
            rd = RequestDocuments.objects.filter(document_id__in=docs)
            offices.append({
                "office_name": o.office_name,
                "pending": rd.filter(status__iexact="pending").count(),
                "approved": rd.filter(status__iexact="approved").count(),
                "rejected": rd.filter(status__iexact="rejected").count(),
            })
        data["offices"] = offices

    return Response(data)


# =========================
# USER SUBMISSION HISTORY
# =========================
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def user_submission_history(request):

    try:
        profile = Users.objects.get(auth_user_id=request.user.id)
    except Users.DoesNotExist:
        return Response({"error": "Profile not found"}, status=404)

    req_docs = (
        RequestDocuments.objects
        .filter(request__user=profile)
        .filter(
            Q(status__iexact="approved") |
            Q(status__iexact="rejected")
        )
        .select_related("request", "request__procedure", "document")
        .order_by("-updated_at")
    )

    data = []

    for doc in req_docs:
        req = doc.request

        data.append({
            "req_doc_id": doc.req_doc_id,
            "reference_code": doc.reference_code,
            "status": doc.status,
            "remarks": doc.remarks,
            "updated_at": doc.updated_at,
            "procedure_name": (
                req.procedure.procedure_name
                if req and req.procedure
                else (req.procedure_name_snapshot if req else None)
            ),
            "document_name": (
                doc.document.document_name
                if doc.document
                else doc.document_name_snapshot
            ),
        })

    return Response(data)

# =========================
# ADMIN TRANSACTION HISTORY
# =========================
from django.utils.dateparse import parse_date
from django.core.paginator import Paginator


HISTORY_ROLES = (DEAN, CHAIR, STAFF, FACULTY)


def serialize_audit_entry(entry):
    return {
        "audit_id": entry.audit_id,
        "actor_name": entry.actor_name,
        "actor_role": entry.actor_role,
        "actor_office": entry.actor_office,
        "category": entry.category,
        "action": entry.action,
        "object_type": entry.object_type,
        "object_id": entry.object_id,
        "object_label": entry.object_label,
        "before_data": entry.before_data,
        "after_data": entry.after_data,
        "details": entry.details,
        "created_at": entry.created_at,
    }


def filtered_audit_queryset(request):
    qs = AdminAuditLog.objects.all().order_by("-created_at")

    category = request.query_params.get("category")
    if category and category != "all":
        qs = qs.filter(category=category)

    date_from = request.query_params.get("date_from")
    date_to = request.query_params.get("date_to")

    if date_from:
        parsed = parse_date(date_from)
        if not parsed:
            return None
        qs = qs.filter(created_at__date__gte=parsed)

    if date_to:
        parsed = parse_date(date_to)
        if not parsed:
            return None
        qs = qs.filter(created_at__date__lte=parsed)

    search = (request.query_params.get("search") or "").strip()

    if search:
        qs = qs.filter(
            Q(actor_name__icontains=search)
            | Q(actor_role__icontains=search)
            | Q(actor_office__icontains=search)
            | Q(category__icontains=search)
            | Q(action__icontains=search)
            | Q(object_type__icontains=search)
            | Q(object_label__icontains=search)
        )

    office = request.query_params.get("office")
    if office and office != "all":
        qs = qs.filter(actor_office__iexact=office)

    administrator = request.query_params.get("administrator")
    if administrator and administrator != "all":
        qs = qs.filter(actor_name__icontains=administrator)

    return qs


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def admin_transaction_history(request):
    """Personal transaction history for Dean, Chair, Staff, and Faculty."""

    profile = _profile(request)

    if not profile:
        return Response(
            {"error": "Profile not found."},
            status=404
        )

    if role_of(profile) not in (DEAN, CHAIR, STAFF, FACULTY):
        return Response(
            {"error": "Unauthorized."},
            status=403
        )

    tab = (
        request.query_params.get("tab") or "request"
    ).strip().lower()

    if tab not in {"request", "account", "content"}:
        return Response(
            {"error": "Invalid transaction tab."},
            status=400
        )

    try:
        qs = _filtered_audit_queryset(request).filter(
            actor=profile,
            category=tab
        )
    except ValueError as exc:
        return Response({"error": str(exc)}, status=400)

    return _audit_page(request, qs)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def operational_transaction_logs(request):
    """System-wide audit logs for Operational Admin only."""

    profile = _profile(request)

    if not profile:
        return Response(
            {"error": "Profile not found."},
            status=404
        )

    if role_of(profile) != OPERATIONAL:
        return Response(
            {"error": "Only the Operational Admin can access transaction logs."},
            status=403
        )

    tab = (
        request.query_params.get("tab") or "overall"
    ).strip().lower()

    if tab not in {"admin", "overall"}:
        return Response(
            {"error": "Invalid log tab."},
            status=400
        )

    try:
        qs = _filtered_audit_queryset(request)
    except ValueError as exc:
        return Response({"error": str(exc)}, status=400)

    if tab == "admin":
        qs = qs.filter(category__in=("account", "content"))

    office = (
        request.query_params.get("office") or ""
    ).strip()

    administrator = (
        request.query_params.get("administrator") or ""
    ).strip()

    category = (
        request.query_params.get("category") or ""
    ).strip()

    if office:
        qs = qs.filter(actor_office__icontains=office)

    if administrator:
        qs = qs.filter(actor_name__icontains=administrator)

    if category in {"request", "account", "content"}:
        qs = qs.filter(category=category)

    return _audit_page(request, qs)


def audit_paginated_response(request, qs):
    try:
        page_number = max(int(request.query_params.get("page", 1)), 1)
        page_size = min(
            max(int(request.query_params.get("page_size", 25)), 1),
            100,
        )
    except (TypeError, ValueError):
        return Response({"error": "Invalid pagination values."}, status=400)

    paginator = Paginator(qs, page_size)
    page = paginator.get_page(page_number)

    return Response({
        "count": paginator.count,
        "page": page.number,
        "page_size": page_size,
        "total_pages": paginator.num_pages,
        "results": [
            serialize_audit_entry(entry)
            for entry in page.object_list
        ],
    })

# =========================
# MANAGE ACCOUNTS
# =========================
# Operational Admin -> Dean
# Dean              -> Chairperson (department offices), Staff (Dean's Office)
# Chairperson       -> Staff, Faculty (own office)
CAN_CREATE = {
    OPERATIONAL: [DEAN],
    DEAN: [CHAIR, STAFF],
    CHAIR: [STAFF, FACULTY],
}
def _full_name(u):
    return f"{u.first_name} {u.last_name}".strip()


def _offices_for(profile, new_role):
    """Offices this creator may assign to the given account type."""
    my = role_of(profile)
    qs = Offices.objects.all().order_by("office_name")
    deans = qs.filter(office_name__iexact=DEAN_OFFICE)
    if my == OPERATIONAL and new_role == DEAN:
        return deans
    if my == DEAN and new_role == CHAIR:
        return qs.exclude(pk__in=deans.values("pk"))
    if my == DEAN and new_role == STAFF:
        # Staff created by the Dean must always belong to the Dean's Office,
        # regardless of an incorrectly configured Dean profile office.
        return deans
    if my == CHAIR and new_role in (STAFF, FACULTY):
        return qs.filter(office_id=profile.office_id)
    return qs.none()




def _visible_accounts(profile):

    my_role = role_of(profile)

    qs = Users.objects.select_related(
        "role",
        "office",
        "auth_user",
    )

    # OPERATIONAL ADMIN
    if my_role == OPERATIONAL:
        return qs.filter(
            role_id__in=(
                STUDENT,
                DEAN,
                CHAIR,
                STAFF,
                FACULTY,
            )
        )

    # DEAN
    # All Chairpersons and Staff, regardless of creator.
    # Faculty in department offices are also visible
    # for interim permission arrangements.
    if my_role == DEAN:
        return qs.filter(
            Q(role_id__in=(CHAIR, STAFF))
            |
            Q(
                role_id=FACULTY,
            )
        ).exclude(
            role_id=FACULTY,
            office_id=DEAN_OFFICE_ID,
        )

    # CHAIRPERSON
    # Staff and Faculty in their own office.
    if my_role == CHAIR:
        return qs.filter(
            role_id__in=(STAFF, FACULTY),
            office_id=profile.office_id,
        )

    return qs.none()

def _manageable(profile):
    """
    Accounts this administrator can directly deactivate/reactivate.

    Access is based on role and office, not account creator.
    """

    my_role = role_of(profile)

    qs = Users.objects.select_related(
        "role",
        "office",
        "auth_user",
    )

    # OPERATIONAL ADMIN
    if my_role == OPERATIONAL:
        return qs.filter(
            role_id=DEAN,
            office_id=DEAN_OFFICE_ID,
        )

    # DEAN
    # Chairpersons in department offices and Staff
    # assigned specifically to the Dean's Office.
    if my_role == DEAN:
        return qs.filter(
            Q(
                role_id=CHAIR,
                office_id__in=(3, 4, 5, 6),
            )
            |
            Q(
                role_id=STAFF,
                office_id=DEAN_OFFICE_ID,
            )
        )

    # CHAIRPERSON
    # Staff and Faculty belonging to their own office.
    if my_role == CHAIR:

        if not profile.office_id:
            return qs.none()

        return qs.filter(
            role_id__in=(STAFF, FACULTY),
            office_id=profile.office_id,
        )

    return qs.none()


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def list_offices(request):
    profile = _profile(request)
    if not profile or role_of(profile) not in CAN_CREATE:
        return deny("Unauthorized")
    try:
        new_role = int(request.query_params.get("role_id"))
    except (TypeError, ValueError):
        return Response([])
    if new_role not in CAN_CREATE[role_of(profile)]:
        return Response([])
    return Response([
        {"office_id": o.office_id, "office_name": o.office_name}
        for o in _offices_for(profile, new_role)
    ])


# =========================
# ACCOUNT DEACTIVATION REQUESTS
# =========================

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_deactivation_request(request):
    """Students may request deactivation of their own account only."""
    profile = _profile(request)

    if not profile:
        return Response({"error": "Profile not found"}, status=404)

    if role_of(profile) != STUDENT:
        return deny("Only students may request account deactivation.")

    # Never accept a different target account from the client.
    supplied_target_id = request.data.get("user_id")
    if supplied_target_id and str(supplied_target_id) != str(profile.user_id):
        return deny("You may only request deactivation of your own account.")

    reason = (request.data.get("reason") or "").strip()
    if not reason:
        return Response({"error": "A reason is required."}, status=400)

    if not profile.auth_user or not profile.auth_user.is_active:
        return Response({"error": "Your account is already inactive."}, status=400)

    pending = AccountDeactivationRequests.objects.filter(
        target_user=profile,
        status=AccountDeactivationRequests.STATUS_PENDING,
    ).exists()
    if pending:
        return Response({"error": "A pending deactivation request already exists."}, status=400)

    deactivation = AccountDeactivationRequests.objects.create(
        target_user=profile,
        requested_by=profile,
        reason=reason,
        status=AccountDeactivationRequests.STATUS_PENDING,
    )

    return Response({
        "message": "Deactivation request submitted successfully.",
        "request_id": deactivation.request_id,
        "status": deactivation.status,
    }, status=201)



@api_view(["GET"])
@permission_classes([IsAuthenticated])
def list_deactivation_requests(request):

    profile = _profile(request)

    if not profile or role_of(profile) != OPERATIONAL:
        return deny(
            "Only the Operational Admin can view these requests."
        )

    cutoff = timezone.now() - timedelta(days=7)

    requests = (
        AccountDeactivationRequests.objects
        .select_related(
            "target_user",
            "target_user__role",
            "target_user__office",
            "requested_by",
            "approved_by"
        )
        .order_by("-created_at")
    )

    status_filter = request.query_params.get("status")

    if status_filter:
        if status_filter not in ("Pending", "Approved", "Rejected"):
            return Response(
                {"error": "Invalid status filter."},
                status=400
            )

        requests = requests.filter(status=status_filter)

    data = []

    for item in requests:

        target = item.target_user
        requester = item.requested_by

        active_docs = (
            RequestDocuments.objects
            .filter(
                request__user=target,
                archived=False
            )
            .filter(
                Q(status__iexact="pending") |
                Q(
                    status__iexact="rejected",
                    updated_at__gte=cutoff
                )
            )
            .select_related(
                "request",
                "request__procedure",
                "document"
            )
            .order_by("-updated_at")
        )

        submissions = []

        for doc in active_docs:

            request_record = doc.request

            submissions.append({
                "request_id": (
                    request_record.request_id
                    if request_record else None
                ),

                "procedure_name": (
                    request_record.procedure_name_snapshot
                    if request_record
                    else "Unknown procedure"
                ),

                "document_name": (
                    doc.document.document_name
                    if doc.document
                    else doc.document_name_snapshot
                ),

                "reference_code": doc.reference_code,
                "status": doc.status,
                "updated_at": doc.updated_at,
            })

        data.append({
            "request_id": item.request_id,

            "target_user_id": str(target.user_id),
            "target_name": _full_name(target),
            "target_id_number": target.id_number,

            "target_role": (
                target.role.role_name if target.role else None
            ),

            "office_name": (
                target.office.office_name if target.office else None
            ),

            "requested_by": (
                _full_name(requester) if requester else None
            ),

            "requested_by_id": (
                requester.id_number if requester else None
            ),

            "reason": item.reason,
            "status": item.status,
            "remarks": item.remarks,
            "created_at": item.created_at,
            "reviewed_at": item.reviewed_at,

            "approved_by": (
                _full_name(item.approved_by)
                if item.approved_by else None
            ),

            "active_submissions": submissions,
            "active_submission_count": len(submissions),
        })

    return Response(data)


@api_view(["PATCH"])
@permission_classes([IsAuthenticated])
def review_deactivation_request(request, request_id):

    profile = _profile(request)

    if not profile or role_of(profile) != OPERATIONAL:
        return deny(
            "Only the Operational Admin can review deactivation requests."
        )

    action = (
        request.data.get("status") or ""
    ).strip().lower()

    remarks = request.data.get("remarks", "")

    if action not in ("approved", "rejected"):
        return Response(
            {"error": "Status must be Approved or Rejected."},
            status=400
        )

    with transaction.atomic():

        deactivation = (
            AccountDeactivationRequests.objects
            .select_for_update()
            .select_related("target_user")
            .filter(request_id=request_id)
            .first()
        )

        if not deactivation:
            return Response(
                {"error": "Deactivation request not found."},
                status=404
            )

        if deactivation.status != AccountDeactivationRequests.STATUS_PENDING:
            return Response(
                {"error": "This request has already been reviewed."},
                status=400
            )

        target = deactivation.target_user

        if not target.auth_user:
            return Response(
                {"error": "Target account has no authentication user."},
                status=400
            )

        if action == "approved":

            if not target.auth_user.is_active:
                return Response(
                    {"error": "This account is already inactive."},
                    status=400
                )

            cutoff = timezone.now() - timedelta(days=7)

            # Archive unfinished submissions and recently rejected
            # submissions that are still within the follow-up period.
            active_documents = (
                RequestDocuments.objects
                .filter(
                    request__user=target,
                    archived=False
                )
                .filter(
                    Q(status__iexact="pending") |
                    Q(
                        status__iexact="rejected",
                        updated_at__gte=cutoff
                    )
                )
            )

            active_documents.update(archived=True)

            # Deactivate the student's authentication account.
            target.auth_user.is_active = False

            target.auth_user.save(
                update_fields=["is_active"]
            )

            # Invalidate existing authentication tokens.
            Token.objects.filter(
                user=target.auth_user
            ).delete()

            deactivation.status = (
                AccountDeactivationRequests.STATUS_APPROVED
            )

            notification_message = (
                "Your account deactivation request has been approved. "
                "Your account is now inactive. Your unfinished submissions "
                "have been archived from active processing, but their "
                "records and history have been retained."
            )

        else:

            deactivation.status = (
                AccountDeactivationRequests.STATUS_REJECTED
            )

            notification_message = (
                "Your account deactivation request has been rejected. "
                "Your account remains active."
            )

            if remarks:
                notification_message += f" Remarks: {remarks}"

        # Record the reviewer and decision.
        deactivation.approved_by = profile
        deactivation.reviewed_at = timezone.now()
        deactivation.remarks = remarks

        deactivation.save()

        # Notify the student about the decision.
        Notifications.objects.create(
            user=target,
            request=None,
            message=notification_message,
            is_read=False
        )

    return Response({
        "message": (
            "Account deactivation approved successfully."
            if action == "approved"
            else "Account deactivation request rejected."
        ),
        "request_id": deactivation.request_id,
        "status": deactivation.status,
        "target_user_id": str(target.user_id)
    }, status=200)

# =========================
# ASSIGNABLE PROCEDURE OFFICES
# =========================

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def get_assignable_procedure_offices(request):
    profile = _profile(request)

    if not profile or not can_edit_procedures(profile):
        return deny("You are not allowed to assign procedures.")

    offices = Offices.objects.all().order_by("office_name")

    return Response([
        {
            "office_id": office.office_id,
            "office_name": office.office_name,
        }
        for office in offices
    ])

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def list_accounts(request):
    profile = _profile(request)

    if not profile or role_of(profile) not in CAN_CREATE:
        return deny("Unauthorized")

    accounts = _visible_accounts(profile).order_by("-created_at", "-user_id")
    manageable_ids = set(_manageable(profile).values_list("user_id", flat=True))
    grantable_ids = set(grant_targets(profile).values_list("user_id", flat=True))

    data = []
    for account in accounts:
        can_manage = account.user_id in manageable_ids
        data.append({
            "user_id": str(account.user_id),
            "id_number": account.id_number,
            "student_name": _full_name(account),
            "email": account.email,
            "role_id": account.role.role_id if account.role else None,
            "office_id": account.office_id,
            "office_name": account.office.office_name if account.office else None,
            "is_active": bool(account.auth_user and account.auth_user.is_active),
            "can_manage": can_manage,
            "can_grant": account.user_id in grantable_ids,
            # Every manageable admin account is directly deactivated by its creator.
            # Student requests use the separate self-request endpoint above.
            "deactivation_mode": "direct" if can_manage else "none",
        })

    return Response(data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_account(request):
    profile = _profile(request)
    if not profile:
        return Response({"error": "Profile not found"}, status=404)

    allowed = CAN_CREATE.get(role_of(profile), [])
    if not allowed:
        return deny("Your account type cannot create other accounts.")

    data = request.data
    try:
        new_role_id = int(data.get("role_id"))
    except (TypeError, ValueError):
        return Response({"error": "Account type is required."}, status=400)
    if new_role_id not in allowed:
        return deny("You are not allowed to create this account type.")

    id_number = str(data.get("id_number") or "").strip()
    full_name = (data.get("student_name") or "").strip()
    email = (data.get("email") or "").strip().lower() or None   # optional -> NULL
    password = data.get("password") or ""

    if not id_number or not full_name or not password:
        return Response({"error": "ID number, name and password are required."}, status=400)
    if not id_number.isdigit() or not (8 <= len(id_number) <= 20):
        return Response({"error": "Invalid ID Number."}, status=400)
    if len(password) < 8:
        return Response({"error": "Password must be at least 8 characters."}, status=400)
    if email:
        if not re.match(r"\S+@\S+\.\S+", email):
            return Response({"error": "Invalid email format."}, status=400)
        if Users.objects.filter(email__iexact=email).exists():
            return Response({"error": "Email already exists."}, status=400)

    try:
        office_id = int(data.get("office_id"))
    except (TypeError, ValueError):
        return Response({"error": "Office is required."}, status=400)
    office = _offices_for(profile, new_role_id).filter(office_id=office_id).first()
    if not office:
        return deny("Office not allowed for this account type.")

    active = Users.objects.filter(auth_user__is_active=True)
    if new_role_id == DEAN and active.filter(role_id=DEAN).exists():
        return Response(
            {"error": "A Dean account is already active. Deactivate it first."}, status=400)
    if new_role_id == CHAIR and active.filter(role_id=CHAIR, office_id=office.office_id).exists():
        return Response(
            {"error": "This office already has an active Chairperson. Deactivate it first."},
            status=400)

    if User.objects.filter(username=id_number).exists() \
            or Users.objects.filter(id_number=int(id_number)).exists():
        return Response({"error": "ID Number already exists."}, status=400)

    role = Roles.objects.filter(role_id=new_role_id).first()
    if not role:
        return Response({"error": "Invalid account type."}, status=400)

    parts = full_name.rsplit(None, 1)
    first_name = parts[0]
    last_name = parts[1] if len(parts) > 1 else ""

    try:
        try:

            permissions = data.get("permissions") or {}

            if not isinstance(permissions, dict):
                return Response(
                    {"error": "Permissions must be an object."},
                    status=400,
                )

            if not all(
                isinstance(value, bool)
                for value in permissions.values()
            ):
                return Response(
                    {"error": "Permission values must be true or false."},
                    status=400,
                )

            with transaction.atomic():

                auth_user = User.objects.create_user(
                    username=id_number,
                    email=email or "",
                    password=password,
                )

                new_profile, _ = Users.objects.get_or_create(
                    auth_user=auth_user,
                    defaults={
                        "id_number": int(id_number)
                    },
                )

                new_profile.id_number = int(id_number)
                new_profile.email = email
                new_profile.first_name = first_name
                new_profile.last_name = last_name
                new_profile.role = role
                new_profile.office = office
                new_profile.created_by = profile
                new_profile.created_at = timezone.now()

                new_profile.save()

                # Save the creator's selected permission restrictions
                # and additional permission grants.
                if permissions:
                    apply_permission_changes(
                        granter=profile,
                        target=new_profile,
                        wanted=permissions,
                    )

        except PermissionError as e:

            return deny(str(e))

        except Exception as e:

            return Response(
                {"error": str(e)},
                status=500,
            )
    except Exception as e:
        return Response({"error": str(e)}, status=500)

    record_admin_audit(
        actor=profile,
        category="account",
        action="account_created",
        object_type="user",
        object_id=new_profile.user_id,
        object_label=f"{new_profile.first_name} {new_profile.last_name}".strip(),
        after_data={
            "id_number": new_profile.id_number,
            "role": (
                new_profile.role.role_name
                if new_profile.role else None
            ),
            "office": (
                new_profile.office.office_name
                if new_profile.office else None
            ),
        },
    )

    return Response(
        {"message": "Account created successfully.", "user_id": str(new_profile.user_id)},
        status=201,
    )

def _active_assignments_for_account(target):
    """
    Find unfinished, non-archived request documents assigned to
    the target account as either assignee or receiver.

    Pending requests are active.
    Rejected requests remain active for 7 days.
    """
    cutoff = timezone.now() - timedelta(days=7)

    return (
        RequestDocuments.objects
        .filter(
            Q(assignee=target) | Q(receiver=target),
            archived=False,
        )
        .filter(
            Q(status__iexact="pending")
            | (
                Q(status__iexact="rejected")
                & Q(updated_at__gte=cutoff)
            )
        )
        .select_related(
            "request",
            "request__procedure",
            "document",
        )
        .distinct()
    )


def _eligible_replacement_candidates(target):
    """
    Replacement must:
    - Be active.
    - Have the same role.
    - Belong to the same office.
    - Not be the account being deactivated.
    - Have permission to view assigned requests and update tracking.
    """
    candidates = (
        Users.objects
        .select_related("role", "office", "auth_user")
        .filter(
            role_id=target.role_id,
            office_id=target.office_id,
            auth_user__is_active=True,
        )
        .exclude(user_id=target.user_id)
        .order_by("first_name", "last_name")
    )

    return [
        candidate
        for candidate in candidates
        if (
            has_perm(candidate, TRACKING_UPDATE)
            and has_perm(candidate, TRACKING_VIEW_ASSIGNED)
        )
    ]

@api_view(["GET"])
@permission_classes([IsAuthenticated])
def account_deactivation_info(request, user_id):
    """
    Return the active assignments and eligible replacements
    for an account the current administrator is authorized to manage.
    """
    profile = _profile(request)

    if not profile or role_of(profile) not in CAN_CREATE:
        return deny("Unauthorized.")

    target = (
        _manageable(profile)
        .filter(user_id=user_id)
        .first()
    )

    if not target:
        return deny("You cannot manage this account.")

    if not target.auth_user or not target.auth_user.is_active:
        return Response(
            {"error": "This account is already inactive."},
            status=400,
        )

    assignments = _active_assignments_for_account(target)

    assignment_data = []

    for item in assignments:
        req = item.request

        procedure_name = None

        if req:
            procedure_name = (
                req.procedure_name_snapshot
                or (
                    req.procedure.procedure_name
                    if req.procedure else None
                )
            )

        document_name = (
            item.document_name_snapshot
            or (
                item.document.document_name
                if item.document else None
            )
            or "Document"
        )

        assignment_data.append({
            "req_doc_id": item.req_doc_id,
            "request_id": req.request_id if req else None,
            "document_name": document_name,
            "procedure_name": procedure_name or "Unknown procedure",
            "status": item.status,
            "reference_code": item.reference_code,
        })

    candidates = _eligible_replacement_candidates(target)

    replacement_data = [
        {
            "user_id": str(candidate.user_id),
            "name": _full_name(candidate),
            "id_number": candidate.id_number,
            "role_id": candidate.role_id,
            "office_name": (
                candidate.office.office_name
                if candidate.office else None
            ),
        }
        for candidate in candidates
    ]

    return Response({
        "target_user_id": str(target.user_id),
        "active_assignments": assignment_data,
        "eligible_replacements": replacement_data,
        "requires_reassignment": len(assignment_data) > 0,
    })

@api_view(["POST"])
@permission_classes([IsAuthenticated])
def set_account_active(request, user_id):

    profile = _profile(request)

    if not profile or role_of(profile) not in CAN_CREATE:
        return deny("Unauthorized.")

    target = (
        _manageable(profile)
        .filter(user_id=user_id)
        .first()
    )

    if not target or not target.auth_user:
        return deny("You cannot manage this account.")

    make_active = request.data.get("active")

    if not isinstance(make_active, bool):
        return Response(
            {"error": "Active must be true or false."},
            status=400,
        )

    # ==========================================
    # REACTIVATION
    # Keep your existing reactivation behavior.
    # ==========================================

    if make_active:

        if target.auth_user.is_active:
            return Response(
                {"error": "This account is already active."},
                status=400,
            )

        others = Users.objects.filter(
            auth_user__is_active=True
        ).exclude(pk=target.pk)

        if target.role_id == DEAN and others.filter(
            role_id=DEAN
        ).exists():

            return Response(
                {"error": "Another Dean is already active."},
                status=400,
            )

        if target.role_id == CHAIR and others.filter(
            role_id=CHAIR,
            office_id=target.office_id,
        ).exists():

            return Response(
                {
                    "error":
                    "Another Chairperson is already active for this office."
                },
                status=400,
            )

        target.auth_user.is_active = True
        target.auth_user.save(update_fields=["is_active"])

        record_admin_audit(
            actor=profile,
            category="account",
            action="account_reactivated",
            object_type="user",
            object_id=target.user_id,
            object_label=f"{target.first_name} {target.last_name}".strip(),
            after_data={
                "is_active": True,
            },
        )

        return Response({
            "message": "Account reactivated successfully.",
            "is_active": True,
        })

    # ==========================================
    # DEACTIVATION VALIDATION
    # ==========================================

    reason = (request.data.get("reason") or "").strip()

    if not reason:
        return Response(
            {"error": "A deactivation reason is required."},
            status=400,
        )

    replacement_user_id = request.data.get(
        "replacement_user_id"
    )

    # ==========================================
    # TRANSACTION
    # Reassignment and deactivation must succeed
    # together, or neither should be saved.
    # ==========================================

    with transaction.atomic():

        target = (
            _manageable(profile)
            .select_for_update()
            .select_related("auth_user", "role", "office")
            .filter(user_id=user_id)
            .first()
        )

        if not target or not target.auth_user:
            return deny("You cannot manage this account.")

        if not target.auth_user.is_active:
            return Response(
                {"error": "This account is already inactive."},
                status=400,
            )

        assignments = list(
            _active_assignments_for_account(target)
            .select_for_update()
        )

        replacement = None
        reassignment_log = []

        # ======================================
        # CHECK ACTIVE ASSIGNMENTS
        # ======================================

        if assignments:

            if not replacement_user_id:
                return Response(
                    {
                        "error": (
                            "This account has active assigned requests. "
                            "Please select an eligible replacement."
                        )
                    },
                    status=400,
                )

            candidates = _eligible_replacement_candidates(target)

            replacement = next(
                (
                    candidate
                    for candidate in candidates
                    if str(candidate.user_id) == str(replacement_user_id)
                ),
                None,
            )

            if not replacement:
                return Response(
                    {
                        "error": (
                            "The selected replacement is not eligible. "
                            "Choose an active account from the same office "
                            "with the required permissions."
                        )
                    },
                    status=400,
                )

            # ==================================
            # REASSIGN ACTIVE REQUEST DOCUMENTS
            # ==================================

            for item in assignments:

                previous_assignee = item.assignee_id
                previous_receiver = item.receiver_id

                changed = False

                if item.assignee_id == target.user_id:
                    item.assignee = replacement
                    changed = True

                if item.receiver_id == target.user_id:
                    item.receiver = replacement
                    changed = True

                if changed:

                    item.save(
                        update_fields=[
                            "assignee",
                            "receiver",
                        ]
                    )

                    reassignment_log.append({
                        "request_document_id": item.req_doc_id,
                        "request_id": (
                            item.request_id
                        ),
                        "previous_assignee": (
                            str(previous_assignee)
                            if previous_assignee else None
                        ),
                        "new_assignee": (
                            str(item.assignee_id)
                            if item.assignee_id else None
                        ),
                        "previous_receiver": (
                            str(previous_receiver)
                            if previous_receiver else None
                        ),
                        "new_receiver": (
                            str(item.receiver_id)
                            if item.receiver_id else None
                        ),
                    })

        # ======================================
        # DEACTIVATE ACCOUNT
        # ======================================

        target.auth_user.is_active = False

        target.auth_user.save(
            update_fields=["is_active"]
        )

        # Invalidate existing authentication tokens.
        Token.objects.filter(
            user=target.auth_user
        ).delete()

        # ======================================
        # AUDIT RECORD
        # ======================================

        audit_details = {
            "action": "Admin account deactivation",
            "actor_user_id": str(profile.user_id),
            "target_user_id": str(target.user_id),
            "replacement_user_id": (
                str(replacement.user_id)
                if replacement else None
            ),
            "reason": reason,
            "reassigned_documents": reassignment_log,
        }

        AccountDeactivationRequests.objects.create(
            target_user=target,
            requested_by=profile,
            approved_by=profile,
            reason=reason,
            status=AccountDeactivationRequests.STATUS_APPROVED,
            remarks=json.dumps(audit_details),
            reviewed_at=timezone.now(),
        )

        record_admin_audit(
            actor=profile,
            category="account",
            action="account_deactivated",
            object_type="user",
            object_id=target.user_id,
            object_label=f"{target.first_name} {target.last_name}".strip(),
            before_data={
                "is_active": True,
            },
            after_data={
                "is_active": False,
            },
            details={
                "reason": reason,
                "reassigned_count": len(reassignment_log),
            },
        )

    return Response({
        "message": (
            "Account deactivated successfully."
        ),
        "is_active": False,
        "reassigned_count": len(reassignment_log),
        "replacement_user_id": (
            str(replacement.user_id)
            if replacement else None
        ),
    })