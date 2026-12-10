import pandas as pd
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from app.db.database import engine
from collections import Counter
import json
import re

class RecommendByHistory:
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
        # Cleaned columns for the per-request boosts in recommend_based_on_history
        self.df['_title_clean'] = self.df['title'].apply(self.clean_text)
        self.df['_director_clean'] = self.df['director'].apply(self.clean_text)
        self.df['_cast_clean'] = self.df['cast_members'].apply(self.clean_text)
        self.df['_genre_lower'] = self.df['genre'].astype(str).str.lower()
        print(f"--- AI History Engine: Semantic DNA Ready ---")

    def get_watched_history(self):
        """Lấy lịch sử xem phim từ Database và chuẩn hóa dữ liệu JSON"""
        try:
            query = "SELECT * FROM watched_movies"
            history_df = pd.read_sql(query, engine)
            
            if history_df.empty:
                return pd.DataFrame()

            json_cols = ['selected_genres', 'selected_directors', 'selected_actors']
            for col in json_cols:
                if col in history_df.columns:
                    history_df[col] = history_df[col].apply(
                        lambda x: x if isinstance(x, list) else (json.loads(x) if isinstance(x, str) else [])
                    )
            return history_df
        except Exception as e:
            print(f"Database Error: {e}")
            return pd.DataFrame()

    def recommend_based_on_history(self, top_n=5):
        try:
            history_df = self.get_watched_history()
            if history_df.empty:
                print("History is empty.")
                return {
                    "user_input_vi": "",
                    "translated_input_en": "",
                    "cleaned_query": "",
                    "user_vector_analysis": [],
                    "removed_stop_words": [],
                    "ai_logic_applied": "No history found",
                    "results": []
                }

            all_genres = [g for sublist in history_df['selected_genres'] for g in sublist]
            all_directors = [d for sublist in history_df['selected_directors'] for d in sublist]
            all_actors = [a for sublist in history_df['selected_actors'] for a in sublist]

            top_genres = [g for g, _ in Counter(all_genres).most_common(3)]
            top_directors = [d for d, _ in Counter(all_directors).most_common(2)]
            top_actors = [a for a, _ in Counter(all_actors).most_common(5)]

            history_descriptions = " ".join(history_df['description'].fillna("").tolist())
            
            genre_boost = (" ".join(top_genres) + " ") * 20
            director_boost = (" ".join(top_directors) + " ") * 15
            actor_boost = (" ".join(top_actors) + " ") * 10
            
            user_profile_query = f"{history_descriptions} {genre_boost} {director_boost} {actor_boost}"
            query_clean = self.clean_text(user_profile_query)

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
            removed_words = sorted([word for word in query_words if word not in scored_words])
            
            cleaned_profile_query = " ".join([word for word in query_clean.split() if word in scored_words])

            cosine_sim = cosine_similarity(user_vec_sparse, self.tfidf_matrix).flatten()
            raw_content_scores = cosine_sim.copy()
            final_scores = cosine_sim.copy()

            watched_titles = {self.clean_text(t) for t in history_df['movie_name'].tolist()}

            # Boosts computed per column (cleaned columns are built once in load_data) instead of a per-row loop
            def contains_any(col, needles):
                mask = np.zeros(len(self.df), dtype=bool)
                for n in needles:
                    mask |= col.str.contains(n, regex=False).to_numpy()
                return mask

            director_hit = contains_any(self.df['_director_clean'], [self.clean_text(d) for d in top_directors])
            actor_hit = contains_any(self.df['_cast_clean'], [self.clean_text(a) for a in top_actors])
            genre_hit = contains_any(self.df['_genre_lower'], [g.lower() for g in top_genres])
            vote = self.df['vote_average'].to_numpy(dtype=float)

            final_scores *= np.where(director_hit, 1.5, 1.0)
            final_scores *= np.where(actor_hit, 1.3, 1.0)
            final_scores *= np.where(genre_hit, 1.2, 1.0)
            final_scores *= np.where(vote < 5.5, 0.5, np.where(vote > 8.0, 1.2, 1.0))
            final_scores[self.df['_title_clean'].isin(watched_titles).to_numpy()] = -1.0

            top_indices = final_scores.argsort()[-top_n:][::-1]
            results_list = []
            
            # word -> column index (dict lookup; scanning feature_names per word took ~25s on 1 CPU)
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
                "user_input_vi": "",
                "translated_input_en": "",
                "cleaned_query": cleaned_profile_query,
                "user_vector_analysis": user_vector_analysis,
                "removed_stop_words": removed_words,
                "ai_logic_applied": f"Top thể loại phim đã xem (Top: {', '.join(top_genres)})",
                "user_profile_query": cleaned_profile_query,
                "watched_history": history_df.to_dict('records'),
                "results": results_list
            }



        except Exception as e:
            print(f"Error in recommend_by_history: {e}")
            import traceback
            traceback.print_exc()
            return {"error": str(e), "results": []}