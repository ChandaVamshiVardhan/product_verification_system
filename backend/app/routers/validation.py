import base64
import json
import os
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session, joinedload

from .. import models
from ..auth import require_auth
from ..config import settings
from ..database import get_db

router = APIRouter(prefix="/api/validation", tags=["validation"])


@router.post("/")
async def validate_product(
    wid: str = Form(...),
    image: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth),
):
    product = db.query(models.Product).filter(models.Product.wid == wid).first()
    if not product:
        raise HTTPException(status_code=404, detail=f"No product found with WID '{wid}'")

    image_filename: Optional[str] = None
    ai_result: dict = {}

    if image and image.size and image.size > 0:
        os.makedirs(settings.upload_dir, exist_ok=True)
        image_filename = f"{uuid.uuid4()}.jpg"
        image_path = os.path.join(settings.upload_dir, image_filename)
        content = await image.read()
        with open(image_path, "wb") as f:
            f.write(content)

        if settings.anthropic_api_key:
            ai_result = await _analyze_image(content, product)

    event = models.ValidationEvent(
        wid=wid,
        verified_by=current_user.username,
        image_path=image_filename,
        ai_extracted_mfg_date=ai_result.get("manufacturing_date"),
        ai_extracted_exp_date=ai_result.get("expiry_date"),
        ai_match=ai_result.get("match_status"),
    )
    db.add(event)
    db.commit()
    db.refresh(event)

    return {
        "event_id": event.id,
        "product": {
            "wid": product.wid,
            "ean": product.ean,
            "manufacturing_date": str(product.manufacturing_date),
            "expiry_date": str(product.expiry_date),
        },
        "verified_by": current_user.username,
        "verified_at": str(event.verified_at),
        "image_url": f"/uploads/{image_filename}" if image_filename else None,
        "ai_result": ai_result or None,
    }


async def _analyze_image(image_bytes: bytes, product: models.Product) -> dict:
    try:
        import anthropic

        client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
        b64 = base64.standard_b64encode(image_bytes).decode()

        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=256,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": "image/jpeg",
                                "data": b64,
                            },
                        },
                        {
                            "type": "text",
                            "text": (
                                "Look at this product label image. Extract the manufacturing date "
                                "and expiry date. Return ONLY a JSON object with keys "
                                "'manufacturing_date' and 'expiry_date' in YYYY-MM-DD format. "
                                "Use null if a date cannot be found. "
                                'Example: {"manufacturing_date": "2024-01-15", "expiry_date": "2026-01-15"}'
                            ),
                        },
                    ],
                }
            ],
        )

        text = response.content[0].text.strip()
        start = text.find("{")
        end = text.rfind("}") + 1
        if start < 0 or end <= start:
            return {"match_status": "UNABLE_TO_EXTRACT"}

        data = json.loads(text[start:end])
        mfg = data.get("manufacturing_date")
        exp = data.get("expiry_date")

        if mfg and exp:
            match = (mfg == str(product.manufacturing_date)) and (
                exp == str(product.expiry_date)
            )
            status = "MATCH" if match else "MISMATCH"
        else:
            status = "UNABLE_TO_EXTRACT"

        return {
            "manufacturing_date": mfg,
            "expiry_date": exp,
            "match_status": status,
        }
    except Exception:
        return {"match_status": "UNABLE_TO_EXTRACT"}
