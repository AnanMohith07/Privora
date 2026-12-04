
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

def get_database_url() -> str:
    """Return the configured PostgreSQL URL using the psycopg 3 driver and SSL."""
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is missing from the backend .env file")
    url = make_url(DATABASE_URL).set(drivername="postgresql+psycopg")
    if "sslmode" not in url.query:
        url = url.update_query_dict({"sslmode": "require"})
    return url.render_as_string(hide_password=False)


url = make_url(get_database_url())

engine = create_engine(
    url,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
