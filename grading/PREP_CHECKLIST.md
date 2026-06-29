# Prep Checklist — Before Sending to Candidates (INTERNAL)

This repo is the candidate-facing assignment package **plus** internal grading
materials. Do this before you share it:

1. **Delete the `grading/` folder.** It contains the rubric and the answer key.
   ```bash
   git rm -r grading/
   git commit -m "Remove internal grading materials"
   ```
   (Or, cleaner: keep `grading/` only in a private internal repo and share a
   separate candidate repo without it.)

2. **Decide how candidates receive it.** Recommended: make a *template* repo from
   the candidate-facing files so each candidate forks their own private copy.

3. **Set expectations in the email:** time box (4–6h), deadline, and how to submit
   (private repo shared with your reviewer accounts).

4. **Optional:** if you want the assignment to feel less "reverse-engineerable,"
   tweak the numbers in `data/policies/*` and the `expected` values in
   `eval/questions.jsonl` so public solutions don't transfer 1:1.

## What stays (candidate-facing)
```
README.md            # the assignment brief
SUBMISSION.md        # write-up template they fill in
data/policies/       # knowledge base
eval/questions.jsonl # eval set
starter/             # optional skeleton
.env.example  requirements.txt  .gitignore
```

## What goes (internal only)
```
grading/             # this folder — rubric + answer key
```
