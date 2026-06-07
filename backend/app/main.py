
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .auth import hash_password
from .config import settings
from .database import Base, SessionLocal, engine
from . import models  # noqa: F401 – registers all ORM models with Base
from .routers import auth, products, reports, validation

app = FastAPI(
    title="Product Verification System",
    version="1.0.0",
    description="Warehouse product lifecycle verification platform",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create all tables
Base.metadata.create_all(bind=engine)

# Seed default admin on first boot
def _seed_admin():
    db = SessionLocal()
    try:
        if not db.query(models.User).filter(models.User.username == "admin").first():
            db.add(
                models.User(
                    username="admin",
                    password_hash=hash_password("admin123"),
                    role="admin",
                )
            )
            db.commit()
    finally:
        db.close()


try:
    _seed_admin()
except Exception:
    # In local/dev environments the DB or crypto backends may be unavailable
    # during early startup (e.g., running without Docker). Don't crash the
    # whole app for a non-critical seed failure — log and continue.
    import logging

    logging.exception("Failed to seed admin user (continuing without seeding)")

# Serve uploaded product images
os.makedirs(settings.upload_dir, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")

app.include_router(auth.router)
app.include_router(products.router)
app.include_router(validation.router)
app.include_router(reports.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
