from pydantic import BaseModel
from typing import List, Optional

class ChatRequest(BaseModel):
    user_id: str
    message: str

class ChatMessage(BaseModel):
    role: str
    content: str

class ChatHistoryResponse(BaseModel):
    messages: List[ChatMessage]
    total_count: int

class WordComparison(BaseModel):
    word: str
    user_score: float
    movie_score: float

class MovieResponse(BaseModel):
    title: str
    genre: str
    vote_average: float
    description: str
    director: Optional[str] = None
    cast_members: Optional[str] = None
    runtime: Optional[int] = None
    tagline: Optional[str] = None
    content_similarity_score: float
    comparison_vector: List[WordComparison]

class RecommendationResponse(BaseModel):
    user_input_vi: str
    translated_input_en: str
    cleaned_query: str
    user_vector_analysis: List[dict]
    removed_stop_words: List[str]
    ai_logic_applied: str
    detected_moods: Optional[List[str]] = None
    user_profile_query: Optional[str] = None
    watched_history: Optional[List[dict]] = None
    results: List[MovieResponse]

