from app.aws import make_session
from app.config import settings

_SYSTEM_PROMPT = (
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
    "Word: {word}"
)


def generate_description(english_meaning: str) -> str:
    """Call Amazon Nova Pro via bedrock-runtime converse to get an illustration description."""
    session = make_session()
    client = session.client("bedrock-runtime", region_name=settings.AWS_REGION)

    response = client.converse(
        modelId=settings.NOVA_PRO_MODEL_ID,
        messages=[
            {
                "role": "user",
                "content": [{"text": _SYSTEM_PROMPT.format(word=english_meaning)}],
            }
        ],
        inferenceConfig={
            "temperature": 0.2,
            "topP": 0.9,
            "maxTokens": 100,
        },
    )

    return response["output"]["message"]["content"][0]["text"].strip()
