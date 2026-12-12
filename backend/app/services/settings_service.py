"""Business profile service: read and upsert the current user's profile."""

import logging

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.exceptions import NotFoundError
from app.models import BusinessProfile
from app.schemas.settings import BusinessProfileUpdate

logger = logging.getLogger(__name__)


def get_profile(db: Session, user_id: int) -> BusinessProfile | None:
    """
    Fetch the business profile belonging to a user.

    Args:
        db: Database session
        user_id: Owner's user ID

    Returns:
        The user's BusinessProfile, or None if not set up yet
    """
    return db.scalars(
        select(BusinessProfile).where(BusinessProfile.user_id == user_id)
    ).one_or_none()


def get_profile_or_404(db: Session, user_id: int) -> BusinessProfile:
    """
    Fetch the user's business profile or raise 404.

    Args:
        db: Database session
        user_id: Owner's user ID

    Returns:
        The user's BusinessProfile

    Raises:
        NotFoundError: If the user has no business profile
    """
    profile = get_profile(db, user_id)
    if profile is None:
        raise NotFoundError("Business profile not set up")
    return profile


def _apply(profile: BusinessProfile, data: BusinessProfileUpdate) -> None:
    """Copy validated request fields onto the ORM object."""
    for field, value in data.model_dump().items():
        setattr(profile, field, value)


def upsert_profile(
    db: Session, user_id: int, data: BusinessProfileUpdate
) -> BusinessProfile:
    """
    Create or fully replace the user's business profile.

    Args:
        db: Database session
        user_id: Owner's user ID
        data: Validated profile fields

    Returns:
        The saved BusinessProfile
    """
    profile = get_profile(db, user_id)
    created = profile is None
    if profile is None:
        profile = BusinessProfile(user_id=user_id)
        db.add(profile)
    _apply(profile, data)
    try:
        db.commit()
    except IntegrityError:
        # Concurrent first-time PUT for the same user hit the unique user_id
        # constraint: retry as an update of the row that won the race.
        db.rollback()
        profile = get_profile_or_404(db, user_id)
        _apply(profile, data)
        db.commit()
        created = False
    db.refresh(profile)
    logger.info(
        "Business profile %s for user_id=%s",
        "created" if created else "updated",
        user_id,
    )
    return profile
