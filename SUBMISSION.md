# Submission Write-Up

> Fill this in. It is a required part of your submission and weighs as much as the
> code. Be concise — bullet points are fine. Honesty about limitations scores
> higher than hiding them.

## 1. How to run

The exact commands to reproduce your results on a clean checkout:

```bash
# ...
```

## 2. Architecture

A short description (3–6 sentences or a small diagram) of how a question flows
through your system: ingest → chunk → embed → store → retrieve → generate.

- **Chunking strategy & why:**
- **Embedding model & vector store:**
- **Retrieval (top-k, threshold) & why:**
- **LLM / provider:**

## 3. Grounding & hallucination prevention

How does your system avoid making things up? What happens for an unanswerable
question? Paste your final system prompt (or the key part of it) here.

## 4. Evaluation results

Run your system against `eval/questions.jsonl` and report what happened. A simple
table is perfect:

| ID | Category | Result (✅ / ⚠️ / ❌) | Notes |
|----|----------|---------------------|-------|
| 1  | answerable   |   |   |
| 2  | answerable   |   |   |
| 3  | answerable   |   |   |
| 4  | partial      |   |   |
| 5  | partial      |   |   |
| 6  | unanswerable |   |   |
| 7  | unanswerable |   |   |

**Legend:** ✅ correct & grounded · ⚠️ partially correct / unclear · ❌ wrong or hallucinated

## 5. Trade-offs & what I'd do next

- What did you deliberately skip, and why?
- What would you improve with another day?
- What is the weakest part of your current solution?

## 6. AI tools used

We're fine with AI assistance (we use it too). Briefly note which tools you used
and for what, so we can calibrate.
