# Quran Words Picture Dictionary

An AI-assisted image generation and human-validation pipeline for producing illustrated vocabulary images for a Quranic word-learning mobile app. For each Arabic word in the vocabulary list, it generates a single 512×512 illustration using Amazon Nova Canvas, with an LLM-assisted description step powered by Amazon Nova Pro.

S3 is the sole source of truth — there is no database. Every word is tracked through a `manifest.json` stored alongside its image in the bucket, keyed by word ID.

---

## How it works

1. **Select a word** — Choose any unprocessed word from the Quran vocabulary list (18,276 words sourced from `app/data/unique_words.json`). Words with an existing manifest are excluded from the unprocessed list.

2. **Generate a description** — Click "Generate with AI" to call Amazon Nova Pro (via the `converse` API). The LLM returns a single-sentence visual scene description appropriate for an educational illustration. The description is saved to the word's manifest.

3. **Edit description (optional)** — Review and edit the AI-generated description in the text area, then click "Save Description".

4. **Generate illustration** — Click "Generate Illustration" to call Amazon Nova Canvas. The backend builds a styled prompt (flat vector, #DEE3E1 background, no text) around the description and generates a 512×512 PNG. The image is uploaded to S3 and the manifest is set to status `draft`.

5. **Review** — The image is displayed in the UI. You can:
   - **Approve** — Sets manifest status to `approved`.
   - **Reject** — Sets status to `rejected` with optional notes.
   - **Regenerate** — Generates a new image from the same description (overwrites the previous image in S3), returning to `draft` status.

---

## Status flow

```
(no manifest)
     │
     ▼
 pending_image  ← description saved (via AI or manual)
     │
     ▼
   draft        ← image generated
     │
   ┌─┴──────────┐
   ▼            ▼
approved     rejected  → edit description → pending_image
                       → regenerate       → draft
```

---

## Project structure

```
.
├── app/                          # FastAPI backend
│   ├── main.py                   # App entry point, router registration
│   ├── config.py                 # Settings via pydantic-settings / .env
│   ├── auth.py                   # X-API-Key header dependency
│   ├── aws.py                    # boto3 session factory
│   ├── data/
│   │   └── unique_words.json     # 18,276 unique Quranic words (id, text, en, count)
│   ├── schemas/
│   │   ├── image.py              # Legacy Pydantic schemas (4-word grid flow)
│   │   └── word.py               # Word workflow schemas
│   ├── services/
│   │   ├── llm_description.py    # Nova Pro converse call → illustration description
│   │   ├── generation.py         # Single-image prompt builder + Nova Canvas API call
│   │   └── s3_upload.py          # Word manifest CRUD + image upload/retrieval
│   └── api/v1/
│       ├── auth.py               # POST /auth/login
│       ├── words.py              # Full word workflow endpoints
│       └── images.py             # Legacy 4-grid endpoints (kept for backward compat)
├── frontend/                     # React + TypeScript + Tailwind admin UI
│   └── src/pages/
│       ├── WordSelectorPage.tsx  # Browse/filter word list, start workflow
│       ├── WordWorkflowPage.tsx  # Per-word: generate description → image → review
│       └── DashboardPage.tsx     # Pipeline stats + progress bar
├── experiment/
│   ├── nova-request.json         # Example Nova Pro converse request
│   ├── sd-request.json           # Example Nova Canvas image request
│   └── titan-response.json       # Example image response (base64 PNG)
├── docker-compose.yml            # Dev and prod profiles
├── Dockerfile                    # Dev backend image
├── Dockerfile.prod               # Multi-stage prod image (React built in)
├── nginx.conf                    # Reverse proxy for prod
└── pyproject.toml                # Python dependencies
```

---

## S3 layout

Each word's assets live under a numeric folder matching the word's ID in `unique_words.json`:

```
words/{word_id}/manifest.json    ← always present; holds all metadata and status
words/{word_id}/image.png        ← generated illustration (present from draft onwards)
```

`manifest.json` format:

```json
{
  "word_id": 42,
  "arabic_text": "الكافرين",
  "english_meaning": "disbelievers",
  "illustration_description": "A group of people turning their backs on a radiant light emanating from a holy book.",
  "full_prompt": "Flat vector educational illustration...\n\nScene:\nA group of people...",
  "status": "approved",
  "review_notes": null,
  "image_s3_key": "words/42/image.png",
  "created_at": "2024-06-01T12:00:00+00:00",
  "updated_at": "2024-06-01T12:05:00+00:00"
}
```

Status values: `pending_image` | `draft` | `approved` | `rejected`

---

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/words/stats` | Pipeline stats (counts per status) |
| GET | `/api/v1/words/` | Paginated word list with manifest status |
| GET | `/api/v1/words/{word_id}` | Word details + manifest |
| POST | `/api/v1/words/{word_id}/generate-description` | Call Nova Pro → save description |
| PUT | `/api/v1/words/{word_id}/description` | Update description manually |
| POST | `/api/v1/words/{word_id}/generate-image` | Generate image via Nova Canvas |
| GET | `/api/v1/words/{word_id}/image` | Fetch generated PNG |
| POST | `/api/v1/words/{word_id}/approve` | Approve image |
| POST | `/api/v1/words/{word_id}/reject` | Reject image with optional notes |
| POST | `/api/v1/words/{word_id}/regenerate` | Regenerate image (keeps description) |

---

## Setup

### 1. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
# AWS credentials
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...

# Models
NOVA_CANVAS_MODEL_ID=amazon.nova-canvas-v1:0
NOVA_PRO_MODEL_ID=amazon.nova-pro-v1:0

# S3 bucket
S3_BUCKET=your-bucket-name
S3_PREFIX=words

# Admin login
ADMIN_USERNAME=admin
ADMIN_PASSWORD=yourpassword

# Optional: non-empty value enables API key auth
API_KEY=
```

### 2. IAM permissions required

The AWS credentials need:

- `bedrock:InvokeModel` on `arn:aws:bedrock:*::foundation-model/amazon.nova-canvas-v1:0`
- `bedrock:Converse` on `arn:aws:bedrock:*::foundation-model/amazon.nova-pro-v1:0`
- `s3:PutObject`, `s3:GetObject` on your S3 bucket
- `s3:ListBucket` on your S3 bucket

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
| Description generation | Amazon Nova Pro via AWS Bedrock (`bedrock-runtime converse`) |
| Image generation | Amazon Nova Canvas via AWS Bedrock (`bedrock-runtime invoke_model`) |
| Backend | FastAPI (async) |
| Frontend | React 18, TypeScript, Tailwind CSS, Vite |
| Package manager | pnpm |
| Container | Docker Compose (dev + prod profiles) |
| Storage | AWS S3 (sole source of truth — no database) |
