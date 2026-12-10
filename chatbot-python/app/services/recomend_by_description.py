import pandas as pd
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from app.db.database import engine
from deep_translator import GoogleTranslator
from app.services.translation import to_english
import re

class RecommendByDescription:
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
        print(f"--- AI Engine V6: Semantic Intelligence Deployed ---")

    def translate_to_vi(self, text):
        try:
            return self.translator_to_vi.translate(text)
        except Exception as e:
            print(f"Translation Error: {e}")
            return text

    def recommend(self, user_input_vi, top_n=5, user_input_en=None):
        try:
            user_input_en = to_english(user_input_vi, user_input_en)
            query_clean = self.clean_text(user_input_en)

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
            bad_intent = re.search(r'(don t like|hate|no|not|without|stop)\s+(\w+)', query_clean)
            if bad_intent:
                disliked_topic = bad_intent.group(2)
                applied_logic += f" | Negative Intent: {disliked_topic}"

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
                    comparison_vector.append({
                        "word": word,
                        "user_score": word_info['score'],
                        "movie_score": round(float(movie_vec[vocab[word]]), 4)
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
                "cleaned_query": query_clean,
                "removed_stop_words": removed_words,
                "user_vector_analysis": user_vector_analysis,
                "ai_logic_applied": applied_logic,
                "results": results_list
            }
            
        except Exception as e:
            print(f"Error: {e}")
            return {"error": str(e), "results": []}