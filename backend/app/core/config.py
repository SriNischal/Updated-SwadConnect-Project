from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    PROJECT_NAME: str = "SwadConnect API"
    ENVIRONMENT: str = "local"
    API_V1_PREFIX: str = "/api/v1"
    DATABASE_URL: str = "postgresql+psycopg://swad:swad@localhost:5432/swadconnect"
    JWT_SECRET: str = "change-me"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7
    CORS_ORIGINS: list[str] = [
        "http://localhost:5181",  # admin
        "http://localhost:5182",  # partner
        "http://localhost:5183",  # rider
        "http://localhost:5184",  # customer
    ]


settings = Settings()
