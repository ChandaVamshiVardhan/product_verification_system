import csv
import io
import shutil
import tempfile
from datetime import datetime

from dateutil import parser as dateutil_parser
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import insert as sa_insert
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from .. import models, schemas
from ..auth import require_admin, require_auth
from ..config import settings
from ..database import engine, get_db

router = APIRouter(prefix="/api/products", tags=["products"])

BATCH_SIZE = 10_000
REQUIRED_COLS = {"WID", "EAN", "Manufacturing_Date", "Expiry_Date"}


def _parse_date(s: str):
    s = s.strip()
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%m/%d/%Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return dateutil_parser.parse(s).date()


def _bulk_upsert(db: Session, batch: list[dict]) -> None:
    dialect_name = engine.dialect.name
    if dialect_name == "postgresql":
        stmt = pg_insert(models.Product).values(batch)
        stmt = stmt.on_conflict_do_update(
            index_elements=["wid"],
            set_={
                "ean": stmt.excluded.ean,
                "manufacturing_date": stmt.excluded.manufacturing_date,
                "expiry_date": stmt.excluded.expiry_date,
            },
        )
    elif dialect_name == "sqlite":
        stmt = sqlite_insert(models.Product).values(batch)
        stmt = stmt.on_conflict_do_update(
            index_elements=["wid"],
            set_={
                "ean": stmt.excluded.ean,
                "manufacturing_date": stmt.excluded.manufacturing_date,
                "expiry_date": stmt.excluded.expiry_date,
            },
        )
    else:
        stmt = sa_insert(models.Product).values(batch)
    db.execute(stmt)
    db.commit()


@router.post("/upload", response_model=schemas.UploadResponse)
async def upload_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files are accepted")

    raw = await file.read()
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")
    del raw  # free memory before processing

    reader = csv.DictReader(io.StringIO(text))
    if not REQUIRED_COLS.issubset(set(reader.fieldnames or [])):
        raise HTTPException(
            status_code=400,
            detail=f"CSV must contain columns: {', '.join(sorted(REQUIRED_COLS))}",
        )

    total_processed = 0
    errors = 0
    # Use a dict to deduplicate WIDs within each batch (last-seen wins).
    batch_map: dict[str, dict] = {}

    for row in reader:
        try:
            wid = (row.get("WID") or "").strip()
            if not wid:
                errors += 1
                continue

            entry = {
                "wid": wid,
                "ean": (row.get("EAN") or "").strip(),
                "manufacturing_date": _parse_date(row.get("Manufacturing_Date") or ""),
                "expiry_date": _parse_date(row.get("Expiry_Date") or ""),
            }
            # last seen WID in the batch wins
            batch_map[wid] = entry
        except Exception:
            errors += 1
            continue

        if len(batch_map) >= BATCH_SIZE:
            _bulk_upsert(db, list(batch_map.values()))
            total_processed += len(batch_map)
            batch_map = {}

    if batch_map:
        _bulk_upsert(db, list(batch_map.values()))
        total_processed += len(batch_map)

    return schemas.UploadResponse(
        total_processed=total_processed,
        errors=errors,
        message=f"Processed {total_processed} records successfully ({errors} rows skipped due to errors)",
    )


@router.post("/upload/background", response_model=dict)
async def upload_csv_background(
    file: UploadFile = File(...),
    current_user: models.User = Depends(require_admin),
):
    """Async background import via Redis/RQ — requires REDIS_URL env var."""
    try:
        from redis import Redis
        from rq import Queue
    except ImportError:
        raise HTTPException(status_code=501, detail="Redis not available. Use /upload instead.")

    tmpdir = tempfile.mkdtemp(prefix="pv_upload_")
    dest_path = f"{tmpdir}/upload.csv"
    with open(dest_path, "wb") as out:
        shutil.copyfileobj(file.file, out)

    try:
        redis_conn = Redis.from_url(settings.redis_url)
        q = Queue("default", connection=redis_conn)
        job = q.enqueue(
            "app.tasks.process_csv_file",
            dest_path,
            current_user.username,
        )
        redis_conn.lpush("pv:upload_jobs", job.get_id())
        return {"job_id": job.get_id()}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Redis unavailable: {exc}")


@router.get("/upload/job/{job_id}")
def upload_job_status(job_id: str, _: models.User = Depends(require_admin)):
    try:
        from redis import Redis
        from rq.job import Job

        redis_conn = Redis.from_url(settings.redis_url)
        job = Job.fetch(job_id, connection=redis_conn)
        return {"id": job.get_id(), "status": job.get_status(), "meta": job.meta}
    except Exception as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/{wid}", response_model=schemas.ProductResponse)
def get_product(
    wid: str,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_auth),
):
    product = db.query(models.Product).filter(models.Product.wid == wid).first()
    if not product:
        raise HTTPException(status_code=404, detail=f"No product found with WID '{wid}'")
    return product
