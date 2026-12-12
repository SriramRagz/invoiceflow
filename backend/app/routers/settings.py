"""Business profile endpoints: GET/PUT /settings."""

from fastapi import APIRouter

from app.dependencies import CurrentUser, DbSession
from app.models import BusinessProfile
from app.schemas.common import ErrorResponse
from app.schemas.settings import BusinessProfileResponse, BusinessProfileUpdate
from app.services import settings_service

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get(
    "",
    response_model=BusinessProfileResponse,
    responses={401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}},
)
def get_settings(current_user: CurrentUser, db: DbSession) -> BusinessProfile:
    """Return the current user's business profile (404 if not set up)."""
    return settings_service.get_profile_or_404(db, current_user.id)


@router.put(
    "",
    response_model=BusinessProfileResponse,
    responses={401: {"model": ErrorResponse}, 422: {"model": ErrorResponse}},
)
def put_settings(
    data: BusinessProfileUpdate, current_user: CurrentUser, db: DbSession
) -> BusinessProfile:
    """Create or replace the current user's business profile."""
    return settings_service.upsert_profile(db, current_user.id, data)
