"""Minimal FastAPI surface. STUB — wire it to your rag.pipeline.

Run: uvicorn app.main:app --reload --port 8000
"""
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="Company Policy Assistant")


class Query(BaseModel):
    question: str


@app.post("/query")
def query(q: Query):
    # TODO: from rag.pipeline import answer; a = answer(q.question)
    #       return {"answer": a.text, "sources": a.sources}
    return {"answer": "not implemented", "sources": []}


@app.get("/health")
def health():
    return {"status": "ok"}
