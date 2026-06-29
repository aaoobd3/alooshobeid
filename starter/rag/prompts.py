"""Prompt construction for grounded answering.

This is a STARTING POINT. Improving this prompt — and showing a before/after on
the eval set — is one of the most valuable things you can do in this assignment.
"""

SYSTEM_PROMPT = """You are a company policy assistant.
Answer the user's question using ONLY the policy context provided below.

Rules:
- Use only the provided context. Do not use outside knowledge.
- If the context does not contain the answer, reply exactly:
  "I don't know based on the available company policies."
- Cite the source document(s) you used.
- Be concise and factual.
"""


def build_messages(question: str, context_chunks: list[str]) -> list[dict]:
    context = "\n\n---\n\n".join(context_chunks)
    user = f"Context:\n{context}\n\nQuestion: {question}"
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user},
    ]
