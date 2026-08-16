from pydantic import BaseModel
from typing import Optional


class WordItem(BaseModel):
    word_id: int
    arabic_text: str
    english_meaning: str
    count: int
    status: Optional[str] = None  # None = unprocessed


class WordListResponse(BaseModel):
    items: list[WordItem]
    total: int
    page: int
    page_size: int
    pages: int


class ImageVersion(BaseModel):
    version: int
    s3_key: str
    correction_prompt: Optional[str] = None
    created_at: str


class WordManifest(BaseModel):
    word_id: int
    arabic_text: str
    english_meaning: str
    illustration_description: Optional[str] = None
    full_prompt: Optional[str] = None
    status: str
    review_notes: Optional[str] = None
    image_s3_key: Optional[str] = None
    image_versions: list[ImageVersion] = []
    created_at: str
    updated_at: str


class WordDetail(BaseModel):
    word_id: int
    arabic_text: str
    english_meaning: str
    count: int
    manifest: Optional[WordManifest] = None


class DescriptionRequest(BaseModel):
    description: str


class ImageCorrectionRequest(BaseModel):
    correction_prompt: str


class WordReviewRequest(BaseModel):
    review_notes: Optional[str] = None


class WordStats(BaseModel):
    total_words: int
    unprocessed: int
    pending_image: int
    draft: int
    approved: int
    rejected: int