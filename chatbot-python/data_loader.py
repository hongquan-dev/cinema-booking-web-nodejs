import pandas as pd
import json
import os
from sqlalchemy import create_engine, text
import numpy as np

from app.db.database import engine

os.system('cls' if os.name == 'nt' else 'clear')

def clean_json_col(json_str):
    """Convert JSON strings like '[{"name": "Action"}]' into a flat string 'Action'"""
    try:
        if pd.isna(json_str) or json_str == '[]':
            return ""
        data = json.loads(json_str)
        return ", ".join([d['name'] for d in data])
    except:
        return ""

def get_director(crew_str):
    """Extract Director name from complex crew JSON string"""
    try:
        if pd.isna(crew_str) or crew_str == '[]':
            return ""
        crew = json.loads(crew_str)
        for member in crew:
            if member.get('job') == 'Director':
                return member.get('name')
    except:
        return ""
    return ""

def load_and_merge_data():
    print("--- Phase 1: Reading CSV files ---")
    # Verify file existence before reading
    if not os.path.exists('data/tmdb_5000_movies.csv'):
        print("Error: CSV files not found in data/ directory!")
        return

    movies = pd.read_csv('data/tmdb_5000_movies.csv')
    credits = pd.read_csv('data/tmdb_5000_credits.csv')

    print("--- Phase 2: Merging Datasets ---")
    df = pd.merge(movies, credits, left_on='id', right_on='movie_id', suffixes=('', '_y'))

    print("--- Phase 3: Cleaning & Feature Engineering ---")
    df['genre'] = df['genres'].apply(clean_json_col)
    df['keywords'] = df['keywords'].apply(clean_json_col)
    
    def get_cast(cast_str):
        try:
            cast = json.loads(cast_str)
            return ", ".join([d['name'] for d in cast[:5]])
        except: return ""
    
    df['cast_members'] = df['cast'].apply(get_cast)
    df['director'] = df['crew'].apply(get_director)

    final_df = df[[
        'title', 'original_title', 'release_date', 'genre', 
        'overview', 'tagline', 'keywords', 'director', 
        'cast_members', 'runtime', 'vote_average', 'vote_count'
    ]].copy()

    final_df.rename(columns={'overview': 'description'}, inplace=True)

    final_df['description'] = final_df['description'].fillna('')
    final_df['tagline'] = final_df['tagline'].fillna('')
    final_df['release_date'] = pd.to_datetime(final_df['release_date']).dt.date
    final_df['runtime'] = final_df['runtime'].fillna(0)

    print(f"--- Phase 4: Pushing {len(final_df)} records to PostgreSQL ---")
    
    try:
        final_df.to_sql('movies', engine, if_exists='replace', index=False)
        
        with engine.connect() as conn:
            conn.execute(text("ALTER TABLE movies ADD COLUMN id SERIAL PRIMARY KEY;"))
            conn.commit()
            
        print("SUCCESS: Data has been mocked to PostgreSQL!")
    except Exception as e:
        print(f"SQL Loading Error: {e}")

if __name__ == "__main__":
    load_and_merge_data()