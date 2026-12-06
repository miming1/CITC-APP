
"""
CITC-APP permissions: central reference for role and office access.

Rules:
1. ROLE_DEFAULTS defines the permissions each role receives.
2. Office-specific defaults are added by defaults_for().
3. UserPermissions stores additional permission grants only.
4. Interim grants have a start date and end date.
5. Default permissions cannot be unchecked or revoked through this system.
6. A creator can only grant permissions they possess and are authorized to delegate.
7. Tracking updates additionally require the user to be the assignee or receiver.
"""

from django.db.models import Q
from django.utils import timezone
from .models import UserPermissions

STUDENT, OPERATIONAL, DEAN, CHAIR, STAFF, FACULTY = 1, 2, 3, 4, 5, 6
DEAN_OFFICE_ID = 2


# ============================================================
# PERMISSION KEYS
# ============================================================

# Procedures and FAQs
CONTENT_VIEW_ALL = "content.view_all"
CONTENT_VIEW_OWN = "content.view_own"
CONTENT_MANAGE = "content.manage"

# Account management
ACCOUNTS_VIEW_ALL = "accounts.view_all"
ACCOUNTS_VIEW_OFFICE = "accounts.view_office"
ACCOUNTS_CREATE = "accounts.create"
ACCOUNTS_DEACTIVATE = "accounts.deactivate"
ACCOUNTS_GRANT = "accounts.grant"

# Student account management
STUDENTS_VIEW_ALL = "students.view_all"
STUDENT_DEACTIVATION_REQUESTS_VIEW = "students.deactivation_requests.view"
STUDENTS_DEACTIVATE = "students.deactivate"

# Tracked document requests
TRACKING_VIEW_ALL = "tracking.view_all"
TRACKING_VIEW_OFFICE = "tracking.view_office"
TRACKING_VIEW_ASSIGNED = "tracking.view_assigned"
TRACKING_UPDATE = "tracking.update"

# Logs
LOGS_VIEW_ALL = "logs.view_all"
LOGS_VIEW_OFFICE = "logs.view_office"

# Transactions
TRANSACTIONS_VIEW_ALL = "transactions.view_all"
TRANSACTIONS_VIEW_OFFICE = "transactions.view_office"

# Reports
REPORTS_VIEW_ALL = "reports.view_all"
REPORTS_VIEW_OFFICE = "reports.view_office"


# ============================================================
# PERMISSION LABELS
# ============================================================

LABELS = {
    CONTENT_VIEW_ALL: "View procedures and FAQs (all departments)",
    CONTENT_VIEW_OWN: "View procedures and FAQs (own department)",
    CONTENT_MANAGE: "Create, update, and delete procedures and FAQs",

    ACCOUNTS_VIEW_ALL: "View all administrative accounts",
    ACCOUNTS_VIEW_OFFICE: "View accounts in own office",
    ACCOUNTS_CREATE: "Create accounts within authorized level",
    ACCOUNTS_DEACTIVATE: "Deactivate/reactivate accounts within authorized level",
    ACCOUNTS_GRANT: "Assign additional permissions to authorized accounts",
    STUDENTS_DEACTIVATE: "Handle student account deactivation",

    STUDENTS_VIEW_ALL: "View all student accounts",
    STUDENT_DEACTIVATION_REQUESTS_VIEW: "View student account deactivation requests",
    STUDENTS_DEACTIVATE: "Handle student account deactivation",

    TRACKING_VIEW_ALL: "View tracked requests (all offices)",
    TRACKING_VIEW_OFFICE: "View tracked requests (own office)",
    TRACKING_VIEW_ASSIGNED: "View tracked requests assigned to the user",
    TRACKING_UPDATE: "Update tracked requests (assignee/receiver only)",

    LOGS_VIEW_ALL: "View system logs (college-wide)",
    LOGS_VIEW_OFFICE: "View system logs (own office)",

    TRANSACTIONS_VIEW_ALL: "View transactions (college-wide)",
    TRANSACTIONS_VIEW_OFFICE: "View transactions (own office)",

    REPORTS_VIEW_ALL: "View reports (college-wide)",
    REPORTS_VIEW_OFFICE: "View reports (own office)",
}


# Used to keep checklist output in a predictable order.
PERMISSION_ORDER = list(LABELS.keys())


# ============================================================
# DEFAULT PERMISSIONS
# ============================================================

ROLE_DEFAULTS = {
    # Operational Admin
    OPERATIONAL: {
        CONTENT_VIEW_ALL,
        CONTENT_MANAGE,

        ACCOUNTS_VIEW_ALL,
        ACCOUNTS_CREATE,
        ACCOUNTS_DEACTIVATE,
        ACCOUNTS_GRANT,

        STUDENTS_VIEW_ALL,
        STUDENT_DEACTIVATION_REQUESTS_VIEW,
        STUDENTS_DEACTIVATE,

        TRACKING_VIEW_ALL,

        LOGS_VIEW_ALL,
        TRANSACTIONS_VIEW_ALL,
        REPORTS_VIEW_ALL,
    },

    # Dean
    DEAN: {
        CONTENT_VIEW_ALL,
        CONTENT_MANAGE,

        ACCOUNTS_VIEW_ALL,
        ACCOUNTS_CREATE,
        ACCOUNTS_DEACTIVATE,
        ACCOUNTS_GRANT,

        TRACKING_VIEW_OFFICE,
        TRACKING_UPDATE,

        LOGS_VIEW_OFFICE,
        TRANSACTIONS_VIEW_OFFICE,
        REPORTS_VIEW_OFFICE,
    },

    # Chairperson
    CHAIR: {
        CONTENT_VIEW_OWN,

        ACCOUNTS_VIEW_OFFICE,
        ACCOUNTS_CREATE,
        ACCOUNTS_DEACTIVATE,
        ACCOUNTS_GRANT,

        TRACKING_VIEW_OFFICE,
        TRACKING_UPDATE,

        LOGS_VIEW_OFFICE,
        TRANSACTIONS_VIEW_OFFICE,
        REPORTS_VIEW_OFFICE,
    },

    # Staff
    STAFF: {
        CONTENT_VIEW_OWN,

        TRACKING_VIEW_OFFICE,
        TRACKING_UPDATE,

        LOGS_VIEW_OFFICE,
        TRANSACTIONS_VIEW_OFFICE,
        REPORTS_VIEW_OFFICE,
    },

    # Faculty
    FACULTY: {
        CONTENT_VIEW_OWN,

        TRACKING_VIEW_ASSIGNED,
        TRACKING_UPDATE,
    },
}


# Dean's Office Staff (role 5, office 2)
# receive the same content-management access as the Dean.
DEANS_OFFICE_STAFF_EXTRA = {
    CONTENT_VIEW_ALL,
    CONTENT_MANAGE,
}


# ============================================================
# ADDITIONAL PERMISSIONS THAT MAY BE DELEGATED
# ============================================================

# These are optional permissions, not role defaults.
#
# A creator can only grant a permission if:
# 1. It is listed here.
# 2. The creator already possesses it.
# 3. The creator has ACCOUNTS_GRANT.
#
# Account-management and content-management permissions are
# deliberately excluded.

DELEGABLE = [
    TRACKING_VIEW_OFFICE,
    LOGS_VIEW_OFFICE,
    TRANSACTIONS_VIEW_OFFICE,
    REPORTS_VIEW_OFFICE,
]

# Default permissions that an authorized administrator may restrict.
# Critical account-management and content-management permissions
# remain protected.

RESTRICTABLE_DEFAULTS = {
    CONTENT_VIEW_OWN,
    TRACKING_VIEW_OFFICE,
    TRACKING_VIEW_ASSIGNED,
    TRACKING_UPDATE,
    LOGS_VIEW_OFFICE,
    TRANSACTIONS_VIEW_OFFICE,
    REPORTS_VIEW_OFFICE,
}
# ============================================================
# ROLE AND DEFAULT HELPERS
# ============================================================

def role_of(p):
    return getattr(p.role, "role_id", None)


def defaults_for(role_id, office_id):
    perms = set(ROLE_DEFAULTS.get(role_id, set()))

    if role_id == STAFF and office_id == DEAN_OFFICE_ID:
        perms |= DEANS_OFFICE_STAFF_EXTRA

    return perms


def default_permissions(p):
    return defaults_for(role_of(p), p.office_id)


# ============================================================
# EFFECTIVE PERMISSIONS
# ============================================================
def effective_permissions(p):
    now = timezone.now()
    base = set(default_permissions(p))

    rows = UserPermissions.objects.filter(user=p).filter(
        Q(starts_at__isnull=True) | Q(starts_at__lte=now),
        Q(ends_at__isnull=True) | Q(ends_at__gte=now),
    )

    grants = {
        row.permission
        for row in rows
        if row.effect == "grant"
    }

    revoked = {
        row.permission
        for row in rows
        if row.effect == "revoke"
    }

    return (base | grants) - revoked

def has_perm(p, key):
    return key in effective_permissions(p)


# ============================================================
# PROCEDURES AND FAQS
# ============================================================

def has_global_scope(p):
    return has_perm(p, CONTENT_VIEW_ALL)


def sees_all(p):
    return role_of(p) == STUDENT or has_global_scope(p)


def can_edit_procedures(p):
    return has_perm(p, CONTENT_MANAGE)


def owns_procedure(p, procedure_id):
    from .models import OfficeProcedures

    return OfficeProcedures.objects.filter(
        office_id=p.office_id,
        procedure_id=procedure_id,
    ).exists()


def can_edit_procedure(p, procedure_id):
    if not can_edit_procedures(p):
        return False

    return has_global_scope(p) or owns_procedure(p, procedure_id)


# ============================================================
# TRACKED DOCUMENT REQUESTS
# ============================================================

def visible_request_documents(p):
    """Return RequestDocuments this user may view."""

    from .models import ProcedureDocuments, RequestDocuments

    if has_perm(p, TRACKING_VIEW_ALL):
        return RequestDocuments.objects.all()

    cond = Q()

    if has_perm(p, TRACKING_VIEW_OFFICE) and p.office_id:
        cond |= Q(
            document_id__in=ProcedureDocuments.objects.filter(
                office_id=p.office_id
            ).values("document_id")
        )

    if has_perm(p, TRACKING_VIEW_ASSIGNED):
        cond |= Q(assignee=p) | Q(receiver=p)

    if cond:
        return RequestDocuments.objects.filter(cond)

    return RequestDocuments.objects.none()


def can_update_tracking(p, req_doc):
    """
    Updating requires BOTH:
    1. tracking.update permission
    2. User is the assignee or receiver.
    """

    return (
        has_perm(p, TRACKING_UPDATE)
        and p.pk in (req_doc.assignee_id, req_doc.receiver_id)
    )


# ============================================================
# PERMISSION GRANTING SCOPE
# ============================================================
def grant_targets(p):
    """
    Return accounts whose permissions this user may manage.

    Operational Admin:
        Dean accounts.

    Dean:
        All Chairpersons in department offices.
        All Staff in the Dean's Office.
        Faculty in department offices for interim arrangements.

    Chairperson:
        All Staff and Faculty in their own office.
    """
    from .models import Users

    qs = Users.objects.select_related(
        "role",
        "office",
        "auth_user",
    )

    if not has_perm(p, ACCOUNTS_GRANT):
        return qs.none()

    role = role_of(p)

    # OPERATIONAL ADMIN
    if role == OPERATIONAL:
        return qs.filter(
            role_id=DEAN,
            office_id=DEAN_OFFICE_ID,
        )

    # DEAN
    if role == DEAN:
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
            |
            Q(
                role_id=FACULTY,
                office_id__in=(3, 4, 5, 6),
            )
        )

    # CHAIRPERSON
    if role == CHAIR:

        if not p.office_id:
            return qs.none()

        return qs.filter(
            role_id__in=(STAFF, FACULTY),
            office_id=p.office_id,
        )

    return qs.none()

# ============================================================
# DELEGATION RULES
# ============================================================

def can_delegate(granter, key):
    return (
        key in DELEGABLE
        and has_perm(granter, key)
        and has_perm(granter, ACCOUNTS_GRANT)
    )


# ============================================================
# CHECKLIST GENERATION
# ============================================================
def _build_checklist(granter, base, effective=None):

    effective = set(
        effective if effective is not None else base
    )

    available = set(base)

    for key in DELEGABLE:
        if can_delegate(granter, key):
            available.add(key)

    result = []

    for key in PERMISSION_ORDER:

        if key not in available:
            continue

        is_default = key in base

        can_toggle = (
            (is_default and key in RESTRICTABLE_DEFAULTS)
            or (
                not is_default
                and can_delegate(granter, key)
            )
        )

        result.append({
            "key": key,
            "label": LABELS[key],
            "default": is_default,
            "enabled": key in effective,
            "can_toggle": can_toggle,
            "is_additional": not is_default,
        })

    return result

def checklist_defaults(granter, role_id, office_id):
    """Checklist for the Create Account form."""

    base = defaults_for(role_id, office_id)

    return _build_checklist(
        granter=granter,
        base=base,
        effective=base,
    )


def checklist_for(granter, target):
    """Checklist for an existing account."""

    base = default_permissions(target)
    effective = effective_permissions(target)

    return _build_checklist(
        granter=granter,
        base=base,
        effective=effective,
    )


# ============================================================
# APPLY ADDITIONAL PERMISSION GRANTS
# ============================================================
def apply_permission_changes(
    granter,
    target,
    wanted,
    starts_at=None,
    ends_at=None,
    note=None,
):

    base = default_permissions(target)
    is_interim = bool(starts_at or ends_at)

    for key, enabled in wanted.items():

        if is_interim and key in base:
            raise PermissionError(
                "Interim grants cannot change default permissions."
            )

        if key in base:

            if key not in RESTRICTABLE_DEFAULTS:
                if not enabled:
                    raise PermissionError(
                        f"'{key}' is a protected default permission."
                    )
                continue

            # A restrictable default is enabled by default.
            # Save a permanent revocation when unchecked.
            if enabled:

                UserPermissions.objects.filter(
                    user=target,
                    permission=key,
                    effect="revoke",
                    starts_at__isnull=True,
                    ends_at__isnull=True,
                ).delete()

            else:

                UserPermissions.objects.filter(
                    user=target,
                    permission=key,
                    effect="revoke",
                    starts_at__isnull=True,
                    ends_at__isnull=True,
                ).delete()

                UserPermissions.objects.create(
                    user=target,
                    permission=key,
                    effect="revoke",
                    granted_by=granter,
                    starts_at=None,
                    ends_at=None,
                    note=note,
                )

            continue

        # Non-default permissions must be delegable.
        if key not in DELEGABLE:
            raise PermissionError(
                f"'{key}' is not an assignable permission."
            )

        if not can_delegate(granter, key):
            raise PermissionError(
                f"You cannot assign '{key}'."
            )

        if is_interim and not enabled:
            raise PermissionError(
                "Interim permissions can only add permissions."
            )

        if (
            role_of(granter) == DEAN
            and role_of(target) == FACULTY
            and not is_interim
        ):
            raise PermissionError(
                "Deans can only grant additional permissions "
                "to Faculty accounts temporarily."
            )

        if enabled:

            if not is_interim:

                exists = UserPermissions.objects.filter(
                    user=target,
                    permission=key,
                    effect="grant",
                    starts_at__isnull=True,
                    ends_at__isnull=True,
                ).exists()

                if exists:
                    continue

            UserPermissions.objects.create(
                user=target,
                permission=key,
                effect="grant",
                granted_by=granter,
                starts_at=starts_at,
                ends_at=ends_at,
                note=note,
            )

        else:

            UserPermissions.objects.filter(
                user=target,
                permission=key,
                effect="grant",
                starts_at__isnull=True,
                ends_at__isnull=True,
            ).delete()

    if hasattr(target, "_perms_cache"):
        delattr(target, "_perms_cache")