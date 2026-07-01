"""
Authentication router for Sunrise Note API.
Provides endpoints to check authentication status.
"""

from fastapi import APIRouter

from sunrise_note.utils.encryption import get_secret_from_env

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/status")
async def get_auth_status():
    """
    Check if authentication is enabled.
    Returns whether a password is required to access the API.
    Supports Docker secrets via SUNRISE_NOTE_PASSWORD_FILE.
    """
    auth_enabled = bool(get_secret_from_env("SUNRISE_NOTE_PASSWORD"))

    return {
        "auth_enabled": auth_enabled,
        "message": "Authentication is required"
        if auth_enabled
        else "Authentication is disabled",
    }