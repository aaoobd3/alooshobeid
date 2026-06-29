"""Run the evaluation question set through your pipeline and print a table.

STUB — fill in the call to your own answer() function.
Usage: python -m eval.run_eval
"""
import json
from pathlib import Path

QUESTIONS = Path(__file__).resolve().parents[1] / "eval" / "questions.jsonl"


def main():
    rows = [json.loads(line) for line in QUESTIONS.read_text().splitlines() if line.strip()]
    for r in rows:
        # TODO: from rag.pipeline import answer
        #       result = answer(r["question"])
        result_text = "<not implemented>"
        result_sources = []
        print(f"[{r['id']}] ({r['category']}) {r['question']}")
        print(f"    expected: {r['expected']}")
        print(f"    got     : {result_text}  sources={result_sources}")
        print()


if __name__ == "__main__":
    main()
