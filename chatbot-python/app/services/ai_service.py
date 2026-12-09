import google.generativeai as genai
from app.core.config import Config
from app.services.recomend_by_description import RecommendByDescription
from app.services.recommend_by_mood import RecommendByMood
from app.services.recommend_by_history import RecommendByHistory

class AIService:
    def __init__(self):
        genai.configure(api_key=Config.GEMINI_API_KEY)
        
        # Initialize custom recommendation engines
        self.recommender_description = RecommendByDescription()
        self.recommender_mood = RecommendByMood()
        self.recommender_history = RecommendByHistory()

        # Define tools for Gemini
        tools = [
            self.get_recommendations_by_description,
            self.get_recommendations_by_mood,
            self.get_recommendations_by_history
        ]

        self.model = genai.GenerativeModel(
            model_name=Config.GEMINI_MODEL,
            tools=tools,
            system_instruction=(
                "BẠN PHẢI SỬ DỤNG CÁC CÔNG CỤ DƯỚI ĐÂY ĐỂ LẤY DANH SÁCH PHIM. KHÔNG ĐƯỢC TỰ BỊA RA PHIM.\n"
                "Khi người dùng yêu cầu gợi ý phim, hãy XÁC ĐỊNH MỤC ĐÍCH và GỌI CÔNG CỤ TƯƠNG ỨNG NGAY LẬP TỨC:\n"
                "- Nếu họ nói về TÂM TRẠNG (buồn, vui, chán, mệt, cần giải sầu, thất tình...): BẮT BUỘC dùng get_recommendations_by_mood.\n"
                "- Nếu họ tìm theo NỘI DUNG/CỐT TRUYỆN: BẮT BUỘC dùng get_recommendations_by_description.\n"
                "- Nếu họ hỏi dựa trên LỊCH SỬ XEM PHIM của họ: BẮT BUỘC dùng get_recommendations_by_history.\n"
                "Chỉ trả lời trực tiếp mà không dùng công cụ nếu đó chỉ là câu chào hỏi bình thường. "
                "Sau khi nhận được kết quả từ công cụ, hãy giới thiệu phim một cách tự nhiên và đồng cảm với người dùng."
            )
        )

    def get_recommendations_by_description(self, description: str, description_en: str = ""):
        """
        Gợi ý phim dựa trên mô tả nội dung hoặc cốt truyện.
        Args:
            description: Mô tả nội dung phim người dùng muốn tìm, giữ nguyên tiếng Việt (ví dụ: 'phim hành động kịch tính', 'phim tình cảm lãng mạn').
            description_en: Bản dịch tiếng Anh của description (ví dụ: 'thrilling action movie'). Luôn điền.
        """
        print(f"\n{'='*50}\nAI DANG GOI HAM: get_recommendations_by_description\nTham so (description): '{description}'\n{'='*50}\n")
        try:
            result = self.recommender_description.recommend(description, top_n=5, user_input_en=description_en)
            return self._format_results(result)
        except Exception as e:
            return {"error": str(e)}

    def get_recommendations_by_mood(self, mood_description: str, mood_description_en: str = ""):
        """
        Gợi ý phim dựa trên tâm trạng hoặc cảm xúc của người dùng.
        Args:
            mood_description: Mô tả tâm trạng hiện tại, giữ nguyên tiếng Việt (ví dụ: 'vui vẻ', 'buồn', 'căng thẳng', 'thất tình').
            mood_description_en: Bản dịch tiếng Anh của mood_description (ví dụ: 'sad, need cheering up'). Luôn điền.
        """
        print(f"\n{'='*50}\nAI DANG GOI HAM: get_recommendations_by_mood\nTham so (mood_description): '{mood_description}'\n{'='*50}\n")
        try:
            result = self.recommender_mood.recommend_by_mood(mood_description, top_n=5, user_input_en=mood_description_en)
            return self._format_results(result)
        except Exception as e:
            return {"error": str(e)}

    def get_recommendations_by_history(self):
        """
        Gợi ý phim dựa trên lịch sử những phim người dùng đã xem.
        """
        print(f"\n{'='*50}\nAI DANG GOI HAM: get_recommendations_by_history\nTham so: (Khong co, tu dong lay tu lich su DB)\n{'='*50}\n")
        try:
            result = self.recommender_history.recommend_based_on_history(top_n=5)
            return self._format_results(result)
        except Exception as e:
            return {"error": str(e)}

    def _format_results(self, result):
        """Rút gọn kết quả để AI dễ xử lý và không bị quá tải token."""
        if not result or "error" in result:
            return {"error": result.get("error", "Unknown error")}
        
        formatted_movies = []
        for movie in result.get("results", []):
            formatted_movies.append({
                "title": movie.get("title"),
                "genre": movie.get("genre"),
                "vote_average": movie.get("vote_average"),
                "description": movie.get("description"),
                "director": movie.get("director")
            })
        return {"movies": formatted_movies, "ai_logic": result.get("ai_logic_applied")}

    # Generate response
    def generate_response(self, user_id, message, history):
        chat_session = self.model.start_chat(history=history, enable_automatic_function_calling=True)
        response = chat_session.send_message(message)
        return response.text
