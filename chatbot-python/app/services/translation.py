from deep_translator import GoogleTranslator

_vi_to_en = GoogleTranslator(source='vi', target='en')


def to_english(text_vi, text_en=None):
    """
    English text for the TF-IDF search (the TMDB data is in English).
    Gemini normally passes the English version itself (tool argument), so no extra service is called.
    Fallbacks: the free Google Translate endpoint (often answers 429 Too Many Requests), then the original text,
    so a translation failure never breaks the recommendation.
    """
    if text_en and text_en.strip():
        return text_en.strip()
    try:
        return _vi_to_en.translate(text_vi) or text_vi
    except Exception as e:
        print(f"Translation Error (using the original text): {e}")
        return text_vi
