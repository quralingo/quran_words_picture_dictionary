# Quran Words Picture Dictionary

An image generation and human-validation pipeline that produces illustrated vocabulary images for a Quranic word-learning mobile app. For each Arabic word, it generates a 2×2 grid of 256×256 illustrations (one correct answer + three distractors) using Amazon Nova Canvas, then lets a human validator approve or reject each image before the approved set is cut into four individual files and uploaded to S3.

S3 is the sole source of truth — there is no database. Every image set is tracked entirely through manifest files stored alongside the images in the bucket.

---

## How it works

1. **Generate** — Enter an Arabic word and describe the four illustration panels. The backend calls Amazon Nova Canvas via AWS Bedrock, gets a 512×512 PNG (2×2 grid), and immediately uploads it to S3 as `preview.png` alongside a `manifest.json` with status `draft`.
2. **Review** — The human validator opens the Review Images page, inspects the combined preview image, and approves or rejects it with optional notes.
3. **Approve → S3** — On approval the backend fetches `preview.png` from S3, cuts it into four 256×256 files, uploads them, and updates `manifest.json` to status `approved`.
4. **Reject** — The manifest status is updated to `rejected`; no files are deleted.

---

## Project structure

```
.
├── app/                        # FastAPI backend
│   ├── main.py                 # App entry point, router registration
│   ├── config.py               # Settings via pydantic-settings / .env
│   ├── auth.py                 # X-API-Key header dependency
│   ├── aws.py                  # boto3 session factory
│   ├── schemas/
│   │   └── image.py            # Pydantic request/response schemas
│   ├── services/
│   │   ├── generation.py       # Prompt builder + Nova Canvas API call
│   │   └── s3_upload.py        # Draft upload, approve/cut, list, status update
│   └── api/v1/
│       ├── auth.py             # POST /auth/login
│       └── images.py           # Generate, list, preview, approve, reject
├── frontend/                   # React + TypeScript + Tailwind admin UI
│   └── src/pages/
│       ├── GeneratePage.tsx    # Word input form
│       ├── ImagesPage.tsx      # Review / approve / reject
│       └── DashboardPage.tsx   # Status counters
├── docker-compose.yml          # Dev and prod profiles
├── Dockerfile                  # Dev backend image
├── Dockerfile.prod             # Multi-stage prod image (React built in)
├── nginx.conf                  # Reverse proxy for prod
└── pyproject.toml              # Python dependencies
```

---

## S3 layout

Every image set lives under a UUID folder:

```
words/{uuid}/manifest.json      ← always present; holds all metadata and status
words/{uuid}/preview.png        ← combined 512×512 grid; present from draft onwards
words/{uuid}/{word}_1.png       ← top-left  (correct answer) — added on approval
words/{uuid}/{word}_2.png       ← top-right  (distractor)    — added on approval
words/{uuid}/{word}_3.png       ← bottom-left (distractor)   — added on approval
words/{uuid}/{word}_4.png       ← bottom-right (distractor)  — added on approval
```

`manifest.json` format:

```json
{
  "id": "3f2a1b4c-...",
  "arabic_word": "الأرض",
  "entries": [
    { "arabic_word": "الأرض", "description": "A round planet with continents" },
    { "arabic_word": "السماء", "description": "A clear blue sky" },
    { "arabic_word": "الماء",  "description": "A glass of water" },
    { "arabic_word": "النار",  "description": "A small campfire" }
  ],
  "full_prompt": "...",
  "status": "approved",
  "review_notes": null,
  "s3_keys": [
    "words/3f2a1b4c-.../الأرض_1.png",
    "words/3f2a1b4c-.../السماء_2.png",
    "words/3f2a1b4c-.../الماء_3.png",
    "words/3f2a1b4c-.../النار_4.png"
  ],
  "created_at": "2024-06-01T12:00:00+00:00",
  "updated_at": "2024-06-01T12:05:00+00:00"
}
```

---

## Setup

### 1. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and fill in your values:

```env
# AWS credentials (Nova Canvas + S3)
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...

# Nova Canvas model
NOVA_CANVAS_MODEL_ID=amazon.nova-canvas-v1:0

# S3 bucket
S3_BUCKET=your-bucket-name
S3_PREFIX=words

# Admin login
ADMIN_USERNAME=admin
ADMIN_PASSWORD=yourpassword

# Optional: set a non-empty value to enable API key auth
API_KEY=
```

### 2. IAM permissions required

The AWS credentials need:

- `bedrock:InvokeModel` on `arn:aws:bedrock:*::foundation-model/amazon.nova-canvas-v1:0`
- `s3:PutObject`, `s3:GetObject` on your S3 bucket
- `s3:ListBucket` on your S3 bucket (used to scan for manifests when listing images)

### 3. Run in development

```bash
docker compose --profile dev up --build
```

- Backend API: http://localhost:8000
- Admin UI: http://localhost:5174

### 4. Run in production

```bash
docker compose --profile prod up -d --build
```

The React app is built into the backend image and served by FastAPI. Nginx listens on port 80.

---

## Running locally without Docker

**Backend:**

```bash
python -m venv .venv
source .venv/bin/activate
pip install -e .
uvicorn app.main:app --reload
```

**Frontend:**

```bash
cd frontend
pnpm install
pnpm dev
```

The Vite dev server proxies `/api` to `http://localhost:8000`.

---

## Tech stack

| Layer | Technology |
|---|---|
| Image generation | Amazon Nova Canvas via AWS Bedrock (`bedrock-runtime`) |
| Image processing | Pillow (cut 512×512 → 4×256×256) |
| Backend | FastAPI |
| Frontend | React 18, TypeScript, Tailwind CSS, Vite |
| Package manager | pnpm |
| Container | Docker Compose (dev + prod profiles) |
| Storage | AWS S3 (source of truth — no database) |
