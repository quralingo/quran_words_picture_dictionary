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


class WordManifest(BaseModel):
    word_id: int
    arabic_text: str
    english_meaning: str
    illustration_description: Optional[str] = None
    full_prompt: Optional[str] = None
    status: str
    review_notes: Optional[str] = None
    image_s3_key: Optional[str] = None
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


class WordReviewRequest(BaseModel):
    review_notes: Optional[str] = None


class WordStats(BaseModel):
    total_words: int
    unprocessed: int
    pending_image: int
    draft: int
    approved: int
    rejected: int
