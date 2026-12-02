"""API integration checks with synthetic AI responses; no paid calls."""

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from experiments.heum_agent import lab
from server import ai_workbench
from server.main import app


class AIWorkbenchTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.env = patch.dict(os.environ, {
            "BTS_TRIO_ENABLE_AI": "", "OPENAI_API_KEY": "", "OPENAI_MODEL": "",
        })
        self.env.start()
        self.addCleanup(self.env.stop)
        def local_run(question, mode):
            return lab.run_question(question, mode, output=Path(self.temp.name))
        self.runner = patch.object(ai_workbench, "run_question", side_effect=local_run)
        self.runner.start()
        self.addCleanup(self.runner.stop)
        self.client = TestClient(app)

    def test_page_and_existing_health_route(self):
        self.assertEqual(self.client.get("/ai-workbench").status_code, 200)
        self.assertEqual(self.client.get("/api/health").json()["status"], "ok")

    def test_demo_returns_evidence_and_persisted_history(self):
        response = self.client.post("/api/ai/run", json={"question": "Butter", "mode": "demo"})
        self.assertEqual(response.status_code, 200)
        result = response.json()["result"]
        self.assertEqual(result["status"], "completed")
        self.assertIn("G-02", [e["id"] for e in result["evidence"]])
        self.assertTrue((Path(self.temp.name) / result["run_id"] / "result.json").is_file())

    def test_missing_evidence_remains_empty(self):
        result = self.client.post("/api/ai/run", json={"question": "zzzz-not-in-data"}).json()["result"]
        self.assertEqual(result["evidence"], [])
        self.assertTrue(result["citation_check"]["passed"])

    def test_blank_and_unknown_mode_are_rejected(self):
        for payload in [{"question": "   "}, {"question": "Butter", "mode": "delete"}]:
            self.assertEqual(self.client.post("/api/ai/run", json=payload).status_code, 422)

    def test_live_requires_enable_and_credentials(self):
        payload = {"question": "Butter", "mode": "agent"}
        self.assertEqual(self.client.post("/api/ai/run", json=payload).json()["detail"], "live_disabled")
        with patch.dict(os.environ, {"BTS_TRIO_ENABLE_AI": "1"}):
            self.assertEqual(self.client.post("/api/ai/run", json=payload).json()["detail"], "configuration_required")

    def test_cross_origin_and_simultaneous_request_rejected(self):
        payload = {"question": "Butter"}
        self.assertEqual(self.client.post("/api/ai/run", json=payload, headers={"Origin": "https://elsewhere.example"}).status_code, 403)
        ai_workbench.active_run.acquire()
        try:
            self.assertEqual(self.client.post("/api/ai/run", json=payload).status_code, 429)
        finally:
            ai_workbench.active_run.release()

    def test_llm_response_failure_and_key_redaction(self):
        with patch.dict(os.environ, {"BTS_TRIO_ENABLE_AI": "1", "OPENAI_API_KEY": "sk-synthetic-private", "OPENAI_MODEL": "synthetic"}):
            with patch.object(lab, "call_openai", return_value={"status": "completed", "output": [{"type": "message", "content": [{"type": "output_text", "text": "Saved record [G-02]"}]}]}):
                response = self.client.post("/api/ai/run", json={"question": "Butter", "mode": "llm"})
                self.assertEqual(response.json()["result"]["status"], "completed")
            with patch.object(lab, "call_openai", side_effect=RuntimeError("sk-synthetic-private failed")):
                response = self.client.post("/api/ai/run", json={"question": "Butter", "mode": "llm"})
                self.assertEqual(response.json()["result"]["status"], "failed")
                self.assertNotIn("sk-synthetic-private", response.text)
            self.assertNotIn("sk-synthetic-private", self.client.get("/api/ai/config").text)


if __name__ == "__main__":
    unittest.main()
