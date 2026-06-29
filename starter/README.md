# Optional Starter Skeleton

This is a **completely optional** scaffold to save you setup time. You can:

- copy these files to the repo root and flesh out the `TODO`s, **or**
- ignore this folder entirely and build your own structure / language.

Nothing here is graded as-is — it's stubs.

Suggested layout if you use it:

```
rag/
  ingest.py     # load docs from data/policies/ -> chunks
  chunking.py   # split text into chunks
  index.py      # embed chunks -> vector store
  pipeline.py   # retrieve + generate (the core RAG loop)
  prompts.py    # system prompt + message construction
app/
  main.py       # FastAPI app exposing POST /query
eval/
  run_eval.py   # run questions.jsonl through pipeline, print a table
```
