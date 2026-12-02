"""Offline regression checks; these do not evaluate real LLM quality."""

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import lab


class AgentLabTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.trace = lab.Trace(Path(self.temp.name))
        self.rows = lab.load_records()

    def test_search_and_detail_use_existing_record(self):
        found = lab.execute_tool(self.rows, "search_evidence", {"query": "Butter 그래미"})
        self.assertIn("G-02", [row["id"] for row in found["records"]])
        detail = lab.execute_tool(self.rows, "get_evidence", {"evidence_id": "G-02"})
        self.assertEqual(detail["records"][0]["source"], "Recording Academy")

    def test_missing_evidence_does_not_invent_answer(self):
        answer, rows = lab.run_demo("zzzzzz-not-in-data", self.rows, self.trace)
        self.assertIn("확인 불가", answer)
        self.assertEqual(rows, [])

    def test_tool_boundary_rejects_bad_calls(self):
        cases = [("delete_file", {}), ("get_evidence", {"evidence_id": 12}),
                 ("search_evidence", {"query": "Butter", "extra": True}),
                 ("search_evidence", {"query": " "})]
        for name, arguments in cases:
            with self.subTest(name=name, arguments=arguments):
                self.assertIn("error", lab.execute_tool(self.rows, name, arguments))

    def test_real_loop_contract_with_synthetic_model_responses(self):
        requests = []

        def model(payload):
            requests.append(payload)
            if len(requests) == 1:
                output = [{"type": "function_call", "name": "search_evidence",
                           "arguments": '{"query":"Butter"}', "call_id": "test-search"}]
            elif len(requests) == 2:
                self.assertEqual(payload["input"][-1]["type"], "function_call_output")
                output = [{"type": "function_call", "name": "get_evidence",
                           "arguments": '{"evidence_id":"G-02"}', "call_id": "test-detail"}]
            else:
                output = [{"type": "message", "content": [
                    {"type": "output_text", "text": "저장 자료의 후보 기록입니다. [G-02]"}]}]
            return {"status": "completed", "output": output}

        answer, found = lab.run_agent("Butter", self.rows, "synthetic-test-model", self.trace, model)
        self.assertEqual(len(requests), 3)
        self.assertTrue(lab.citation_check(answer, found)["passed"])
        self.assertEqual([e["name"] for e in self.trace.events if e["event"] == "tool_call"],
                         ["search_evidence", "get_evidence"])

    def test_model_loop_has_hard_stop(self):
        def model(payload):
            return {"status": "completed", "output": [{"type": "function_call",
                    "name": "get_evidence", "arguments": '{"evidence_id":"G-02"}',
                    "call_id": "repeat"}]}
        with self.assertRaisesRegex(RuntimeError, "five-round"):
            lab.run_agent("Butter", self.rows, "test", self.trace, model)
        self.assertEqual(sum(e["event"] == "model_request" for e in self.trace.events), 5)

    def test_unknown_citation_and_missing_citation_need_review(self):
        self.assertFalse(lab.citation_check("주장입니다. [G-999]", self.rows)["passed"])
        self.assertFalse(lab.citation_check("근거 표시 없는 답변", self.rows)["passed"])

    def test_incomplete_model_response_is_not_success(self):
        def model(payload):
            return {"status": "incomplete", "output": []}
        with self.assertRaisesRegex(RuntimeError, "incomplete"):
            lab.run_agent("Butter", self.rows, "test", self.trace, model)

    def test_history_redacts_credentials(self):
        with patch.dict(os.environ, {"OPENAI_API_KEY": "sk-test-secret"}):
            self.trace.add("test", nested={"value": "sk-test-secret"})
        content = (Path(self.temp.name) / "trace.jsonl").read_text(encoding="utf-8")
        self.assertNotIn("sk-test-secret", content)
        self.assertIn("API_KEY_REDACTED", content)

    def test_html_history_escapes_question(self):
        result = {"run_id": "test", "started_at": lab.now(), "mode": "demo",
                  "status": "completed", "model": "none", "data_sha256": "test",
                  "question": "<script>alert(1)</script>", "answer": "확인 불가",
                  "evidence": [], "human_review": "pending"}
        lab.write_report(self.trace, result)
        content = (Path(self.temp.name) / "submission.html").read_text(encoding="utf-8")
        self.assertNotIn("<script>", content)
        self.assertIn("&lt;script&gt;", content)
        json.loads((Path(self.temp.name) / "result.json").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
