from django.urls import path
from . import views, views_otp
from .views import NotificationListView
from .views import update_full_process
from .permission_views import permission_defaults, account_permissions
from .chatbot_views import chatbot_ask

urlpatterns = [

    # AUTH
    path('auth/register/', views.register),
    path('auth/login/', views.user_login),
    path('auth/me/', views.me),

    # ADMIN / ACCOUNTS
    path("admin/statistics/", views.admin_statistics),
    #path("admin/transaction-history/", views.admin_transaction_history),
    path("offices/", views.list_offices),
    path("accounts/", views.list_accounts),
    path("accounts/create/", views.create_account),
    path("accounts/", views.list_accounts),
    path("accounts/create/", views.create_account),
    path("admin/transaction-history/", views.admin_transaction_history, name="admin_transaction_history"),
    path("admin/transaction-logs/", views.operational_transaction_logs, name="operational_transaction_logs",),

    # ACCOUNT DEACTIVATION
    path("accounts/<uuid:user_id>/deactivation-info/", views.account_deactivation_info,),
    path("accounts/<uuid:user_id>/active/", views.set_account_active,),
    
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
    path('requests/', views.submit_request),
    path('requests/track/', views.track_requests),
    path('requests/active/', views.active_requests),
    path("search-request/", views.search_request_by_reference),
    path("requests/<int:request_id>/", views.update_request_status),

    # USER
    path("submission-history/", views.user_submission_history),
    path('user/submission-history/', views.user_submission_history),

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

    # PERMISSIONS
    path("permissions/defaults/", permission_defaults, name="permission_defaults"), 
    # path("permissions/defaults/", permission_defaults),
    path("accounts/<uuid:user_id>/permissions/", account_permissions),

    #CHATBOT
    path('chatbot/ask/', chatbot_ask, name='chatbot_ask'),
]
