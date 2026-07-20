import os
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from app.api.v1.auth import router as auth_router
from app.api.v1.images import router as images_router
from app.api.v1.words import router as words_router


app = FastAPI(
    title="Quran Words Picture Dictionary API",
    description="Generate and validate illustrated vocabulary images for Quranic word learning.",
    version="2.0.0",
)

app.include_router(auth_router, prefix="/api/v1")
app.include_router(words_router, prefix="/api/v1")
app.include_router(images_router, prefix="/api/v1")


@app.get("/health", tags=["health"])
async def health():
    return {"status": "ok"}


_dist = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
if os.path.isdir(_dist):
    app.mount("/", StaticFiles(directory=_dist, html=True), name="static")
