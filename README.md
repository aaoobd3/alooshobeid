# AI Engineering Intern — Take-Home Assignment
## Company Policy Assistant (RAG)

Welcome, and thanks for taking the time to work on this assignment. This task is
representative of the kind of problem you'd work on as an **AI Engineering Intern
at Neura Dynamics**: building a reliable, grounded LLM application that real
people would trust.

> **Time box:** Aim for **4–6 focused hours**. We are *not* looking for a perfect,
> exhaustive product. We want to see how you reason, what trade-offs you make, and
> how you communicate them. If you run out of time, write down what you would have
> done next.

---

## 1. The Problem

Employees at a mid-sized company keep asking HR and Operations the same questions:
*"How long do I have to request a refund?"*, *"How much PTO do I accrue?"*,
*"Can I cancel an order after it ships?"*

You will build a **Company Policy Assistant**: a Retrieval-Augmented Generation
(RAG) system that answers employee/customer questions **using only the company's
own policy documents**, and that **refuses to guess** when the answer isn't in
those documents.

The single most important quality of this system is **groundedness**: it must not
hallucinate. A confidently wrong answer about a refund window or a leave policy is
worse than "I don't know."

---

## 2. What You Will Build

A small but complete RAG pipeline plus a way to query it.

### Core requirements (must have)

1. **Ingestion** — Load the policy documents in [`data/policies/`](data/policies)
   and split them into retrievable chunks. The documents are provided as Markdown;
   handling additional formats (PDF/TXT) is a nice-to-have, not required.
2. **Indexing / Embeddings** — Embed the chunks and store them in a vector store
   (e.g. Chroma, FAISS, Qdrant, or anything you prefer). Local embeddings are
   encouraged so the grader can run it without paid API keys.
3. **Retrieval** — Given a question, retrieve the most relevant chunks. Apply a
   relevance/similarity threshold so that irrelevant questions return *nothing*
   rather than the "least bad" chunk.
4. **Grounded generation** — Pass the retrieved context to an LLM with a prompt
   that:
   - answers **only** from the provided context,
   - **cites its sources** (which document / section the answer came from),
   - returns a safe **"I don't know based on the available policies"** response
     when the context doesn't contain the answer.
5. **An interface** — Expose the assistant via a simple **HTTP API** (a single
   `POST /query` endpoint returning the answer + sources is enough). A minimal web
   UI is a bonus, not a requirement.
6. **Evaluation** — Run your system against the provided question set in
   [`eval/questions.jsonl`](eval/questions.jsonl) and report results. The set
   deliberately mixes:
   - **answerable** questions (the answer is in the policies),
   - **partially answerable** questions (some nuance is missing),
   - **unanswerable** questions (the topic isn't covered at all — the system must
     decline rather than invent an answer).

### Stretch goals (only if you have time — pick what interests you)

- A clean web UI for asking questions.
- Multiple LLM provider support with graceful fallback.
- Token-based chunking with overlap, and a short note on why you chose your sizes.
- Returning page/section-level citations.
- Dockerizing the app (`docker compose up` to run it end-to-end).
- A second iteration of your system prompt, with a **before/after** comparison of
  how it changed the eval results.
- Basic unit tests for the chunking / retrieval logic.

> Do **not** attempt all stretch goals. We would rather see the core pipeline done
> well and clearly explained than ten half-finished features.

---

## 3. What We Provide

```
data/policies/        # The source policy documents (your knowledge base)
eval/questions.jsonl  # The evaluation question set (answerable/partial/unanswerable)
starter/              # An OPTIONAL Python skeleton — use it or ignore it
.env.example          # Example environment variables
requirements.txt      # Suggested dependencies (change freely)
SUBMISSION.md         # The write-up template you must fill in
```

You may use the [`starter/`](starter) skeleton, rewrite it, or build from scratch
in any language/framework you like (Python is what we use day-to-day, but it is
not mandatory).

---

## 4. How We Evaluate

We care about engineering judgment far more than feature count. We will look at:

| Area | What we're looking for |
|------|------------------------|
| **Groundedness & safety** | Does it refuse to answer unanswerable questions? Are answers actually supported by the cited source? |
| **Retrieval quality** | Sensible chunking, embeddings, and a threshold that filters noise. |
| **Prompt engineering** | A clear, defensible system prompt that enforces grounding and citations. |
| **Code quality** | Readable, organized, runnable. Clear separation of ingest / index / retrieve / generate. |
| **Evaluation rigor** | Did you actually measure quality on the provided set and report honestly (including failures)? |
| **Communication** | Your README/SUBMISSION explains *what you built, what you'd improve, and why.* |

Honesty about limitations scores **higher** than hiding them. If your system gets
a question wrong, tell us in your write-up.

---

## 5. How to Run (template)

Document the exact commands a grader runs to reproduce your results. For example:

```bash
pip install -r requirements.txt
cp .env.example .env        # add keys only if your solution needs them

python -m rag.ingest --input data/policies
python -m rag.index
uvicorn app.main:app --port 8000

# query it
curl -X POST localhost:8000/query -H 'content-type: application/json' \
  -d '{"question": "How long do I have to request a refund?"}'
```

If we cannot run your project, we cannot evaluate it — so please test your own
setup instructions on a clean checkout.

---

## 6. Submitting

1. Fork or create a **private** repository with your solution.
2. Fill in [`SUBMISSION.md`](SUBMISSION.md) — this is required.
3. Include clear run instructions (Section 5).
4. Share the repo with us as instructed in your assignment email.

Good luck — we're excited to see how you think.

— *Neura Dynamics, AI Engineering*
