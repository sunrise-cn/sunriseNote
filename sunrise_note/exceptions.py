class SunriseNoteError(Exception):
    """Base exception class for Sunrise Note errors."""

    pass


class DatabaseOperationError(SunriseNoteError):
    """Raised when a database operation fails."""

    pass


class UnsupportedTypeException(SunriseNoteError):
    """Raised when an unsupported type is provided."""

    pass


class InvalidInputError(SunriseNoteError):
    """Raised when invalid input is provided."""

    pass


class NotFoundError(SunriseNoteError):
    """Raised when a requested resource is not found."""

    pass


class AuthenticationError(SunriseNoteError):
    """Raised when there's an authentication problem."""

    pass


class ConfigurationError(SunriseNoteError):
    """Raised when there's a configuration problem."""

    pass


class ExternalServiceError(SunriseNoteError):
    """Raised when an external service (e.g., AI model) fails."""

    pass


class RateLimitError(SunriseNoteError):
    """Raised when a rate limit is exceeded."""

    pass


class FileOperationError(SunriseNoteError):
    """Raised when a file operation fails."""

    pass


class NetworkError(SunriseNoteError):
    """Raised when a network operation fails."""

    pass


class NoTranscriptFound(SunriseNoteError):
    """Raised when no transcript is found for a video."""

    pass
