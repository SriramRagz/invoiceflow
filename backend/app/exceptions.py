"""Custom application exceptions.

Services raise these; ``app.main`` maps them to the standard error body
``{"error": {"code": ..., "message": ...}}`` with the matching HTTP status.
"""


class AppException(Exception):
    """Base class for all expected, client-facing application errors."""

    def __init__(
        self, message: str, code: str = "APP_ERROR", status_code: int = 400
    ) -> None:
        """
        Create an application error.

        Args:
            message: Human-readable error message returned to the client
            code: Machine-readable error code (e.g. "NOT_FOUND")
            status_code: HTTP status code to respond with
        """
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class NotFoundError(AppException):
    """Resource does not exist or does not belong to the current user (404)."""

    def __init__(self, message: str = "Resource not found") -> None:
        """Create a 404 NOT_FOUND error."""
        super().__init__(message, code="NOT_FOUND", status_code=404)


class ConflictError(AppException):
    """Request conflicts with the current state of a resource (409)."""

    def __init__(self, message: str = "Conflict") -> None:
        """Create a 409 CONFLICT error."""
        super().__init__(message, code="CONFLICT", status_code=409)


class BadRequestError(AppException):
    """Request is semantically invalid for business reasons (400)."""

    def __init__(self, message: str = "Bad request") -> None:
        """Create a 400 BAD_REQUEST error."""
        super().__init__(message, code="BAD_REQUEST", status_code=400)


class UnauthorizedError(AppException):
    """Missing or invalid credentials (401)."""

    def __init__(self, message: str = "Not authenticated") -> None:
        """Create a 401 UNAUTHORIZED error."""
        super().__init__(message, code="UNAUTHORIZED", status_code=401)


class ServiceUnavailableError(AppException):
    """A required external service is not configured or unavailable (503)."""

    def __init__(self, message: str = "Service unavailable") -> None:
        """Create a 503 SERVICE_UNAVAILABLE error."""
        super().__init__(message, code="SERVICE_UNAVAILABLE", status_code=503)


class EmailDeliveryError(AppException):
    """Sending an email via SMTP failed (502)."""

    def __init__(self, message: str = "Failed to send email") -> None:
        """Create a 502 EMAIL_FAILED error."""
        super().__init__(message, code="EMAIL_FAILED", status_code=502)
