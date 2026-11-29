
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is missing from the backend .env file")

# Use the installed psycopg 3 driver.
url = make_url(DATABASE_URL).set(drivername="postgresql+psycopg")

# Supabase PostgreSQL requires SSL.
if "sslmode" not in url.query:
    url = url.update_query_dict({"sslmode": "require"})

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
