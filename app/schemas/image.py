from pydantic import BaseModel, Field
from typing import Optional


class WordEntry(BaseModel):
    arabic_word: str = Field(min_length=1)
    description: str = Field(min_length=1)


class GenerateRequest(BaseModel):
    entries: list[WordEntry] = Field(min_length=4, max_length=4)


class ImageResponse(BaseModel):
    id: str
    arabic_word: str
    entries: list[WordEntry]
    full_prompt: str
    status: str
    review_notes: Optional[str]
    s3_keys: Optional[list[str]]
    created_at: str
    updated_at: str


class ImageListResponse(BaseModel):
    items: list[ImageResponse]
    total: int
    page: int
    page_size: int
    pages: int


class ReviewRequest(BaseModel):
    review_notes: Optional[str] = None
