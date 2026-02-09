import os

SECRET_KEY = os.getenv("SESSION_SECRET", "dev-secret-key-change-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 480
DATABASE_URL = os.getenv("INTELICO_DB_URL", "sqlite:///./intelico.db")
TIMEZONE = "America/Mazatlan"
CURRENCY = "MXN"
