from fastapi import FastAPI
from app.api.endpoints import router as chat_router

app = FastAPI(title="Movie Chatbot AI")

# No CORS middleware on purpose (OWASP A02): only backend-nodejs calls this service, server to server.
# The former allow_origins=["*"] let any web page read it from a browser that can reach it (dev: 127.0.0.1:8000).

app.include_router(chat_router, prefix="/api", tags=["Chat"])

@app.get("/")
async def root():
    return {"message": "Movie Chatbot API is running"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)