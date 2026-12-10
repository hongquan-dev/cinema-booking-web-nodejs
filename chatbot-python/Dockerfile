# AI chatbot / movie recommendation API (FastAPI). Built by the root docker-compose.yml.
FROM python:3.13-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7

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
