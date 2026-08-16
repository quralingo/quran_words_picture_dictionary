import asyncio
import json
import os
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query
from fastapi.responses import Response
from app.auth import require_api_key
from app.schemas.word import (
    DescriptionRequest,
    ImageCorrectionRequest,
    WordDetail,
    WordItem,
    WordListResponse,
    WordManifest,
    WordReviewRequest,
    WordStats,
)
from app.services import generation as gen_service
from app.services import llm_description as llm_service
from app.services import s3_upload

router = APIRouter(
    prefix="/words",
    tags=["words"],
    dependencies=[Depends(require_api_key)],
)

_WORDS_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "data", "unique_words.json")
with open(_WORDS_PATH, encoding="utf-8") as _f:
    _WORDS: list[dict] = json.load(_f)

_WORDS_BY_ID: dict[int, dict] = {w["id"]: w for w in _WORDS}


def _to_manifest_schema(m: dict) -> WordManifest:
    return WordManifest(**m)


def _safe_list_manifests() -> list[dict]:
    """Return S3 manifests, or [] if the bucket doesn't exist / S3 is unreachable."""
    try:
        return s3_upload.list_word_manifests()
    except Exception:
        return []


@router.get("/stats", response_model=WordStats)
async def word_stats():
    manifests = await asyncio.to_thread(_safe_list_manifests)

    counts: dict[str, int] = {}
    for m in manifests:
        s = m.get("status", "unknown")
        counts[s] = counts.get(s, 0) + 1

    total = len(_WORDS)
    processed = len(manifests)
    return WordStats(
        total_words=total,
        unprocessed=total - processed,
        pending_image=counts.get("pending_image", 0),
        draft=counts.get("draft", 0),
        approved=counts.get("approved", 0),
        rejected=counts.get("rejected", 0),
    )


@router.get("/", response_model=WordListResponse)
async def list_words(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    search: str = Query(default=""),
    status: Optional[str] = Query(default=None),
):
    manifests = await asyncio.to_thread(_safe_list_manifests)

    manifest_by_id: dict[int, dict] = {m["word_id"]: m for m in manifests}

    filtered: list[WordItem] = []
    for w in _WORDS:
        wid = w["id"]
        m = manifest_by_id.get(wid)
        word_status = m["status"] if m else None

        if search:
            sl = search.lower()
            if sl not in w["en"].lower() and sl not in w["text"]:
                continue

        if status == "unprocessed":
            if m is not None:
                continue
        elif status is not None:
            if word_status != status:
                continue

        filtered.append(
            WordItem(
                word_id=wid,
                arabic_text=w["text"],
                english_meaning=w["en"],
                count=w["count"],
                status=word_status,
            )
        )

    total = len(filtered)
    start = (page - 1) * page_size
    return WordListResponse(
        items=filtered[start : start + page_size],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, (total + page_size - 1) // page_size),
    )


@router.get("/{word_id}", response_model=WordDetail)
async def get_word(word_id: int):
    w = _WORDS_BY_ID.get(word_id)
    if not w:
        raise HTTPException(status_code=404, detail="Word not found")
    try:
        manifest = await asyncio.to_thread(s3_upload.get_word_manifest, word_id)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 read failed: {e}")
    return WordDetail(
        word_id=word_id,
        arabic_text=w["text"],
        english_meaning=w["en"],
        count=w["count"],
        manifest=_to_manifest_schema(manifest) if manifest else None,
    )


@router.post("/{word_id}/generate-description", response_model=WordManifest)
async def generate_description(word_id: int):
    w = _WORDS_BY_ID.get(word_id)
    if not w:
        raise HTTPException(status_code=404, detail="Word not found")

    existing = await asyncio.to_thread(s3_upload.get_word_manifest, word_id)
    if existing and existing["status"] == "approved":
        raise HTTPException(status_code=409, detail="Word is already approved")

    try:
        description = await asyncio.to_thread(
            llm_service.generate_description_openai, w["text"], w["en"]
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"LLM generation failed: {e}")

    try:
        manifest = await asyncio.to_thread(
            s3_upload.save_word_description, word_id, w["text"], w["en"], description
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 save failed: {e}")

    return _to_manifest_schema(manifest)


@router.put("/{word_id}/description", response_model=WordManifest)
async def update_description(word_id: int, body: DescriptionRequest):
    w = _WORDS_BY_ID.get(word_id)
    if not w:
        raise HTTPException(status_code=404, detail="Word not found")
    if not body.description.strip():
        raise HTTPException(status_code=422, detail="Description cannot be empty")

    existing = await asyncio.to_thread(s3_upload.get_word_manifest, word_id)
    if existing and existing["status"] == "approved":
        raise HTTPException(status_code=409, detail="Cannot edit description of an approved word")

    try:
        manifest = await asyncio.to_thread(
            s3_upload.save_word_description,
            word_id, w["text"], w["en"], body.description.strip(),
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 save failed: {e}")

    return _to_manifest_schema(manifest)


@router.post("/{word_id}/generate-image", response_model=WordManifest)
async def generate_image(word_id: int):
    manifest = await asyncio.to_thread(s3_upload.get_word_manifest, word_id)
    if not manifest:
        raise HTTPException(status_code=404, detail="Generate a description first")
    if not manifest.get("illustration_description"):
        raise HTTPException(status_code=422, detail="No illustration description found")
    if manifest["status"] == "approved":
        raise HTTPException(status_code=409, detail="Word is already approved")

    try:
        image_b64, full_prompt = await asyncio.to_thread(
            gen_service.generate_single_image_openai, manifest["illustration_description"]
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Image generation failed: {e}")

    try:
        updated = await asyncio.to_thread(
            s3_upload.upload_word_image_draft, word_id, image_b64, full_prompt
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 upload failed: {e}")

    return _to_manifest_schema(updated)


@router.get("/{word_id}/image")
async def get_word_image(word_id: int, version: Optional[int] = Query(default=None)):
    img_bytes = await asyncio.to_thread(
        s3_upload.get_word_image_bytes_version, word_id, version
    )
    if img_bytes is None:
        raise HTTPException(status_code=404, detail="Image not found")
    return Response(content=img_bytes, media_type="image/png")


@router.post("/{word_id}/approve", response_model=WordManifest)
async def approve_word(word_id: int, body: WordReviewRequest = WordReviewRequest()):
    manifest = await asyncio.to_thread(s3_upload.get_word_manifest, word_id)
    if not manifest:
        raise HTTPException(status_code=404, detail="Word not found")
    if manifest["status"] != "draft":
        raise HTTPException(
            status_code=409, detail=f"Cannot approve — current status: {manifest['status']}"
        )
    try:
        updated = await asyncio.to_thread(
            s3_upload.approve_word_image, word_id, body.review_notes
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 update failed: {e}")
    return _to_manifest_schema(updated)


@router.post("/{word_id}/reject", response_model=WordManifest)
async def reject_word(word_id: int, body: WordReviewRequest = WordReviewRequest()):
    manifest = await asyncio.to_thread(s3_upload.get_word_manifest, word_id)
    if not manifest:
        raise HTTPException(status_code=404, detail="Word not found")
    if manifest["status"] not in ("draft",):
        raise HTTPException(
            status_code=409, detail=f"Cannot reject — current status: {manifest['status']}"
        )
    try:
        updated = await asyncio.to_thread(
            s3_upload.reject_word_image, word_id, body.review_notes
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 update failed: {e}")
    return _to_manifest_schema(updated)


@router.post("/{word_id}/regenerate", response_model=WordManifest)
async def regenerate_image(word_id: int):
    manifest = await asyncio.to_thread(s3_upload.get_word_manifest, word_id)
    if not manifest:
        raise HTTPException(status_code=404, detail="Word not found")
    if not manifest.get("illustration_description"):
        raise HTTPException(status_code=422, detail="No illustration description found")
    if manifest["status"] == "approved":
        raise HTTPException(status_code=409, detail="Cannot regenerate an approved image")

    try:
        image_b64, full_prompt = await asyncio.to_thread(
            gen_service.generate_single_image_openai, manifest["illustration_description"]
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Image generation failed: {e}")

    try:
        updated = await asyncio.to_thread(
            s3_upload.upload_word_image_draft, word_id, image_b64, full_prompt
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 upload failed: {e}")

    return _to_manifest_schema(updated)


@router.post("/{word_id}/correct-image", response_model=WordManifest)
async def correct_image(word_id: int, body: ImageCorrectionRequest):
    manifest = await asyncio.to_thread(s3_upload.get_word_manifest, word_id)
    if not manifest:
        raise HTTPException(status_code=404, detail="Word not found")
    if not manifest.get("image_versions"):
        raise HTTPException(status_code=422, detail="No image found — generate an image first")
    if manifest["status"] == "approved":
        raise HTTPException(status_code=409, detail="Cannot correct an approved image")

    try:
        reference_image_bytes = await asyncio.to_thread(
            s3_upload.get_word_image_bytes_version, word_id, None
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 read failed: {e}")

    if reference_image_bytes is None:
        raise HTTPException(status_code=404, detail="Reference image not found")

    try:
        image_b64, full_prompt = await asyncio.to_thread(
            gen_service.edit_image_openai, reference_image_bytes, body.correction_prompt
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Image edit failed: {e}")

    try:
        updated = await asyncio.to_thread(
            s3_upload.upload_word_image_version,
            word_id, image_b64, full_prompt, body.correction_prompt,
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"S3 upload failed: {e}")

    return _to_manifest_schema(updated)
