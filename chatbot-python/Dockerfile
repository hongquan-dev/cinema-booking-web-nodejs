# AI chatbot / movie recommendation API (FastAPI). Built by the root docker-compose.yml.
FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app
COPY requirements.lock.txt ./
RUN pip install --root-user-action=ignore --require-hashes -r requirements.lock.txt

COPY . .
RUN useradd --system --uid 10001 chatbot && chown -R chatbot /app
USER chatbot

EXPOSE 8000
ENTRYPOINT ["./docker-entrypoint.sh"]
