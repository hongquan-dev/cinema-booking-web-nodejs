# AI chatbot / movie recommendation API (FastAPI). Built by the root docker-compose.yml.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app
COPY requirements.lock.txt ./
RUN pip install --root-user-action=ignore -r requirements.lock.txt

COPY . .
RUN useradd --system --uid 10001 chatbot && chown -R chatbot /app
USER chatbot

EXPOSE 8000
ENTRYPOINT ["./docker-entrypoint.sh"]
