"""FastAPI application entry point: middleware, error handlers, routers."""

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.exceptions import AppException
from app.rate_limit import limiter
from app.routers import auth, clients, dashboard, invoices
from app.routers import settings as settings_router

logger = logging.getLogger(__name__)

API_PREFIX = "/api/v1"

_HTTP_CODES: dict[int, str] = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    500: "INTERNAL_ERROR",
    502: "BAD_GATEWAY",
    503: "SERVICE_UNAVAILABLE",
}


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: list[Any] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    """
    Build a JSON response in the standard error format.

    Args:
        status_code: HTTP status code
        code: Machine-readable error code
        message: Human-readable message
        details: Optional extra details (e.g. validation errors)
        headers: Optional response headers

    Returns:
        JSONResponse with body ``{"error": {"code", "message"[, "details"]}}``
    """
    error: dict[str, Any] = {"code": code, "message": message}
    if details is not None:
        error["details"] = details
    return JSONResponse(
        status_code=status_code,
        content=jsonable_encoder({"error": error}),
        headers=headers,
    )


app = FastAPI(title=settings.APP_NAME, version="1.0.0")
app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException) -> JSONResponse:
    """Map custom application exceptions to the error format."""
    return error_response(exc.status_code, exc.code, exc.message)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(
    request: Request, exc: StarletteHTTPException
) -> JSONResponse:
    """Map FastAPI/Starlette HTTP exceptions (incl. 404/405 routing) to the error format."""
    code = _HTTP_CODES.get(exc.status_code, "HTTP_ERROR")
    message = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
    headers = getattr(exc, "headers", None)
    return error_response(exc.status_code, code, message, headers=headers)


def _format_validation_error(err: dict[str, Any]) -> str:
    """Render one Pydantic validation error as ``field.path: message``."""
    loc = [
        str(p)
        for p in err.get("loc", ())
        if p not in ("body", "query", "path", "header")
    ]
    field = ".".join(loc)
    msg = str(err.get("msg", "Invalid value"))
    return f"{field}: {msg}" if field else msg


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Map request validation errors to 422 VALIDATION_ERROR with a readable message."""
    errors = list(exc.errors())
    message = (
        "; ".join(_format_validation_error(e) for e in errors) or "Validation error"
    )
    details = [
        {"loc": list(e.get("loc", ())), "msg": e.get("msg"), "type": e.get("type")}
        for e in errors
    ]
    return error_response(422, "VALIDATION_ERROR", message, details=details)


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    """Map slowapi rate-limit errors to 429 in the error format."""
    response = error_response(429, "RATE_LIMITED", f"Rate limit exceeded: {exc.detail}")
    view_limit = getattr(request.state, "view_rate_limit", None)
    if view_limit is not None:
        response = request.app.state.limiter._inject_headers(response, view_limit)
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Log unexpected errors and return a generic 500 without leaking internals."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return error_response(500, "INTERNAL_ERROR", "Internal server error")


@app.get("/health", tags=["health"])
async def health() -> dict[str, str]:
    """Liveness check."""
    return {"status": "healthy"}


app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(settings_router.router, prefix=API_PREFIX)
app.include_router(clients.router, prefix=API_PREFIX)
app.include_router(invoices.router, prefix=API_PREFIX)
app.include_router(dashboard.router, prefix=API_PREFIX)
