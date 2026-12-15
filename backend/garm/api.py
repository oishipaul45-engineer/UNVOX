from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from .engine import classify

class AssistanceText(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    @field_validator('message')
    @classmethod
    def nonempty(cls, value):
        if not value.strip():
            raise ValueError('Request must not be blank')
        return value.strip()

def make_garm_router(current_user):
    router = APIRouter(prefix='/api/garm', tags=['GARM'])
    @router.post('/analyze')
    def analyze(body: AssistanceText, user=Depends(current_user)):
        return classify(body.message)
    return router
