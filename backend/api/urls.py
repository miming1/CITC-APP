from django.urls import path
from . import views, views_otp, special_request_views
from .views import NotificationListView
from .views import update_full_process
from . import views, special_request_views
from . import permission_views

urlpatterns = [

    # AUTH
    path('auth/register/', views.register),
    path('auth/login/', views.user_login),
    path('auth/me/', views.me),

    # ADMIN / ACCOUNTS
    path("admin/statistics/", views.admin_statistics),
    path("admin/transaction-history/", views.admin_transaction_history, name="admin-transaction-history"),
    path("offices/", views.list_offices),
    path("accounts/", views.list_accounts),
    path("accounts/create/", views.create_account),
    path("accounts/<uuid:user_id>/active/", views.set_account_active),
    path("special-request/office-accounts/", special_request_views.special_request_office_accounts),
    
    # ACCOUNT DEACTIVATION REQUESTS
    path("deactivation-requests/", views.list_deactivation_requests),
    path("deactivation-requests/create/", views.create_deactivation_request),
    path("deactivation-requests/<int:request_id>/review/", views.review_deactivation_request),

    # PROCEDURES
    path('procedures/', views.get_procedures),
    path('procedures/<int:pk>/', views.update_procedure),
    path('procedures/<int:pk>/delete/', views.delete_procedure),
    path("process/<int:procedure_id>/save/", update_full_process, name="update_full_process"),
    path('process/create/', views.create_full_process),
    path('process/<int:procedure_id>/', views.get_process_screen),
    path('process/<int:procedure_id>/documents/', views.get_procedure_documents),
    path('process/<int:procedure_id>/offices/', views.get_procedure_offices),
    path("assignable-procedure-offices/", views.get_assignable_procedure_offices, name="assignable-procedure-offices"),
    path("offices/procedures/", views.get_offices_with_procedures, name="offices-with-procedures"),

    # FAQS
    path('faq-categories/', views.get_faq_categories),
    path('faqs/', views.get_faqs),
    path('faqs/<int:pk>/', views.update_faq),
    path('faqs/<int:pk>/delete/', views.delete_faq),
    path('faqs/create/', views.create_faq),

    # REQUESTS
    path('requests/', special_request_views.submit_regular_request),
    path('requests/track/', special_request_views.track_requests),
    path('requests/active/', special_request_views.active_requests),
    path("search-request/", special_request_views.search_request_by_reference),
    path("requests/<int:request_id>/", special_request_views.update_request_status),
    path("special-request/offices/", special_request_views.special_request_offices),
    path("special-requests/", special_request_views.special_requests),
    path("special-requests/<int:request_id>/", special_request_views.update_special_request),
    path("check-request/", special_request_views.check_request),
    path("admin/transaction-history/", views.admin_transaction_history, name="admin-transaction-history"),
    path("admin/transaction-logs/", views.operational_transaction_logs, name="operational-transaction-logs"),

    # USER
    path("submission-history/", special_request_views.user_submission_history),
    path('user/submission-history/', special_request_views.user_submission_history),

    # PROFILE
    path('auth/update-profile/', views.update_profile),
    path("notifications/", NotificationListView.as_view(), name="notifications"),
    path("notifications/read/", views.mark_notifications_read),
    path("verify-password/", views.verify_password, name="verify-password"),

    # OTP AUTH
    path('auth/send-signup-otp/', views_otp.send_signup_otp),
    path('auth/verify-signup-otp/', views_otp.verify_signup_otp),
    path('auth/forgot-password/', views_otp.forgot_password),
    path('auth/verify-otp/', views_otp.verify_reset_otp),
    path('auth/reset-password/', views_otp.reset_password),

    path("accounts/<uuid:user_id>/permissions/", permission_views.account_permissions, name="account-permissions"),
]
