import csv
import io
from datetime import date, datetime

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload

from .. import models, schemas
from ..auth import require_admin
from ..database import get_db

router = APIRouter(prefix="/api/reports", tags=["reports"])


def _build_query(db: Session, start: date, end: date):
    return (
        db.query(models.ValidationEvent)
        .options(joinedload(models.ValidationEvent.product))
        .filter(
            models.ValidationEvent.verified_at
            >= datetime.combine(start, datetime.min.time()),
            models.ValidationEvent.verified_at
            <= datetime.combine(end, datetime.max.time()),
        )
        .order_by(models.ValidationEvent.verified_at.desc())
    )


def _event_to_row(e: models.ValidationEvent) -> dict:
    return {
        "id": e.id,
        "wid": e.wid,
        "ean": e.product.ean if e.product else None,
        "manufacturing_date": str(e.product.manufacturing_date) if e.product else None,
        "expiry_date": str(e.product.expiry_date) if e.product else None,
        "verified_by": e.verified_by,
        "verified_at": str(e.verified_at),
        "has_image": bool(e.image_path),
        "ai_match": e.ai_match,
    }


@router.get("/", response_model=schemas.ReportResponse)
def get_report(
    start_date: date = Query(...),
    end_date: date = Query(...),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    q = _build_query(db, start_date, end_date)
    total = q.count()
    events = q.offset((page - 1) * page_size).limit(page_size).all()
    pages = max(1, (total + page_size - 1) // page_size)

    return schemas.ReportResponse(
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
        data=[schemas.ReportRow(**_event_to_row(e)) for e in events],
    )


@router.get("/download")
def download_report(
    start_date: date = Query(...),
    end_date: date = Query(...),
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    events = _build_query(db, start_date, end_date).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["ID", "WID", "EAN", "Manufacturing Date", "Expiry Date", "Verified By", "Verified At", "Has Image", "AI Match"]
    )
    for e in events:
        r = _event_to_row(e)
        writer.writerow(
            [r["id"], r["wid"], r["ean"] or "", r["manufacturing_date"] or "",
             r["expiry_date"] or "", r["verified_by"], r["verified_at"],
             "Yes" if r["has_image"] else "No", r["ai_match"] or ""]
        )

    buf.seek(0)
    filename = f"verification_report_{start_date}_{end_date}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
