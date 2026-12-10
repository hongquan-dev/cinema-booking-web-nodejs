import os
from sqlalchemy import create_engine
import urllib.parse
from dotenv import load_dotenv
import psycopg2
from app.core.config import Config

# pool_pre_ping: replace pooled connections the server closed meanwhile (else the next query fails once with
# "Can't reconnect until invalid transaction is rolled back" and the history looks empty)
engine = create_engine(Config.DATABASE_URL, pool_pre_ping=True)

# Get database connection
def get_db_connection():
    return psycopg2.connect(**Config.DB_CONFIG)

# Load chat history from database
def load_chat_history(user_id: str, limit: int = 30):
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute(
        "SELECT role, content FROM chat_history WHERE user_id = %s ORDER BY created_at ASC LIMIT %s",
        (user_id, limit)
    )
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return [{"role": r, "parts": [c]} for r, c in rows]

# Get chat history with total count
def get_chat_history_with_count(user_id: str, limit: int = 20):
    conn = get_db_connection()
    cur = conn.cursor()
    
    # Get total count
    cur.execute("SELECT COUNT(*) FROM chat_history WHERE user_id = %s", (user_id,))
    total_count = cur.fetchone()[0]
    
    # Get last N messages (ordered by created_at DESC then reversed to be chronological)
    cur.execute(
        """
        SELECT role, content 
        FROM (
            SELECT role, content, created_at 
            FROM chat_history 
            WHERE user_id = %s 
            ORDER BY created_at DESC 
            LIMIT %s
        ) sub 
        ORDER BY created_at ASC
        """,
        (user_id, limit)
    )
    rows = cur.fetchall()
    
    cur.close()
    conn.close()
    
    messages = [{"role": r, "content": c} for r, c in rows]
    return messages, total_count

# Save chat message to database
def save_chat_message(user_id: str, role: str, content: str):
    conn = get_db_connection()
    cur = conn.cursor()
    cur.execute(
        "INSERT INTO chat_history (user_id, role, content) VALUES (%s, %s, %s)",
        (user_id, role, content)
    )
    conn.commit()
    cur.close()
    conn.close()