"""Core RAG loop: retrieve relevant policy chunks, then generate a grounded answer.

This is a STUB. Implement the TODOs (or replace this file entirely).
"""
from dataclasses import dataclass


@dataclass
class Answer:
    text: str
    sources: list[str]


def retrieve(question: str, top_k: int = 4, threshold: float = 0.3):
    """Return the most relevant chunks for `question`.

    TODO:
      - embed the question
      - query the vector store for the top_k nearest chunks
      - DROP any chunk whose similarity is below `threshold`
      - return [] when nothing is relevant enough (this is what makes
        unanswerable questions safe)
    """
    raise NotImplementedError


def answer(question: str) -> Answer:
    """Produce a grounded answer with citations, or a safe 'I don't know'.

    TODO:
      - chunks = retrieve(question)
      - if not chunks: return the safe fallback answer
      - otherwise build the prompt (see rag/prompts.py) and call the LLM
      - return Answer(text=..., sources=[chunk source paths])
    """
    raise NotImplementedError
