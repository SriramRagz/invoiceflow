"""Shared schemas: pagination envelope, pagination params and the error body."""

from typing import Annotated, Generic, TypeVar

from fastapi import Query
from pydantic import BaseModel

T = TypeVar("T")


class Paginated(BaseModel, Generic[T]):
    """Paginated list envelope: ``{items, total, page, page_size}``."""

    items: list[T]
    total: int
    page: int
    page_size: int


class ErrorDetail(BaseModel):
    """Inner error object."""

    code: str
    message: str


class ErrorResponse(BaseModel):
    """Standard error body: ``{"error": {"code": ..., "message": ...}}``."""

    error: ErrorDetail


class PaginationParams:
    """Query-parameter dependency for ``?page=&page_size=``."""

    def __init__(
        self,
        page: Annotated[int, Query(ge=1, description="1-based page number")] = 1,
        page_size: Annotated[
            int, Query(ge=1, le=100, description="Items per page")
        ] = 20,
    ) -> None:
        """
        Capture pagination parameters.

        Args:
            page: 1-based page number (>= 1)
            page_size: Number of items per page (1..100)
        """
        self.page = page
        self.page_size = page_size

    @property
    def offset(self) -> int:
        """Row offset for the current page."""
        return (self.page - 1) * self.page_size

    @property
    def limit(self) -> int:
        """Row limit for the current page."""
        return self.page_size
