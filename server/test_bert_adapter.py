import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from server import bert_adapter as bert


class BertReadinessTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name)
        self.env = patch.dict(os.environ, {"BTS_TRIO_BERT_MODEL": str(self.path)})
        self.env.start()
        self.addCleanup(self.env.stop)

    def assets(self):
        (self.path / "config.json").write_text(json.dumps({"model_type": "bert"}), encoding="utf-8")
        (self.path / "vocab.txt").write_text("[PAD]\n", encoding="utf-8")
        (self.path / "model.safetensors").write_bytes(b"synthetic fixture, not a trained model")

    def test_empty_or_incomplete_directory_is_not_configured(self):
        self.assertFalse(bert.status()["configured"])
        self.assertEqual(bert.classify("test")["status"], "unavailable")
        (self.path / "config.json").write_text("broken", encoding="utf-8")
        self.assertFalse(bert.status()["configured"])

    def test_assets_do_not_imply_dependencies_or_evaluation(self):
        self.assets()
        with patch.object(bert, "_runtime_ready", return_value=False):
            state = bert.status()
            self.assertTrue(state["configured"])
            self.assertFalse(state["runtime_ready"])
            self.assertFalse(state["evaluated"])
            self.assertEqual(bert.classify("test")["reason"], "runtime_dependencies_missing")

    def test_missing_or_outside_shard_is_rejected(self):
        self.assets()
        (self.path / "model.safetensors").unlink()
        index = self.path / "model.safetensors.index.json"
        index.write_text(json.dumps({"weight_map": {"a": "missing.safetensors"}}), encoding="utf-8")
        self.assertFalse(bert.status()["configured"])
        index.write_text(json.dumps({"weight_map": {"a": "../outside.safetensors"}}), encoding="utf-8")
        self.assertFalse(bert.status()["configured"])
        (self.path / "shard.safetensors").write_bytes(b"fixture")
        index.write_text(json.dumps({"weight_map": {"a": "shard.safetensors"}}), encoding="utf-8")
        with patch.object(bert, "_runtime_ready", return_value=True):
            self.assertTrue(bert.status()["runtime_ready"])

    def test_load_failure_has_no_private_path_or_traceback(self):
        self.assets()
        loader = Mock(side_effect=OSError("PRIVATE_MODEL_PATH"))
        fake = SimpleNamespace(AutoTokenizer=SimpleNamespace(from_pretrained=loader),
                               AutoModelForSequenceClassification=Mock(), pipeline=Mock())
        with patch.object(bert, "_runtime_ready", return_value=True), patch.dict("sys.modules", {"transformers": fake}):
            result = bert.classify("test")
        self.assertEqual(result["status"], "unavailable")
        self.assertNotIn("PRIVATE_MODEL_PATH", str(result))
        self.assertEqual(loader.call_args.kwargs, {"local_files_only": True, "trust_remote_code": False})

    def test_prediction_stays_unreviewed_and_is_not_a_fact_verdict(self):
        self.assets()
        tokenizer = Mock()
        model = Mock()
        predictor = Mock(return_value=[{"label": "LABEL_0", "score": 0.9}])
        fake = SimpleNamespace(AutoTokenizer=SimpleNamespace(from_pretrained=tokenizer),
                               AutoModelForSequenceClassification=SimpleNamespace(from_pretrained=model),
                               pipeline=Mock(return_value=predictor))
        with patch.object(bert, "_runtime_ready", return_value=True), patch.dict("sys.modules", {"transformers": fake}):
            result = bert.classify("test")
        self.assertEqual(result["status"], "model_output_not_fact_verdict")
        self.assertFalse(result["evaluated"])
        self.assertEqual(result["human_review"], "pending")
        self.assertEqual(model.call_args.kwargs, {"local_files_only": True, "trust_remote_code": False})

    def test_empty_input_never_loads_model(self):
        with patch.object(bert, "status") as state:
            self.assertEqual(bert.classify("  ")["reason"], "text_required")
            self.assertEqual(bert.classify(None)["reason"], "text_required")
            state.assert_not_called()
