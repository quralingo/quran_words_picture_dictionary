import base64
import io
import json
import uuid
from datetime import datetime, timezone
from botocore.exceptions import ClientError
from PIL import Image
from app.aws import make_session
from app.config import settings


def _s3():
    return make_session().client("s3")


def _prefix() -> str:
    return settings.S3_PREFIX.rstrip("/")


def _manifest_key(record_id: str) -> str:
    return f"{_prefix()}/{record_id}/manifest.json"


def _preview_key(record_id: str) -> str:
    return f"{_prefix()}/{record_id}/preview.png"


def _read_manifest(s3_client, record_id: str) -> dict:
    obj = s3_client.get_object(Bucket=settings.S3_BUCKET, Key=_manifest_key(record_id))
    return json.loads(obj["Body"].read())


def _write_manifest(s3_client, manifest: dict) -> None:
    s3_client.put_object(
        Bucket=settings.S3_BUCKET,
        Key=_manifest_key(manifest["id"]),
        Body=json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"),
        ContentType="application/json; charset=utf-8",
    )


def upload_draft(image_base64: str, entries: list[dict], full_prompt: str) -> dict:
    """Upload combined preview image + draft manifest to S3. Returns the manifest dict."""
    record_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()

    s3 = _s3()

    s3.put_object(
        Bucket=settings.S3_BUCKET,
        Key=_preview_key(record_id),
        Body=base64.b64decode(image_base64),
        ContentType="image/png",
    )

    manifest = {
        "id": record_id,
        "arabic_word": entries[0]["arabic_word"],
        "entries": entries,
        "full_prompt": full_prompt,
        "status": "draft",
        "review_notes": None,
        "s3_keys": None,
        "created_at": now,
        "updated_at": now,
    }
    _write_manifest(s3, manifest)
    return manifest


def get_manifest(record_id: str) -> dict | None:
    s3 = _s3()
    try:
        return _read_manifest(s3, record_id)
    except ClientError as e:
        if e.response["Error"]["Code"] in ("404", "NoSuchKey"):
            return None
        raise


def get_preview_bytes(record_id: str) -> bytes | None:
    s3 = _s3()
    try:
        obj = s3.get_object(Bucket=settings.S3_BUCKET, Key=_preview_key(record_id))
        return obj["Body"].read()
    except ClientError as e:
        if e.response["Error"]["Code"] in ("404", "NoSuchKey"):
            return None
        raise


def approve_and_upload(record_id: str, review_notes: str | None = None) -> dict:
    """Fetch preview.png from S3, cut into 4 pieces, upload them, update manifest to approved."""
    s3 = _s3()
    manifest = _read_manifest(s3, record_id)

    preview_obj = s3.get_object(Bucket=settings.S3_BUCKET, Key=_preview_key(record_id))
    img = Image.open(io.BytesIO(preview_obj["Body"].read())).convert("RGBA")

    entries = manifest["entries"]
    crops = [
        img.crop((0, 0, 256, 256)),
        img.crop((256, 0, 512, 256)),
        img.crop((0, 256, 256, 512)),
        img.crop((256, 256, 512, 512)),
    ]

    prefix = _prefix()
    s3_keys: list[str] = []
    for i, crop in enumerate(crops, 1):
        buf = io.BytesIO()
        crop.save(buf, format="PNG")
        buf.seek(0)
        key = f"{prefix}/{record_id}/{entries[i - 1]['arabic_word']}_{i}.png"
        s3.upload_fileobj(buf, settings.S3_BUCKET, key, ExtraArgs={"ContentType": "image/png"})
        s3_keys.append(key)

    manifest["status"] = "approved"
    manifest["s3_keys"] = s3_keys
    manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
    if review_notes is not None:
        manifest["review_notes"] = review_notes
    _write_manifest(s3, manifest)
    return manifest


def update_status(record_id: str, status: str, review_notes: str | None = None) -> dict:
    s3 = _s3()
    manifest = _read_manifest(s3, record_id)
    manifest["status"] = status
    manifest["updated_at"] = datetime.now(timezone.utc).isoformat()
    if review_notes is not None:
        manifest["review_notes"] = review_notes
    _write_manifest(s3, manifest)
    return manifest


# ── Word-based (single-word) manifest helpers ─────────────────────────────────


def _word_manifest_key(word_id: int) -> str:
    return f"{_prefix()}/{word_id}/manifest.json"


def _word_image_key(word_id: int) -> str:
    return f"{_prefix()}/{word_id}/image.png"


def _read_word_manifest(s3_client, word_id: int) -> dict:
    obj = s3_client.get_object(Bucket=settings.S3_BUCKET, Key=_word_manifest_key(word_id))
    return json.loads(obj["Body"].read())


def _write_word_manifest(s3_client, manifest: dict) -> None:
    s3_client.put_object(
        Bucket=settings.S3_BUCKET,
        Key=_word_manifest_key(manifest["word_id"]),
        Body=json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"),
        ContentType="application/json; charset=utf-8",
    )


def get_word_manifest(word_id: int) -> dict | None:
    s3 = _s3()
    try:
        return _read_word_manifest(s3, word_id)
    except ClientError as e:
        if e.response["Error"]["Code"] in ("404", "NoSuchKey", "NoSuchBucket"):
            return None
        raise


def save_word_description(
    word_id: int, arabic_text: str, english_meaning: str, description: str
) -> dict:
    """Create or update a word manifest with an illustration description."""
    s3 = _s3()
    existing = get_word_manifest(word_id)
    now = datetime.now(timezone.utc).isoformat()

    if existing:
        existing["illustration_description"] = description
        # Reset image-related status so the user must generate a new image
        if existing["status"] in ("draft", "rejected"):
            existing["status"] = "pending_image"
        existing["updated_at"] = now
        _write_word_manifest(s3, existing)
        return existing

    manifest = {
        "word_id": word_id,
        "arabic_text": arabic_text,
        "english_meaning": english_meaning,
        "illustration_description": description,
        "full_prompt": None,
        "status": "pending_image",
        "review_notes": None,
        "image_s3_key": None,
        "created_at": now,
        "updated_at": now,
    }
    _write_word_manifest(s3, manifest)
    return manifest


def upload_word_image_draft(word_id: int, image_b64: str, full_prompt: str) -> dict:
    """Upload generated image to S3 and set manifest status to draft."""
    s3 = _s3()
    manifest = _read_word_manifest(s3, word_id)

    image_key = _word_image_key(word_id)
    s3.put_object(
        Bucket=settings.S3_BUCKET,
        Key=image_key,
        Body=base64.b64decode(image_b64),
        ContentType="image/png",
    )

    now = datetime.now(timezone.utc).isoformat()
    manifest["full_prompt"] = full_prompt
    manifest["status"] = "draft"
    manifest["image_s3_key"] = image_key
    manifest["updated_at"] = now
    _write_word_manifest(s3, manifest)
    return manifest


def get_word_image_bytes(word_id: int) -> bytes | None:
    s3 = _s3()
    try:
        obj = s3.get_object(Bucket=settings.S3_BUCKET, Key=_word_image_key(word_id))
        return obj["Body"].read()
    except ClientError as e:
        if e.response["Error"]["Code"] in ("404", "NoSuchKey"):
            return None
        raise


def approve_word_image(word_id: int, review_notes: str | None = None) -> dict:
    s3 = _s3()
    manifest = _read_word_manifest(s3, word_id)
    now = datetime.now(timezone.utc).isoformat()
    manifest["status"] = "approved"
    manifest["updated_at"] = now
    if review_notes is not None:
        manifest["review_notes"] = review_notes
    _write_word_manifest(s3, manifest)
    return manifest


def reject_word_image(word_id: int, review_notes: str | None = None) -> dict:
    s3 = _s3()
    manifest = _read_word_manifest(s3, word_id)
    now = datetime.now(timezone.utc).isoformat()
    manifest["status"] = "rejected"
    manifest["updated_at"] = now
    if review_notes is not None:
        manifest["review_notes"] = review_notes
    _write_word_manifest(s3, manifest)
    return manifest


def list_word_manifests(status: str | None = None) -> list[dict]:
    """Scan S3 for all integer-keyed word manifests, optionally filtered by status."""
    s3 = _s3()
    prefix = _prefix() + "/"
    manifests = []

    paginator = s3.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=settings.S3_BUCKET, Prefix=prefix, Delimiter="/"):
        for cp in page.get("CommonPrefixes", []):
            folder = cp["Prefix"][len(prefix):].rstrip("/")
            if not folder.isdigit():
                continue  # skip legacy UUID-based folders
            manifest_key = cp["Prefix"] + "manifest.json"
            try:
                obj = s3.get_object(Bucket=settings.S3_BUCKET, Key=manifest_key)
                manifest = json.loads(obj["Body"].read())
                if status is None or manifest.get("status") == status:
                    manifests.append(manifest)
            except ClientError:
                pass

    return manifests


# ── Legacy UUID-based manifest helpers ────────────────────────────────────────


def list_manifests(status: str | None = None) -> list[dict]:
    """Scan S3 for all manifest.json files, optionally filter by status, sort by created_at desc."""
    s3 = _s3()
    prefix = _prefix() + "/"
    manifests = []

    paginator = s3.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=settings.S3_BUCKET, Prefix=prefix, Delimiter="/"):
        for cp in page.get("CommonPrefixes", []):
            manifest_key = cp["Prefix"] + "manifest.json"
            try:
                obj = s3.get_object(Bucket=settings.S3_BUCKET, Key=manifest_key)
                manifest = json.loads(obj["Body"].read())
                if status is None or manifest.get("status") == status:
                    manifests.append(manifest)
            except ClientError:
                pass

    manifests.sort(key=lambda m: m.get("created_at", ""), reverse=True)
    return manifests

    
# ── Multi-version image support (correction workflow) ─────────────────────────


def _word_image_version_key(word_id: int, version: int) -> str:
    return f"{_prefix()}/{word_id}/v{version}.png"


def upload_word_image_version(
    word_id: int,
    image_b64: str,
    full_prompt: str | None = None,
    correction_prompt: str | None = None,
) -> dict:
    """Upload a new image version (initial generation or correction) and append it to the manifest."""
    s3 = _s3()
    manifest = _read_word_manifest(s3, word_id)
    now = datetime.now(timezone.utc).isoformat()

    existing_versions = manifest.get("image_versions", [])
    next_version = len(existing_versions) + 1

    image_key = _word_image_version_key(word_id, next_version)
    s3.put_object(
        Bucket=settings.S3_BUCKET,
        Key=image_key,
        Body=base64.b64decode(image_b64),
        ContentType="image/png",
    )

    version_entry = {
        "version": next_version,
        "s3_key": image_key,
        "correction_prompt": correction_prompt,
        "created_at": now,
    }
    existing_versions.append(version_entry)

    manifest["image_versions"] = existing_versions
    manifest["image_s3_key"] = image_key  # kept for backward compatibility
    if full_prompt is not None:
        manifest["full_prompt"] = full_prompt
    manifest["status"] = "draft"
    manifest["updated_at"] = now
    _write_word_manifest(s3, manifest)
    return manifest


def get_word_image_bytes_version(word_id: int, version: int | None = None) -> bytes | None:
    """Fetch a specific image version's bytes, or the latest version if version is None."""
    s3 = _s3()
    manifest = get_word_manifest(word_id)
    if not manifest or not manifest.get("image_versions"):
        return None

    versions = manifest["image_versions"]
    if version is None:
        target = versions[-1]
    else:
        target = next((v for v in versions if v["version"] == version), None)
        if target is None:
            return None

    try:
        obj = s3.get_object(Bucket=settings.S3_BUCKET, Key=target["s3_key"])
        return obj["Body"].read()
    except ClientError as e:
        if e.response["Error"]["Code"] in ("404", "NoSuchKey"):
            return None
        raise