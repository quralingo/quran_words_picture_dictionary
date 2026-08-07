import requests
from app.config import settings
_SYSTEM_PROMPT_OPENAI = (
    "You are an expert educational illustrator for Quran vocabulary.\n\n"
    "Your task is to convert ONE vocabulary concept into ONE visual scene.\n\n"
    "Rules:\n"
    "- Return exactly ONE sentence.\n"
    "- Describe only what should appear in the illustration.\n"
    "- No artistic style.\n"
    "- No colors.\n"
    "- No rendering terms.\n"
    "- No camera terms.\n"
    "- No explanation.\n"
    "- No markdown.\n"
    "- No quotes.\n"
    "- Make the illustration culturally respectful.\n"
    "- Prefer actions over labels.\n\n"
    "Arabic word: {arabic_word}\n"
    "English meaning: {word}"
)


def generate_description_openai(arabic_word: str, english_meaning: str) -> str:
    """Call OpenAI (GPT) to get an illustration description."""
    response = requests.post(
        "https://api.openai.com/v1/chat/completions",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
        },
        json={
            "model": settings.TEXT_MODEL,
            "messages": [
                {
                    "role": "user",
                    "content": _SYSTEM_PROMPT_OPENAI.format(
                        arabic_word=arabic_word, word=english_meaning
                    ),
                }
            ],
            "temperature": 0.2,
            "max_tokens": 100,
        },
        timeout=30,
    )
    response.raise_for_status()
    result = response.json()

    return result["choices"][0]["message"]["content"].strip()
