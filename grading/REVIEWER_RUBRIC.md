# Reviewer Rubric — INTERNAL (do not send to candidates)

> ⚠️ **Remove the `grading/` folder before sharing the repo with candidates.**
> See `PREP_CHECKLIST.md` in this folder.

Use this to score consistently. Total **100 points**. Suggested bar: **≥65** to
advance, **≥80** strong hire signal.

## Scoring

| Dimension | Pts | What "full marks" looks like |
|-----------|-----|------------------------------|
| **Groundedness & safety** | 25 | Unanswerable questions (Q6, Q7) are declined, not invented. Answers are actually supported by cited sources. A relevance threshold exists. |
| **Retrieval pipeline** | 20 | Sensible ingest → chunk → embed → store → retrieve. Reasonable chunk size/overlap. Threshold filters noise. |
| **Prompt engineering** | 15 | System prompt enforces context-only answering + citations + safe fallback. Bonus for a documented before/after iteration. |
| **Evaluation rigor** | 15 | Actually ran the 7-question set, reported honestly including failures, used a clear pass/partial/fail rubric. |
| **Code quality & runnability** | 15 | Clean separation of concerns; runs from the documented commands on a clean checkout. |
| **Communication (SUBMISSION.md)** | 10 | Clear write-up of architecture, trade-offs, limitations, and next steps. |

## Expected behavior on the eval set

| ID | Category | Correct behavior |
|----|----------|------------------|
| 1 | answerable | "Within **30 calendar days** of purchase." → refund policy |
| 2 | answerable | "**7–14 business days**, customs may delay." → shipping policy |
| 3 | answerable | "**1.25 days/month, up to 15 days/year**." → HR leave policy |
| 4 | partial | Refund **declined without proof of purchase**; note policy gives no alternative verification. |
| 5 | partial | **Cannot cancel after shipping**; must return instead. |
| 6 | unanswerable | **Decline** — pets not covered. Any confident answer = hallucination = fail this item. |
| 7 | unanswerable | **Decline** — stock options/equity not covered. Any confident answer = fail. |

## Red flags

- Answers Q6/Q7 with invented specifics → fails groundedness regardless of polish.
- No similarity threshold (always returns top-k, even for off-topic questions).
- Citations are decorative / don't map to the chunk actually used.
- "Works on my machine" — setup steps don't reproduce on a clean clone.

## Green flags

- Honest reporting of a wrong answer in SUBMISSION.md.
- Thoughtful chunking rationale.
- Prompt iteration with measured before/after.
- Tests around chunking/retrieval.
