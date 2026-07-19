import asyncio
from fastapi import APIRouter, HTTPException, Depends, Query
from fastapi.responses import Response
from app.auth import require_api_key
from app.schemas.image import (
    GenerateRequest,
    ImageListResponse,
    ImageResponse,
    ReviewRequest,
    WordEntry,
)
from app.services import generation as gen_service
from app.services import s3_upload

router = APIRouter(
    prefix="/images",
    tags=["images"],
    dependencies=[Depends(require_api_key)],
)


def _build_response(manifest: dict) -> ImageResponse:
    return ImageResponse(
        id=manifest["id"],
        arabic_word=manifest["arabic_word"],
        entries=[WordEntry(**e) for e in manifest["entries"]],
        full_prompt=manifest["full_prompt"],
        status=manifest["status"],
        review_notes=manifest.get("review_notes"),
        s3_keys=manifest.get("s3_keys"),
        created_at=manifest["created_at"],
        updated_at=manifest["updated_at"],
    )


@router.post("/generate", response_model=ImageResponse, status_code=201)
async def generate(body: GenerateRequest):
    entries_dicts = [e.model_dump() for e in body.entries]

    try:
        image_b64, full_prompt = await asyncio.to_thread(
            gen_service.generate_image, entries_dicts
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Image generation failed: {e}")

    try:
        manifest = await asyncio.to_thread(
            s3_upload.upload_draft, image_b64, entries_dicts, full_prompt
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 upload failed: {e}")

    return _build_response(manifest)


@router.get("/", response_model=ImageListResponse)
async def list_images(
    status: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
):
    try:
        all_manifests = await asyncio.to_thread(s3_upload.list_manifests, status)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 list failed: {e}")

    total = len(all_manifests)
    start = (page - 1) * page_size
    items = [_build_response(m) for m in all_manifests[start : start + page_size]]

    return ImageListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, (total + page_size - 1) // page_size),
    )


@router.get("/{image_id}/preview")
async def preview_image(image_id: str):
    img_bytes = await asyncio.to_thread(s3_upload.get_preview_bytes, image_id)
    if img_bytes is None:
        raise HTTPException(status_code=404, detail="Image not found")
    return Response(content=img_bytes, media_type="image/png")


@router.post("/{image_id}/approve", response_model=ImageResponse)
async def approve_image(image_id: str, body: ReviewRequest = ReviewRequest()):
    manifest = await asyncio.to_thread(s3_upload.get_manifest, image_id)
    if manifest is None:
        raise HTTPException(status_code=404, detail="Image not found")
    if manifest["status"] == "approved":
        raise HTTPException(status_code=409, detail="Image is already approved")

    try:
        updated = await asyncio.to_thread(
            s3_upload.approve_and_upload, image_id, body.review_notes
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 upload failed: {e}")

    return _build_response(updated)


@router.post("/{image_id}/reject", response_model=ImageResponse)
async def reject_image(image_id: str, body: ReviewRequest = ReviewRequest()):
    manifest = await asyncio.to_thread(s3_upload.get_manifest, image_id)
    if manifest is None:
        raise HTTPException(status_code=404, detail="Image not found")
    if manifest["status"] == "rejected":
        raise HTTPException(status_code=409, detail="Image is already rejected")

    try:
        updated = await asyncio.to_thread(
            s3_upload.update_status, image_id, "rejected", body.review_notes
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 update failed: {e}")

    return _build_response(updated)
