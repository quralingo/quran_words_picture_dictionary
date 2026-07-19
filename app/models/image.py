import uuid
from datetime import datetime
from sqlalchemy import String, Text, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base


class GeneratedImage(Base):
    __tablename__ = "generated_images"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    arabic_word: Mapped[str] = mapped_column(Text, index=True)  # word 1 — used for S3 naming
    entries_json: Mapped[str] = mapped_column(Text)  # JSON array of 4 {arabic_word, description}
    full_prompt: Mapped[str] = mapped_column(Text)
    image_base64: Mapped[str] = mapped_column(Text)  # base64 PNG of combined 512x512 image
    status: Mapped[str] = mapped_column(String(20), default="draft")
    review_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    s3_keys: Mapped[str | None] = mapped_column(Text, nullable=True)  # JSON list of S3 keys
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, server_default=func.now(), onupdate=datetime.utcnow
    )
