from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel


class ProductResponse(BaseModel):
    wid: str
    ean: str
    manufacturing_date: date
    expiry_date: date
    created_at: datetime

    class Config:
        from_attributes = True


class ValidationEventResponse(BaseModel):
    id: int
    wid: str
    verified_by: str
    verified_at: datetime
    image_path: Optional[str] = None
    ai_extracted_mfg_date: Optional[str] = None
    ai_extracted_exp_date: Optional[str] = None
    ai_match: Optional[str] = None
    product: Optional[ProductResponse] = None

    class Config:
        from_attributes = True


class UserCreate(BaseModel):
    username: str
    password: str
    role: str = "operator"


class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class UploadResponse(BaseModel):
    total_processed: int
    errors: int
    message: str


class ReportRow(BaseModel):
    id: int
    wid: str
    ean: Optional[str] = None
    manufacturing_date: Optional[str] = None
    expiry_date: Optional[str] = None
    verified_by: str
    verified_at: str
    has_image: bool
    ai_match: Optional[str] = None


class ReportResponse(BaseModel):
    total: int
    page: int
    page_size: int
    pages: int
    data: list[ReportRow]
