from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    API_KEY: str = ""  # Empty = auth disabled (dev mode)
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = "admin"

    AWS_REGION: str = "us-east-1"
    NOVA_CANVAS_MODEL_ID: str = "amazon.nova-canvas-v1:0"
    NOVA_PRO_MODEL_ID: str = "amazon.nova-pro-v1:0"
    AWS_PROFILE: str | None = None
    AWS_ACCESS_KEY_ID: str | None = None
    AWS_SECRET_ACCESS_KEY: str | None = None

    S3_BUCKET: str = "quralingo-images"
    S3_PREFIX: str = "words"

    # OpenAI (GPT-Image pipeline)
    OPENAI_API_KEY: str = ""
    TEXT_MODEL: str = "gpt-5.4-mini"
    IMAGE_MODEL: str = "gpt-image-1"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
