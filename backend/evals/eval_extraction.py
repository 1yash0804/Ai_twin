import argparse
import asyncio
import json
from pathlib import Path
import statistics
import sys
import time

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

load_dotenv(BACKEND_ROOT / ".env")

from app.core.llm import DEFAULT_GROQ_MODEL  # noqa: E402
from app.pipeline.runner import _detect_commitment, _extract_memories, _infer_deadline  # noqa: E402


def _prf(tp: int, fp: int, fn: int) -> tuple[float, float, float]:
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0
    return precision, recall, f1


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, int(round((pct / 100.0) * (len(ordered) - 1))))
    return ordered[idx]


def run_offline_eval(dataset: list[dict]) -> dict:
    task_tp = task_fp = task_fn = 0
    mem_tp = mem_fp = mem_fn = 0
    dl_tp = dl_fp = dl_fn = 0
    neg_total = neg_fp = 0
    latencies_ms: list[float] = []

    for row in dataset:
        t0 = time.perf_counter()
        pred_task, _ = _detect_commitment(row["text"])
        pred_deadline, _ = _infer_deadline(row["text"])
        pred_dl = bool(pred_deadline)
        pred_mem = bool(_extract_memories(row["text"]))
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)

        exp_task = bool(row["has_task"])
        exp_dl = bool(row["has_deadline"])
        exp_mem = bool(row["has_memory"])

        if exp_task and pred_task:
            task_tp += 1
        elif pred_task and not exp_task:
            task_fp += 1
        elif exp_task and not pred_task:
            task_fn += 1

        if exp_dl and pred_dl:
            dl_tp += 1
        elif pred_dl and not exp_dl:
            dl_fp += 1
        elif exp_dl and not pred_dl:
            dl_fn += 1

        if exp_mem and pred_mem:
            mem_tp += 1
        elif pred_mem and not exp_mem:
            mem_fp += 1
        elif exp_mem and not pred_mem:
            mem_fn += 1

        if not exp_task and not exp_mem:
            neg_total += 1
            if pred_task or pred_mem:
                neg_fp += 1

    return {
        "mode": "offline",
        "samples": len(dataset),
        "task": _prf(task_tp, task_fp, task_fn),
        "deadline": _prf(dl_tp, dl_fp, dl_fn),
        "memory": _prf(mem_tp, mem_fp, mem_fn),
        "neg_fpr": (neg_fp / neg_total) if neg_total else 0.0,
        "valid_json_rate": 1.0,
        "p50_ms": statistics.median(latencies_ms) if latencies_ms else 0.0,
        "p95_ms": _percentile(latencies_ms, 95),
    }


async def run_groq_eval(dataset: list[dict]) -> dict:
    from app.services.telegram_processing import _extract_structured_data

    task_tp = task_fp = task_fn = 0
    mem_tp = mem_fp = mem_fn = 0
    dl_tp = dl_fp = dl_fn = 0
    neg_total = neg_fp = 0
    valid_json = 0
    latencies_ms: list[float] = []

    for row in dataset:
        t0 = time.perf_counter()
        try:
            env = await _extract_structured_data(row["text"], sender_name="EvalUser")
            valid_json += 1
        except Exception:
            env = None
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)

        pred_task = bool(env and any(t.confidence_score >= 0.45 for t in env.tasks))
        pred_dl = bool(env and any(t.deadline for t in env.tasks))
        pred_mem = bool(env and any(m.confidence_score >= 0.55 for m in env.memories))

        exp_task = bool(row["has_task"])
        exp_dl = bool(row["has_deadline"])
        exp_mem = bool(row["has_memory"])

        if exp_task and pred_task:
            task_tp += 1
        elif pred_task and not exp_task:
            task_fp += 1
        elif exp_task and not pred_task:
            task_fn += 1

        if exp_dl and pred_dl:
            dl_tp += 1
        elif pred_dl and not exp_dl:
            dl_fp += 1
        elif exp_dl and not pred_dl:
            dl_fn += 1

        if exp_mem and pred_mem:
            mem_tp += 1
        elif pred_mem and not exp_mem:
            mem_fp += 1
        elif exp_mem and not pred_mem:
            mem_fn += 1

        if not exp_task and not exp_mem:
            neg_total += 1
            if pred_task or pred_mem:
                neg_fp += 1

    return {
        "mode": f"groq ({DEFAULT_GROQ_MODEL})",
        "samples": len(dataset),
        "task": _prf(task_tp, task_fp, task_fn),
        "deadline": _prf(dl_tp, dl_fp, dl_fn),
        "memory": _prf(mem_tp, mem_fp, mem_fn),
        "neg_fpr": (neg_fp / neg_total) if neg_total else 0.0,
        "valid_json_rate": valid_json / max(len(dataset), 1),
        "p50_ms": statistics.median(latencies_ms) if latencies_ms else 0.0,
        "p95_ms": _percentile(latencies_ms, 95),
    }


def format_report(results: list[dict]) -> str:
    lines = [
        "# TwinLabs Extraction Evaluation Report",
        "",
        "Dataset: `backend/evals/dataset.json` (30 messy English + Hinglish chat messages & negative controls).",
        "",
        "| Mode | Task F1 (P / R) | Deadline F1 (P / R) | Memory F1 (P / R) | Neg FPR | Valid JSON | p50 / p95 Latency |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in results:
        tp, tr, tf1 = r["task"]
        dp, dr, df1 = r["deadline"]
        mp, mr, mf1 = r["memory"]
        lines.append(
            f"| `{r['mode']}` | **{tf1:.2f}** ({tp:.2f} / {tr:.2f}) | "
            f"**{df1:.2f}** ({dp:.2f} / {dr:.2f}) | "
            f"**{mf1:.2f}** ({mp:.2f} / {mr:.2f}) | "
            f"{r['neg_fpr']:.0%} | {r['valid_json_rate']:.0%} | "
            f"{r['p50_ms']:.2f}ms / {r['p95_ms']:.2f}ms |"
        )
    lines.append("")
    lines.append("Run locally:")
    lines.append("```bash")
    lines.append("python evals/eval_extraction.py --mode offline")
    lines.append("python evals/eval_extraction.py --mode groq")
    lines.append("```")
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["offline", "groq", "both"], default="offline")
    args = parser.parse_args()

    dataset = json.loads((Path(__file__).parent / "dataset.json").read_text(encoding="utf-8"))
    results = []
    if args.mode in ("offline", "both"):
        results.append(run_offline_eval(dataset))
    if args.mode in ("groq", "both"):
        results.append(asyncio.run(run_groq_eval(dataset)))

    report = format_report(results)
    out_path = Path(__file__).parent / "latest_report.md"
    out_path.write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
