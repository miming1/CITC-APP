
from django.contrib.auth.models import User
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Users


@receiver(post_save, sender=User)
def create_or_update_user_profile(sender, instance, created, **kwargs):

    # Superadmin accounts do not need CITC-APP profiles.
    if instance.is_superuser:
        return

    username = (instance.username or "").strip()

    email = instance.email.strip() if instance.email else None

    if email == "":
        email = None

    # Application accounts must use numeric usernames.
    if not username.isdigit():
        raise ValueError(
            "CITC-APP application users must have a numeric username "
            "matching their ID number. Django Superadmins are exempt."
        )

    id_number = int(username)

    profile, profile_created = Users.objects.get_or_create(
        auth_user=instance,
        defaults={
            "id_number": id_number,
            "email": email,
            "first_name": instance.first_name,
            "last_name": instance.last_name,
        },
    )

    if not profile_created:
        profile.id_number = id_number
        profile.email = email
        profile.first_name = instance.first_name
        profile.last_name = instance.last_name

        profile.save(
            update_fields=[
                "id_number",
                "email",
                "first_name",
                "last_name",
            ]
        )
