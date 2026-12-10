import pandas as pd
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from app.db.database import engine
from deep_translator import GoogleTranslator
from app.services.translation import to_english
import re

class RecommendByMood:
    def __init__(self):
        self.df = None
        self.tfidf_matrix = None
        self.vectorizer = TfidfVectorizer(
            stop_words='english',
            ngram_range=(1, 3), 
            max_df=0.4,
            min_df=2,
            sublinear_tf=True
        )
        self.translator = GoogleTranslator(source='vi', target='en')
        self.translator_to_vi = GoogleTranslator(source='en', target='vi')
        
        self.mood_map = {
            "vui vẻ": {
                "vi_keywords": ["vui", "phấn khởi", "hào hứng", "yêu đời", "vui vẻ", "tích cực", "hạnh phúc", "sảng khoái", "năng lượng", "cười", "yêu đời"],
                "keywords": "happy cheerful feel-good lighthearted comedy friendship positive joyful bright optimistic laugh",
                "boost_genres": ["Comedy", "Animation", "Family"],
                "avoid": ["Horror", "Tragedy", "Sad", "Depressing"]
            },
            "buồn": {
                "vi_keywords": ["buồn", "tệ", "chán", "thất vọng", "khóc", "cô đơn", "tâm trạng", "suy sụp", "nỗi buồn", "đau lòng", "cảm động", "chữa lành"],
                "keywords": "melancholy emotional healing inspiration hope deep heart-touching sad depressing tearjerker touching",
                "boost_genres": ["Drama", "Romance"],
                "avoid": ["Horror", "Action"]
            },
            "căng thẳng": {
                "vi_keywords": ["căng thẳng", "mệt mỏi", "stress", "áp lực", "nhức đầu", "bận rộn", "muốn nghỉ ngơi", "xả stress", "thư giãn", "bình yên", "nhẹ nhàng"],
                "keywords": "relaxing calm peaceful nature soft slow life meditation soothing tranquility comforting chill",
                "boost_genres": ["Documentary", "Animation", "Family"],
                "avoid": ["Thriller", "Action", "Horror", "War"]
            },
            "chán nản": {
                "vi_keywords": ["chán nản", "vô vị", "trống rỗng", "không biết làm gì", "nhàm chán", "nhạt nhẽo", "buồn chán", "muốn cái gì đó mới mẻ", "đổi gió"],
                "keywords": "exciting adventure fast-paced high energy mind-blowing spectacle intense surprising dynamic epic",
                "boost_genres": ["Action", "Adventure", "Sci-Fi", "Fantasy", "War"],
                "avoid": ["Documentary", "Slow"]
            },
            "thất tình": {
                "vi_keywords": ["thất tình", "chia tay", "tan vỡ", "người yêu cũ", "độc thân", "đá", "bị bỏ", "tình đơn phương", "đau khổ", "vết thương lòng"],
                "keywords": "romance moving on self-love new beginning heartbreak healing independent strong recovery broken heart",
                "boost_genres": ["Romance", "Comedy", "Drama"],
                "avoid": ["Tragedy", "Horror"]
            },
            "tò mò": {
                "vi_keywords": ["tò mò", "kịch tính", "bí ẩn", "hack não", "suy luận", "hồi hộp", "bất ngờ", "plot twist", "thách thức", "trinh thám"],
                "keywords": "mystery puzzle mind-bending plot-twist intellectual suspense investigate investigation complex brain",
                "boost_genres": ["Mystery", "Thriller", "Crime", "Sci-Fi"],
                "avoid": ["Comedy", "Family"]
            },
            "sợ hãi": {
                "vi_keywords": ["sợ", "kinh dị", "ma", "rùng rợn", "ám ảnh", "giật gân", "đáng sợ", "thót tim", "hù dọa"],
                "keywords": "horror scary ghost supernatural creepy terrifying nightmare jump-scare dark blood",
                "boost_genres": ["Horror", "Thriller"],
                "avoid": ["Comedy", "Animation"]
            },
            "truyền cảm hứng": {
                "vi_keywords": ["động lực", "truyền cảm hứng", "mạnh mẽ", "vượt khó", "thành công", "nỗ lực", "cố gắng", "ước mơ", "kiên trì"],
                "keywords": "inspirational motivational success perseverance struggle triumph dream ambitious power heroic",
                "boost_genres": ["Drama", "History", "Sport", "Documentary"],
                "avoid": ["Horror"]
            },
            "hành động": {
                "vi_keywords": ["đánh nhau", "máu lửa", "gay cấn", "hành động", "siêu anh hùng", "bắn nhau", "đua xe", "chiến tranh"],
                "keywords": "action superhero battle fight combat explosion racing war warrior adrenaline",
                "boost_genres": ["Action", "War", "Western"],
                "avoid": ["Romance", "Slow"]
            }
        }

        self.load_data()

    def clean_text(self, text):
        if not text: return ""
        return " ".join(re.sub(r'[^a-z0-9\s]', ' ', str(text).lower()).split())

    def load_data(self):
        query = "SELECT * FROM movies"
        self.df = pd.read_sql(query, engine).reset_index(drop=True)

        self.df['ai_soup'] = (
            (self.df['genre'].apply(self.clean_text) + ' ') * 10 + 
            (self.df['keywords'].apply(self.clean_text) + ' ') * 15 + 
            self.df['description'].apply(self.clean_text)
        )
        self.tfidf_matrix = self.vectorizer.fit_transform(self.df['ai_soup'])
        print(f"--- AI Mood Engine: Emotional Intelligence Deployed ---")

    def recommend_by_mood(self, user_input_vi, top_n=5, user_input_en=None):
        try:
            user_input_en = to_english(user_input_vi, user_input_en)
            user_input_vi_lower = user_input_vi.lower()
            
            detected_moods = []
            mood_keywords_to_add = ""
            boost_genres = []
            avoid_genres_vibe = []

            for mood_label, data in self.mood_map.items():
                if any(vi_kw in user_input_vi_lower for vi_kw in data['vi_keywords']):
                    detected_moods.append(mood_label)
                    mood_keywords_to_add += " " + data['keywords']
                    boost_genres.extend(data['boost_genres'])
                    avoid_genres_vibe.extend(data['avoid'])

            query_combined = f"{user_input_en} {mood_keywords_to_add}".strip()
            query_clean = self.clean_text(query_combined)

            user_vec_sparse = self.vectorizer.transform([query_clean])
            feature_names = self.vectorizer.get_feature_names_out()
            
            non_zero_indices = user_vec_sparse.nonzero()[1]
            scored_words = [str(feature_names[idx]) for idx in non_zero_indices]
            
            user_vector_analysis = []
            for idx in non_zero_indices:
                user_vector_analysis.append({
                    "word": str(feature_names[idx]),
                    "score": round(float(user_vec_sparse[0, idx]), 4)
                })
            user_vector_analysis = sorted(user_vector_analysis, key=lambda x: x['score'], reverse=True)

            query_words = set(query_clean.split())
            removed_words = [word for word in query_words if word not in scored_words]

            cosine_sim = cosine_similarity(user_vec_sparse, self.tfidf_matrix).flatten()
            raw_content_scores = cosine_sim.copy()
            final_scores = cosine_sim.copy()

            applied_logic = "TF-IDF + Cosine Similarity"
            if detected_moods:
                for genre in set(boost_genres):
                    mask = self.df['genre'].str.contains(genre, case=False, na=False)
                    final_scores[mask] *= 2.0
                for avoid in set(avoid_genres_vibe):
                    mask = (self.df['genre'].str.contains(avoid, case=False, na=False) | 
                           self.df['description'].str.contains(avoid, case=False, na=False))
                    final_scores[mask] *= 0.1

            vote_boost_values = (self.df['vote_average'].values / 10) ** 2 
            final_scores *= vote_boost_values

            top_indices = final_scores.argsort()[-top_n:][::-1]
            results_list = []
            
            # word -> column index (dict lookup instead of scanning feature_names per word)
            vocab = self.vectorizer.vocabulary_
            for idx in top_indices:
                row = self.df.iloc[idx]
                movie_vec = self.tfidf_matrix[idx].toarray().ravel()

                comparison_vector = []
                for word_info in user_vector_analysis:
                    word = word_info['word']
                    word_idx = vocab.get(word)
                    movie_score = round(float(movie_vec[word_idx]), 4) if word_idx is not None else 0.0
                        
                    comparison_vector.append({
                        "word": word,
                        "user_score": word_info['score'],
                        "movie_score": movie_score
                    })

                results_list.append({
                    "title": str(row['title']),
                    "genre": str(row['genre']),
                    "vote_average": float(row['vote_average']),
                    "description": str(row['description']),
                    "director": str(row['director']) if pd.notna(row['director']) else None,
                    "cast_members": str(row['cast_members']) if pd.notna(row['cast_members']) else None,
                    "runtime": int(row['runtime']) if pd.notna(row['runtime']) else 0,
                    "tagline": str(row['tagline']) if pd.notna(row['tagline']) else None,
                    "content_similarity_score": round(float(raw_content_scores[idx]), 4),
                    "comparison_vector": comparison_vector 
                })

            return {
                "user_input_vi": user_input_vi,
                "translated_input_en": user_input_en,
                "detected_moods": detected_moods,
                "cleaned_query": query_clean,
                "removed_stop_words": removed_words,
                "user_vector_analysis": user_vector_analysis,
                "ai_logic_applied": applied_logic,
                "results": results_list
            }
            
        except Exception as e:
            print(f"Error in recommend_by_mood: {e}")
            import traceback
            traceback.print_exc()
            return {"error": str(e), "results": []}
