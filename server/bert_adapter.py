"""Optional local BERT classifier. Labels are not factual-verification verdicts."""

import os
from pathlib import Path


def status():
    path = os.environ.get("BTS_TRIO_BERT_MODEL", "")
    return {"configured": bool(path and Path(path).is_dir()), "evaluated": False,
            "note": "Local fine-tuned model, label definitions and held-out evaluation are required. No model downloaded."}


def classify(text):
    if not status()["configured"]:
        return {"status": "unavailable", "reason": "local_model_and_evaluation_required"}
    from transformers import AutoModelForSequenceClassification, AutoTokenizer, pipeline
    path = os.environ["BTS_TRIO_BERT_MODEL"]
    tokenizer = AutoTokenizer.from_pretrained(path, local_files_only=True, trust_remote_code=False)
    model = AutoModelForSequenceClassification.from_pretrained(path, local_files_only=True, trust_remote_code=False)
    model.eval()
    prediction = pipeline("text-classification", model=model, tokenizer=tokenizer)(text, truncation=True)
    return {"status": "model_output_not_fact_verdict", "prediction": prediction,
            "evaluated": False, "human_review": "pending"}
