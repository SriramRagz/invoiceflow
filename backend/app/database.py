"""Database engine, session factory and declarative base (SQLAlchemy 2.0)."""

from collections.abc import Generator

from sqlalchemy import URL, MetaData, create_engine, make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings

# Deterministic constraint names so Alembic migrations are stable and reversible.
NAMING_CONVENTION: dict[str, str] = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Declarative base class for all ORM models."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def resolve_database_url(raw_url: str) -> URL:
    """
    Pin a bare ``postgresql://`` URL to the psycopg2 driver.

    SQLAlchemy 2.1 maps ``postgresql://`` to psycopg 3, but the project installs
    psycopg2-binary. URLs that already name a driver are returned unchanged.

    Args:
        raw_url: Database URL from settings.

    Returns:
        A SQLAlchemy URL object with an explicit driver.
    """
    url = make_url(raw_url)
    if url.drivername == "postgresql":
        url = url.set(drivername="postgresql+psycopg2")
    return url


DATABASE_URL: URL = resolve_database_url(settings.DATABASE_URL)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)


def get_db() -> Generator[Session, None, None]:
    """
    Yield a database session and always close it afterwards.

    Yields:
        An open SQLAlchemy Session.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
