from sqlalchemy import Boolean, Column, Date, DateTime, ForeignKey, Integer, String, func
from sqlalchemy.orm import relationship

from .database import Base


class Product(Base):
    __tablename__ = "products"

    wid = Column(String, primary_key=True, index=True)
    ean = Column(String, nullable=False, index=True)
    manufacturing_date = Column(Date, nullable=False)
    expiry_date = Column(Date, nullable=False)
    created_at = Column(DateTime, server_default=func.now())

    validation_events = relationship("ValidationEvent", back_populates="product")


class ValidationEvent(Base):
    __tablename__ = "validation_events"

    id = Column(Integer, primary_key=True, index=True)
    wid = Column(String, ForeignKey("products.wid"), nullable=False, index=True)
    verified_by = Column(String, nullable=False)
    verified_at = Column(DateTime, server_default=func.now(), index=True)
    image_path = Column(String, nullable=True)
    ai_extracted_mfg_date = Column(String, nullable=True)
    ai_extracted_exp_date = Column(String, nullable=True)
    # "MATCH", "MISMATCH", "UNABLE_TO_EXTRACT", or None when no image
    ai_match = Column(String, nullable=True)

    product = relationship("Product", back_populates="validation_events")


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False, default="operator")  # "admin" | "operator"
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, server_default=func.now())
