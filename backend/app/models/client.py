"""Client model (soft-deletable)."""

from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import SoftDeleteMixin, TimestampMixin

if TYPE_CHECKING:
    from app.models.invoice import Invoice
    from app.models.user import User


class Client(TimestampMixin, SoftDeleteMixin, Base):
    """A customer of a user, invoiced by that user. Soft delete only."""

    __tablename__ = "clients"
    __table_args__ = (
        Index("ix_clients_user_id_is_deleted", "user_id", "is_deleted"),
        Index("ix_clients_user_id_name", "user_id", "name"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    company: Mapped[str | None] = mapped_column(String(200), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(20), nullable=True)
    gstin: Mapped[str | None] = mapped_column(String(15), nullable=True)
    address_line1: Mapped[str | None] = mapped_column(String(255), nullable=True)
    address_line2: Mapped[str | None] = mapped_column(String(255), nullable=True)
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    state: Mapped[str | None] = mapped_column(String(100), nullable=True)
    state_code: Mapped[str] = mapped_column(String(2), nullable=False)
    pincode: Mapped[str | None] = mapped_column(String(6), nullable=True)

    user: Mapped[User] = relationship(back_populates="clients")
    invoices: Mapped[list[Invoice]] = relationship(back_populates="client")

    def __repr__(self) -> str:
        return f"<Client id={self.id} user_id={self.user_id} name={self.name!r}>"
