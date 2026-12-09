import os
from dotenv import load_dotenv
import urllib.parse

load_dotenv()

class Config:
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
    # Model gọi qua Gemini API (đổi model chỉ cần sửa biến môi trường)
    GEMINI_MODEL = os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite"
    
    _user = os.getenv("DB_USER")
    _password = os.getenv("DB_PASSWORD")
    _host = os.getenv("DB_HOST")
    _port = os.getenv("DB_PORT")
    _dbname = os.getenv("DB_NAME")

    DB_CONFIG = {
        "dbname": _dbname,
        "user": _user,
        "password": _password,
        "host": _host,
        "port": _port
    }

    _encoded_password = urllib.parse.quote_plus(_password) if _password else ""
    DATABASE_URL = f"postgresql://{_user}:{_encoded_password}@{_host}:{_port}/{_dbname}"