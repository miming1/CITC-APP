from rest_framework import serializers
from django.contrib.auth.models import User
from datetime import timedelta
from django.utils import timezone

from .models import (
    Notifications,
    Procedures,
    ProcedureSteps,
    ProcedureDocuments,
    Requirements,
    Faqs,
    FaqCategories,
    Requests,
    RequestDocuments,
    OfficeProcedures,
    Roles,
    Users
)


# =========================
# AUTH / USERS
# =========================

class AuthUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password']
        extra_kwargs = {
            'password': {
                'write_only': True
            }
        }


    def create(self, validated_data):
        return User.objects.create_user(**validated_data)



class AppUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = Users
        fields = '__all__'



class RoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Roles
        fields = '__all__'



class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notifications
        fields = [
            "notification_id",
            "message",
            "is_read",
            "created_at",
            "request",
        ]



# =========================
# PROCEDURE SYSTEM
# =========================

class ProcedureSerializer(serializers.ModelSerializer):

    requirements = serializers.SerializerMethodField()


    class Meta:
        model = Procedures
        fields = [
            "procedure_id",
            "procedure_name",
            "description",
            "created_at",
            "updated_at",
            "requirements",
        ]


    def get_requirements(self, obj):

        data = []


        requirements = Requirements.objects.filter(
            procedure=obj
        )


        for requirement in requirements:


            is_document = ProcedureDocuments.objects.filter(
                procedure=obj,
                document__document_name__iexact=requirement.requirement_name
            ).exists()


            data.append({
                "requirement_id": requirement.requirement_id,
                "requirement_name": requirement.requirement_name,
                "is_document": is_document,
            })


        return data



class ProcedureStepSerializer(serializers.ModelSerializer):

    class Meta:
        model = ProcedureSteps
        fields = [
            'step_id',
            'step_number',
            'step_description',
            'office_location',
            'reference_link'
        ]



class RequirementSerializer(serializers.ModelSerializer):

    class Meta:
        model = Requirements
        fields = [
            "requirement_id",
            "procedure",
            "requirement_name"
        ]



class ProcedureDocumentSerializer(serializers.ModelSerializer):

    class Meta:
        model = ProcedureDocuments
        fields = '__all__'



# =========================
# FAQ SYSTEM
# =========================

class FAQCategorySerializer(serializers.ModelSerializer):

    class Meta:
        model = FaqCategories
        fields = '__all__'



class FAQSerializer(serializers.ModelSerializer):

    class Meta:
        model = Faqs
        fields = '__all__'



# =========================
# REQUEST SYSTEM
# =========================

class RequestDocumentSerializer(serializers.ModelSerializer):
    document_name = serializers.SerializerMethodField()

    class Meta:
        model = RequestDocuments
        fields = [
            "req_doc_id",
            "request",
            "document",
            "document_name",
            "document_name_snapshot",
            "quantity",
            "tracking_number",
            "reference_code",
            "status",
            "updated_by",
            "updated_by_id_snapshot",
            "updated_at",
            "remarks",
        ]

    def get_document_name(self, obj):
        if obj.document:
            return obj.document.document_name
        return obj.document_name_snapshot


class RequestSerializer(serializers.ModelSerializer):
    attachments = RequestDocumentSerializer(
        source="requestdocuments_set",
        many=True,
        read_only=True,
    )

    class Meta:
        model = Requests
        fields = "__all__"


class ActiveRequestSerializer(serializers.ModelSerializer):
    procedure_name = serializers.SerializerMethodField()
    office_name = serializers.SerializerMethodField()
    student_name = serializers.SerializerMethodField()
    id_number = serializers.SerializerMethodField()
    program = serializers.SerializerMethodField()
    year_level = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()
    document_name = serializers.SerializerMethodField()
    days_remaining = serializers.SerializerMethodField()
    request_type = serializers.CharField(read_only=True)
    special_request_data = serializers.JSONField(read_only=True)

    attachments = RequestDocumentSerializer(
        source="requestdocuments_set",
        many=True,
        read_only=True,
    )

    class Meta:
        model = Requests
        fields = [
            "request_id",
            "request_type",
            "procedure_name",
            "office_name",
            "student_name",
            "id_number",
            "program",
            "year_level",
            "email",
            "attachments",
            "document_name",
            "reference_code",
            "status",
            "remarks",
            "days_remaining",
            "created_at",
            "updated_at",
            "special_request_data",
        ]

    def get_procedure_name(self, obj):
        if obj.request_type == "special":
            return obj.procedure_name_snapshot

        if obj.procedure_id:
            return obj.procedure.procedure_name

        return obj.procedure_name_snapshot

    def get_office_name(self, obj):
        if obj.office_id:
            return obj.office.office_name

        if obj.procedure_id:
            assignment = (
                OfficeProcedures.objects
                .select_related("office")
                .filter(procedure=obj.procedure)
                .first()
            )

            if assignment and assignment.office:
                return assignment.office.office_name

        return None

    def get_student_name(self, obj):
        if obj.request_type == "special" or not obj.user_id:
            return None

        return f"{obj.user.first_name} {obj.user.last_name}".strip()

    def get_id_number(self, obj):
        if obj.request_type == "special" or not obj.user_id:
            return None

        return obj.user.id_number

    def get_program(self, obj):
        if obj.request_type == "special" or not obj.user_id:
            return None

        return obj.user.program

    def get_year_level(self, obj):
        if obj.request_type == "special" or not obj.user_id:
            return None

        return obj.user.year_level

    def get_email(self, obj):
        if obj.request_type == "special" or not obj.user_id:
            return None

        return obj.user.email

    def get_document_name(self, obj):
        if obj.request_type == "special":
            return obj.procedure_name_snapshot

        names = []

        for attachment in obj.requestdocuments_set.all():
            if attachment.document_id:
                names.append(attachment.document.document_name)
            elif attachment.document_name_snapshot:
                names.append(attachment.document_name_snapshot)

        return ", ".join(names) if names else None

    def get_days_remaining(self, obj):
        if obj.request_type == "special":
            return None

        if (obj.status or "").lower() != "rejected":
            return None

        rejected_dates = [
            item.rejected_at
            for item in obj.requestdocuments_set.all()
            if item.rejected_at
        ]

        if not rejected_dates:
            return None

        expiry_date = max(rejected_dates) + timedelta(days=7)

        remaining = (
            expiry_date - timezone.now()
        ).days

        return max(remaining, 0)
