import os
from botocore.exceptions import ClientError
from fastapi import APIRouter, Depends, HTTPException
from app.auth import require_api_key
from app.aws import make_session
from app.config import settings

router = APIRouter(prefix="/backup", tags=["backup"], dependencies=[Depends(require_api_key)])


def _db_path() -> str:
    url = settings.DATABASE_URL
    if url.startswith("sqlite:///"):
        path = url[len("sqlite:///"):]
        return path if os.path.isabs(path) else os.path.abspath(path)
    raise HTTPException(status_code=400, detail="Backup only supported for SQLite databases")


def _s3_client():
    return make_session().client("s3")


_BACKUP_KEY = "backups/quran_images.db"


@router.get("/status")
async def backup_status():
    s3 = _s3_client()
    try:
        resp = s3.head_object(Bucket=settings.S3_BUCKET, Key=_BACKUP_KEY)
        return {
            "exists": True,
            "last_modified": resp["LastModified"].isoformat(),
            "size_bytes": resp["ContentLength"],
            "bucket": settings.S3_BUCKET,
            "key": _BACKUP_KEY,
        }
    except ClientError as e:
        code = e.response["Error"]["Code"]
        if code in ("404", "NoSuchKey", "403"):
            return {"exists": False, "bucket": settings.S3_BUCKET, "key": _BACKUP_KEY}
        raise HTTPException(status_code=502, detail=str(e))


@router.post("/upload")
async def backup_upload():
    db_path = _db_path()
    if not os.path.exists(db_path):
        raise HTTPException(status_code=404, detail=f"Database file not found: {db_path}")
    s3 = _s3_client()
    try:
        s3.upload_file(db_path, settings.S3_BUCKET, _BACKUP_KEY)
    except ClientError as e:
        raise HTTPException(status_code=502, detail=str(e))
    return {"success": True, "size_bytes": os.path.getsize(db_path), "bucket": settings.S3_BUCKET, "key": _BACKUP_KEY}


@router.post("/restore")
async def backup_restore():
    db_path = _db_path()
    s3 = _s3_client()
    try:
        s3.download_file(settings.S3_BUCKET, _BACKUP_KEY, db_path)
    except ClientError as e:
        if e.response["Error"]["Code"] in ("404", "NoSuchKey"):
            raise HTTPException(status_code=404, detail="No backup found in S3")
        raise HTTPException(status_code=502, detail=str(e))
    return {"success": True, "size_bytes": os.path.getsize(db_path), "bucket": settings.S3_BUCKET, "key": _BACKUP_KEY}
