"""Optional local BERT classifier. Labels are not factual-verification verdicts."""

import os
import json
from importlib.util import find_spec
from pathlib import Path


def _model_files_ready(path):
    """Check local assets without downloading or importing a model."""
    try:
        config = json.loads((path / "config.json").read_text(encoding="utf-8"))
        if not isinstance(config, dict) or not config.get("model_type"):
            return False
        tokenizer = any((path / name).is_file() for name in
                        ("tokenizer.json", "vocab.txt", "spiece.model", "sentencepiece.bpe.model"))
        weights = any((path / name).is_file() for name in
                      ("model.safetensors", "pytorch_model.bin"))
        for name in ("model.safetensors.index.json", "pytorch_model.bin.index.json"):
            index = path / name
            if index.is_file():
                manifest = json.loads(index.read_text(encoding="utf-8"))
                shards = manifest.get("weight_map", {})
                if not isinstance(shards, dict) or not shards:
                    continue
                resolved = [(path / item).resolve() for item in shards.values() if isinstance(item, str)]
                weights = weights or (len(resolved) == len(shards) and all(
                    path.resolve() in item.parents and item.is_file() for item in resolved))
        return tokenizer and weights
    except (OSError, ValueError, TypeError, AttributeError):
        return False


def _runtime_ready():
    return find_spec("transformers") is not None and find_spec("torch") is not None


def status():
    raw = os.environ.get("BTS_TRIO_BERT_MODEL", "").strip()
    configured = bool(raw and Path(raw).is_dir() and _model_files_ready(Path(raw)))
    ready = configured and _runtime_ready()
    reason = ("model_not_configured" if not raw else "model_files_incomplete" if not configured
              else "runtime_dependencies_missing" if not ready else "evaluation_required")
    return {"configured": configured, "runtime_ready": ready, "evaluated": False,
            "reason": reason,
            "note": "Local fine-tuned model, label definitions and held-out evaluation are required. No model downloaded."}


def classify(text):
    if not isinstance(text, str) or not text.strip():
        return {"status": "unavailable", "reason": "text_required"}
    current = status()
    if not current["configured"]:
        return {"status": "unavailable", "reason": "local_model_and_evaluation_required"}
    if not current["runtime_ready"]:
        return {"status": "unavailable", "reason": "runtime_dependencies_missing"}
    try:
        from transformers import AutoModelForSequenceClassification, AutoTokenizer, pipeline
        path = os.environ["BTS_TRIO_BERT_MODEL"].strip()
        tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True, trust_remote_code=False)
        model = AutoModelForSequenceClassification.from_pretrained(path, local_files_only=True, trust_remote_code=False)
        model.eval()
        prediction = pipeline("text-classification", model=model, tokenizer=tokenizer)(text, truncation=True)
    except (ImportError, OSError, ValueError, RuntimeError):
        return {"status": "unavailable", "reason": "local_model_load_or_inference_failed"}
    return {"status": "model_output_not_fact_verdict", "prediction": prediction,
            "evaluated": False, "human_review": "pending"}
