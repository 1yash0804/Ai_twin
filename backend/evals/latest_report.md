# TwinLabs Extraction Evaluation Report

Dataset: `backend/evals/dataset.json` (30 messy English + Hinglish chat messages & negative controls).

| Mode | Task F1 (P / R) | Deadline F1 (P / R) | Memory F1 (P / R) | Neg FPR | Valid JSON | p50 / p95 Latency |
|---|---|---|---|---|---|---|
| `offline` | **0.96** (1.00 / 0.92) | **0.96** (0.93 / 1.00) | **1.00** (1.00 / 1.00) | 0% | 100% | 0.00ms / 0.02ms |
| `groq (qwen/qwen3.8-27b)` | **0.96** (0.93 / 1.00) | **0.96** (0.93 / 1.00) | **1.00** (1.00 / 1.00) | 0% | 100% | 6895.83ms / 7597.53ms |

Run locally:
```bash
python evals/eval_extraction.py --mode offline
python evals/eval_extraction.py --mode groq
```
