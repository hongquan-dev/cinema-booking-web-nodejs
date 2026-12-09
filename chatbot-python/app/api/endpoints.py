from fastapi import APIRouter, HTTPException, Query
from app.models.schemas import ChatRequest, ChatHistoryResponse, RecommendationResponse
from app.db.database import load_chat_history, save_chat_message, get_chat_history_with_count
from app.services.ai_service import AIService
from app.services.recomend_by_description import RecommendByDescription
from app.services.recommend_by_mood import RecommendByMood
from app.services.recommend_by_history import RecommendByHistory

router = APIRouter()
ai_service = AIService()
recommender = RecommendByDescription()
mood_recommender = RecommendByMood()
history_recommender = RecommendByHistory()

# Endpoint for chat with AI service
@router.post("/chat")
async def chat(request: ChatRequest):
    try:
        # 1. Get chat history from Postgres
        history = load_chat_history(request.user_id)
        
        # 2. Call AI processing (Gemini will automatically call movie_service if needed)
        bot_reply = ai_service.generate_response(request.user_id, request.message, history)
        
        # 3. Save chat history to Postgres
        save_chat_message(request.user_id, "user", request.message)
        save_chat_message(request.user_id, "model", bot_reply)
        
        return {"reply": bot_reply}
    except Exception as e:
        print(f"Error: {e}")
        raise HTTPException(status_code=500, detail="Internal Server Error")

# Endpoint for chat history
@router.get("/chat-history/{user_id}", response_model=ChatHistoryResponse)
async def get_history(user_id: str, limit: int = 20):
    try:
        messages, total_count = get_chat_history_with_count(user_id, limit)
        return ChatHistoryResponse(messages=messages, total_count=total_count)
    except Exception as e:
        print(f"Error fetching history: {e}")
        raise HTTPException(status_code=500, detail="Internal Server Error")

# Endpoint for recommend by description
@router.get("/recommend-by-description", response_model=RecommendationResponse)
async def recommend_by_description(
    description: str = Query(..., description="Mô tả bộ phim bạn muốn tìm bằng tiếng Việt"),
    top_n: int = Query(5, ge=1, le=20)
):
    return recommender.recommend(description, top_n=top_n)

# Endpoint for recommend by mood
@router.get("/recommend-by-mood", response_model=RecommendationResponse)
async def recommend_by_mood(
    mood: str = Query(..., description="Cảm xúc hiện tại của bạn hoặc mô tả bộ phim theo cảm xúc"),
    top_n: int = Query(5, ge=1, le=20)
):
    return mood_recommender.recommend_by_mood(mood, top_n=top_n)

# Endpoint for recommend by history
@router.get("/recommend-by-history", response_model=RecommendationResponse)
async def recommend_by_history(
    top_n: int = Query(5, ge=1, le=20)
):
    return history_recommender.recommend_based_on_history(top_n=top_n)

# Endpoint for translate text
@router.get("/translate")
async def translate_text(text: str = Query(...)):
    try:
        translated = recommender.translate_to_vi(text)
        return {"translated_text": translated}
    except Exception as e:
        print(f"Error in translation endpoint: {e}")
        raise HTTPException(status_code=500, detail="Translation failed")
