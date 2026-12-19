from fastapi import FastAPI

from app.config import get_settings
from app.routes import auth_router, properties_router

app = FastAPI(title=get_settings().app_name)
app.include_router(auth_router)
app.include_router(properties_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
