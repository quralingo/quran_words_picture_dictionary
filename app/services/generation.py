import json
import random
from app.aws import make_session
from app.config import settings
import requests

_SINGLE_PROMPT_PREFIX = (
    "Flat vector educational illustration. Rounded simple geometric shapes. "
    "Friendly children's educational artwork. Bright cheerful colors. "
    "Background color #DEE3E1. No outlines. No gradients. No text. Centered composition."
    "\n\nScene:\n"
)

_SINGLE_NEGATIVE_PROMPT = (
    "photorealistic, realistic, 3d render, watermark, logo, text, signature, "
    "dark, horror, violence, multiple scenes"
)


def build_single_image_prompt(description: str) -> str:
    return _SINGLE_PROMPT_PREFIX + description


def generate_single_image(description: str) -> tuple[str, str]:
    """Call Nova Canvas for a single 512×512 illustration. Returns (base64_image, full_prompt)."""
    full_prompt = build_single_image_prompt(description)

    session = make_session()
    client = session.client("bedrock-runtime", region_name=settings.AWS_REGION)

    body = {
        "taskType": "TEXT_IMAGE",
        "textToImageParams": {
            "text": full_prompt,
            "negativeText": _SINGLE_NEGATIVE_PROMPT,
        },
        "imageGenerationConfig": {
            "numberOfImages": 1,
            "height": 512,
            "width": 512,
            "cfgScale": 8.0,
            "seed": random.randint(0, 2147483646),
        },
    }

    response = client.invoke_model(
        modelId=settings.NOVA_CANVAS_MODEL_ID,
        body=json.dumps(body),
        contentType="application/json",
        accept="application/json",
    )

    result = json.loads(response["body"].read())

    if result.get("error"):
        raise RuntimeError(f"Nova Canvas error: {result['error']}")

    return result["images"][0], full_prompt


def generate_single_image_openai(description: str) -> tuple[str, str]:
    """Call OpenAI GPT-Image for a single 512×512 illustration. Returns (base64_image, full_prompt)."""
    full_prompt = build_single_image_prompt(description)

    response = requests.post(
        "https://api.openai.com/v1/images/generations",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
        },
        json={
            "model": settings.IMAGE_MODEL,
            "prompt": full_prompt,
            "size": "1024x1024",
            "quality": "medium",
        },
        timeout=60,
    )
    response.raise_for_status()
    result = response.json()

    return result["data"][0]["b64_json"], full_prompt


_PROMPT_TEMPLATE = """\
Create one single square image containing four equal-sized square illustrations (each 256x256 pixels) arranged in a 2x2 grid. This image will be used in a mobile application that teaches Quran vocabulary to children, adult learners, and new converts.
GENERAL DESIGN GUIDELINES (FOR ALL FOUR IMAGES):
Each of the four square illustrations must:
Use a friendly, colorful, and simple illustration style
Be created in bright, cheerful colors.
Have a consistent background color of #DEE3E1.
Contain no outlines or strokes on any shapes — use flat colors only
Use minimal shapes and details for clarity
Be instantly recognizable and engaging
Be culturally respectful and appropriate for children and adults alike
Avoid gradients or complex shading (use flat or very minimal shading only)
Contain no text or symbols — only visual illustrations
Be optimized for mobile viewing, especially at small sizes
Should look playful, cheerful, and visually attractive

PURPOSE:
These four square images will be shown as multiple-choice options in a vocabulary game. The user will choose the image that matches the given Arabic word.
CURRENT WORD TO ILLUSTRATE:
{correct_arabic_word}
CONTENT OF THE FOUR ILLUSTRATIONS (LEFT TO RIGHT, TOP TO BOTTOM):
Correct Answer (Image 1, top left)
Arabic word: {word_1}
Clearly depict: {desc_1}

Incorrect Answer (Image 2, top right)
Arabic word: {word_2}
Clearly depict: {desc_2}

Incorrect Answer (Image 3, bottom left)
Arabic word: {word_3}
Clearly depict: {desc_3}

Incorrect Answer (Image 4, bottom right)
Arabic word: {word_4}
Clearly depict: {desc_4}

Please design this as a single image, not as four separate files. All illustrations must be square, 256x256 pixels, evenly spaced within the full image. Do not use strokes, only flat colors. Keep illustrations with no background other than the unified background color of #DEE3E1.\
"""


def build_prompt(entries: list[dict]) -> str:
    """entries: list of 4 dicts with keys arabic_word and description."""
    return _PROMPT_TEMPLATE.format(
        correct_arabic_word=entries[0]["arabic_word"],
        word_1=entries[0]["arabic_word"],
        desc_1=entries[0]["description"],
        word_2=entries[1]["arabic_word"],
        desc_2=entries[1]["description"],
        word_3=entries[2]["arabic_word"],
        desc_3=entries[2]["description"],
        word_4=entries[3]["arabic_word"],
        desc_4=entries[3]["description"],
    )


def generate_image(entries: list[dict]) -> tuple[str, str]:
    """Call Nova Canvas and return (base64_image_string, full_prompt).

    entries: list of 4 dicts with keys arabic_word and description.
    """
    full_prompt = build_prompt(entries)

    session = make_session()
    client = session.client("bedrock-runtime", region_name=settings.AWS_REGION)

    body = {
        "taskType": "TEXT_IMAGE",
        "textToImageParams": {
            "text": full_prompt,
        },
        "imageGenerationConfig": {
            "numberOfImages": 1,
            "height": 512,
            "width": 512,
            "cfgScale": 8.0,
            "seed": random.randint(0, 2147483646),
        },
    }

    response = client.invoke_model(
        modelId=settings.NOVA_CANVAS_MODEL_ID,
        body=json.dumps(body),
        contentType="application/json",
        accept="application/json",
    )

    result = json.loads(response["body"].read())

    if result.get("error"):
        raise RuntimeError(f"Nova Canvas error: {result['error']}")

    return result["images"][0], full_prompt

    
_EDIT_SYSTEM_INSTRUCTION = (
    "You are editing an existing illustration. "
    "Apply ONLY the change described below. "
    "Do not alter the composition, characters, colors, background, or any other "
    "element that is not explicitly mentioned. "
    "Keep the same flat vector illustration style, the same background color #DEE3E1, "
    "no outlines, no gradients, no text.\n\n"
    "Requested change: {correction}"
)


def edit_image_openai(image_bytes: bytes, correction_prompt: str) -> tuple[str, str]:
    """Call OpenAI GPT-Image edit endpoint to apply a targeted correction to an
    existing image, preserving everything else. Returns (base64_image, full_prompt).
    """
    full_prompt = _EDIT_SYSTEM_INSTRUCTION.format(correction=correction_prompt)

    response = requests.post(
        "https://api.openai.com/v1/images/edits",
        headers={
            "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
        },
        data={
            "model": settings.IMAGE_MODEL,
            "prompt": full_prompt,
            "size": "1024x1024",
        },
        files={
            "image[]": ("reference.png", image_bytes, "image/png"),
        },
        timeout=60,
    )
    response.raise_for_status()
    result = response.json()

    return result["data"][0]["b64_json"], full_prompt