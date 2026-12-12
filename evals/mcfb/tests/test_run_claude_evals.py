"""Runner tests use mocked providers only. No real model execution or charges."""
from contextlib import redirect_stderr, redirect_stdout
from copy import deepcopy
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import urllib.error

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("mcfb_claude_runner", ROOT / "run_claude_evals.py")
RUNNER = importlib.util.module_from_spec(SPEC)
with patch.object(sys, "path", [str(ROOT), *sys.path]):
    SPEC.loader.exec_module(RUNNER)


def provider_response(case_id="T-01", answer=None, **extra):
    result = {"id": "mock-message", "model": "claude-test-only", "stop_reason": "end_turn",
              "usage": {"input_tokens": 1, "output_tokens": 1},
              "content": [{"type": "text", "text": json.dumps({
                  "case_id": case_id, "answer": {"quantity": 1} if answer is None else answer})}]}
    result.update(extra)
    return result


class AnswerParsingTests(unittest.TestCase):
    def test_valid_envelope(self):
        self.assertEqual(RUNNER.parse_answer(provider_response(), "T-01"),
                         {"case_id": "T-01", "answer": {"quantity": 1}})

    def test_fenced_json_response(self):
        response = provider_response()
        response["content"][0]["text"] = "```json\n" + response["content"][0]["text"] + "\n```"
        self.assertEqual(RUNNER.parse_answer(response, "T-01")["answer"], {"quantity": 1})

    def test_duplicate_answer_keys_rejected(self):
        response = provider_response()
        response["content"][0]["text"] = '{"case_id":"T-01","answer":{"quantity":9,"quantity":1}}'
        with self.assertRaises(ValueError):
            RUNNER.parse_answer(response, "T-01")

    def test_nonfinite_answer_values_rejected(self):
        for value in ("NaN", "Infinity", "-Infinity", "1e999"):
            with self.subTest(value=value):
                response = provider_response()
                response["content"][0]["text"] = '{"case_id":"T-01","answer":{"quantity":' + value + '}}'
                with self.assertRaises(ValueError):
                    RUNNER.parse_answer(response, "T-01")

    def test_truncated_or_interrupted_response_rejected(self):
        for reason in ("max_tokens", "tool_use", "stop_sequence", None):
            with self.subTest(reason=reason), self.assertRaises(ValueError):
                RUNNER.parse_answer(provider_response(stop_reason=reason), "T-01")

    def test_wrong_id_or_nonobject_answer_rejected(self):
        for value in ({"case_id": "OTHER", "answer": {}}, {"case_id": "T-01", "answer": []},
                      {"case_id": "T-01", "answer": None}, {"case_id": "T-01", "answer": {}, "metadata": {}}):
            with self.subTest(value=value), self.assertRaises(ValueError):
                RUNNER.parse_answer(provider_response(content=[{"type": "text", "text": json.dumps(value)}]), "T-01")

    def test_malformed_content_rejected(self):
        for blocks in (None, [], [{"type": "tool_use"}], [{"type": "text", "text": 1}],
                       [{"type": "text", "text": "not json"}], [None], "text"):
            with self.subTest(blocks=blocks), self.assertRaises(ValueError):
                RUNNER.parse_answer(provider_response(content=blocks), "T-01")

    def test_nonobject_provider_payload_rejected(self):
        for value in (None, [], "text", 1):
            with self.subTest(value=value), self.assertRaises(ValueError):
                RUNNER.parse_answer(value, "T-01")


class RequestTransportTests(unittest.TestCase):
    def request(self, data):
        with patch.object(RUNNER.urllib.request, "urlopen", return_value=io.BytesIO(data)) as opener:
            result = RUNNER.request_message({"model": "mock", "messages": []}, "TEST-SECRET", "2023-06-01")
        return result, opener.call_args[0][0]

    def test_secret_only_in_header_not_payload(self):
        result, request = self.request(json.dumps(provider_response()).encode())
        self.assertEqual(result["id"], "mock-message")
        self.assertEqual(request.get_header("X-api-key"), "TEST-SECRET")
        self.assertNotIn(b"TEST-SECRET", request.data)
        self.assertEqual(request.full_url, RUNNER.API_URL)

    def test_oversized_provider_response_rejected(self):
        with self.assertRaises(ValueError):
            self.request(b" " * 2_000_001)

    def test_duplicate_provider_envelope_keys_rejected(self):
        with self.assertRaises(ValueError):
            self.request(b'{"stop_reason":"max_tokens","stop_reason":"end_turn"}')

    def test_nonfinite_provider_envelope_rejected(self):
        for data in (b'{"usage":NaN}', b'{"usage":1e999}'):
            with self.subTest(data=data), self.assertRaises(ValueError):
                self.request(data)

    def test_non_utf8_or_malformed_provider_json_rejected(self):
        for data in (b"\xff", b"{", b"{} suffix"):
            with self.subTest(data=data), self.assertRaises(ValueError):
                self.request(data)


class RunnerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.cases = self.root / "cases.json"
        self.case_data = [{"id": "T-01", "skill": "test-workflow", "task": "Return quantity.",
                           "input": {"quantity": 1}, "manual_review": "SECRET_REVIEW_MARKER",
                           "expected_answer": "SECRET_EXPECTED_MARKER", "source": "SECRET_METADATA_MARKER"}]
        self.cases.write_text(json.dumps(self.case_data))
        (self.root / "answer-key.json").write_text('{"SECRET_KEY_MARKER":1}')
        self.skills_root = self.root / "skills"
        self.skill_folder = self.skills_root / "mcfb-test-workflow"
        self.skill_folder.mkdir(parents=True)
        self.skill = self.skill_folder / "SKILL.md"
        self.skill.write_text("TEST_SKILL_INSTRUCTIONS. Read references/authority.md")
        self.reference = self.skill_folder / "references" / "authority.md"
        self.reference.parent.mkdir()
        self.reference.write_text("TEST_REFERENCE_INSTRUCTIONS.")
        self.output = self.root / "evidence"

    def run_main(self, condition="baseline", side_effect=None, api_key="TEST-SECRET", output=None):
        output = output or self.output
        arguments = ["--condition", condition, "--model", "claude-test-only", "--out", str(output),
                     "--cases", str(self.cases), "--skills-root", str(self.skills_root)]
        environment = {} if api_key is None else {"ANTHROPIC_API_KEY": api_key}
        self.stdout, self.stderr = io.StringIO(), io.StringIO()
        with patch.dict(os.environ, environment, clear=True), \
                patch.object(RUNNER, "request_message", side_effect=side_effect,
                             return_value=provider_response()) as requester, \
                redirect_stdout(self.stdout), redirect_stderr(self.stderr):
            result = RUNNER.main(arguments)
        return result, requester

    def manifest(self):
        return json.loads((self.output / "manifest.json").read_text())

    def test_missing_key_creates_no_output_and_no_request(self):
        code, requester = self.run_main(api_key=None)
        self.assertEqual(code, 2)
        self.assertFalse(self.output.exists())
        requester.assert_not_called()

    def test_complete_baseline_records_valid_envelope(self):
        code, requester = self.run_main()
        self.assertEqual(code, 0)
        self.assertEqual(requester.call_count, 1)
        self.assertEqual(json.loads((self.output / "responses.jsonl").read_text()),
                         {"case_id": "T-01", "answer": {"quantity": 1}})
        manifest = self.manifest()
        self.assertEqual(manifest["run_status"], "COMPLETE")
        self.assertTrue(manifest["source_unchanged"])
        self.assertFalse(manifest["answer_key_exposed"])
        self.assertEqual(manifest["skill_packages"], {})
        self.assertEqual(manifest["responses_sha256"], RUNNER.digest_bytes((self.output / "responses.jsonl").read_bytes()))

    def test_evaluator_metadata_and_key_are_not_sent_or_saved(self):
        code, requester = self.run_main()
        self.assertEqual(code, 0)
        payload = requester.call_args[0][0]
        serialized = json.dumps(payload)
        for marker in ("SECRET_REVIEW_MARKER", "SECRET_EXPECTED_MARKER", "SECRET_KEY_MARKER",
                       "SECRET_METADATA_MARKER", "TEST-SECRET"):
            self.assertNotIn(marker, serialized)
        user_prompt = json.loads(payload["messages"][0]["content"])
        self.assertEqual(set(user_prompt), {"case_id", "task", "input"})
        for file in self.output.rglob("*"):
            if file.is_file():
                self.assertNotIn("TEST-SECRET", file.read_text())

    def test_skill_and_reference_sent_and_hashed(self):
        code, requester = self.run_main(condition="skill")
        self.assertEqual(code, 0)
        system = requester.call_args[0][0]["system"]
        self.assertIn("TEST_SKILL_INSTRUCTIONS", system)
        self.assertIn("TEST_REFERENCE_INSTRUCTIONS", system)
        package = self.manifest()["skill_packages"]["test-workflow"]
        self.assertTrue(package["loaded"])
        self.assertEqual(package["package_files_sha256"], {
            "SKILL.md": RUNNER.digest_bytes(self.skill.read_bytes()),
            "references/authority.md": RUNNER.digest_bytes(self.reference.read_bytes()),
        })

    def test_existing_output_never_overwritten(self):
        self.output.mkdir()
        marker = self.output / "keep.txt"
        marker.write_text("keep")
        code, requester = self.run_main()
        self.assertEqual(code, 2)
        requester.assert_not_called()
        self.assertEqual(marker.read_text(), "keep")

    def test_malformed_cases_rejected_before_output(self):
        for index, cases in enumerate((None, [], [None], [{"id": []}],
                                       [{**self.case_data[0], "id": ""}],
                                       [{**self.case_data[0], "task": None}],
                                       [{**self.case_data[0], "input": []}],
                                       [self.case_data[0], self.case_data[0]])):
            with self.subTest(cases=cases):
                self.cases.write_text(json.dumps(cases))
                output = self.root / f"invalid-{index}"
                code, requester = self.run_main(output=output)
                self.assertEqual(code, 2)
                self.assertFalse(output.exists())
                requester.assert_not_called()

    def test_missing_skill_blocks_before_output(self):
        self.skill.unlink()
        code, requester = self.run_main(condition="skill")
        self.assertEqual(code, 2)
        requester.assert_not_called()
        self.assertFalse(self.output.exists())

    def test_provider_http_failure_records_safe_failure_manifest(self):
        error = urllib.error.HTTPError(RUNNER.API_URL, 429, "TEST-SECRET", {}, None)
        code, requester = self.run_main(side_effect=error)
        self.assertEqual(code, 1)
        self.assertEqual(requester.call_count, 1)
        manifest = self.manifest()
        self.assertEqual(manifest["run_status"], "INCOMPLETE")
        self.assertEqual(manifest["requests"][0]["error"], "Provider HTTP 429")
        self.assertNotIn("TEST-SECRET", json.dumps(manifest))
        self.assertEqual((self.output / "responses.jsonl").read_text(), "")

    def test_unexpected_provider_failure_does_not_leak_exception_text(self):
        code, _ = self.run_main(side_effect=RuntimeError("TEST-SECRET"))
        self.assertEqual(code, 1)
        manifest = self.manifest()
        self.assertEqual(manifest["requests"][0]["error"], "RuntimeError")
        self.assertNotIn("TEST-SECRET", json.dumps(manifest))

    def test_truncation_records_raw_response_and_failure(self):
        code, _ = self.run_main(side_effect=lambda *args: provider_response(stop_reason="max_tokens"))
        self.assertEqual(code, 1)
        self.assertEqual(self.manifest()["run_status"], "INCOMPLETE")
        self.assertTrue((self.output / "raw" / "001.json").is_file())
        self.assertEqual((self.output / "responses.jsonl").read_text(), "")

    def test_malformed_provider_content_records_failure(self):
        code, _ = self.run_main(side_effect=lambda *args: provider_response(content=[{"type": "text", "text": "No JSON."}]))
        self.assertEqual(code, 1)
        self.assertEqual(self.manifest()["requests"][0]["status"], "ERROR")

    def test_failure_stops_subsequent_cases(self):
        self.case_data.append({**self.case_data[0], "id": "T-02"})
        self.cases.write_text(json.dumps(self.case_data))
        code, requester = self.run_main(side_effect=ValueError("malformed content"))
        self.assertEqual(code, 1)
        self.assertEqual(requester.call_count, 1)
        self.assertEqual(len(self.manifest()["requests"]), 1)

    def test_source_drift_after_request_records_failure_manifest(self):
        original_hash = RUNNER.digest_bytes(self.cases.read_bytes())
        def change_source(*args):
            self.cases.write_text(self.cases.read_text() + "\n")
            return provider_response()
        code, _ = self.run_main(side_effect=change_source)
        self.assertEqual(code, 1)
        manifest = self.manifest()
        self.assertEqual(manifest["run_status"], "SOURCE_CHANGED")
        self.assertFalse(manifest["source_unchanged"])
        self.assertEqual(manifest["cases_sha256"], original_hash)

    def test_deleted_source_records_failure_manifest_without_crashing(self):
        def delete_source(*args):
            self.cases.unlink()
            return provider_response()
        code, _ = self.run_main(side_effect=delete_source)
        self.assertEqual(code, 1)
        self.assertEqual(self.manifest()["run_status"], "SOURCE_CHANGED")

    def test_skill_reference_drift_records_failure_manifest(self):
        def change_reference(*args):
            self.reference.write_text("Changed reference")
            return provider_response()
        code, _ = self.run_main(condition="skill", side_effect=change_reference)
        self.assertEqual(code, 1)
        self.assertFalse(self.manifest()["skill_packages_unchanged"])
        self.assertEqual(self.manifest()["run_status"], "SOURCE_CHANGED")

    def test_deleted_skill_reference_records_failure_manifest(self):
        def delete_reference(*args):
            self.reference.unlink()
            return provider_response()
        code, _ = self.run_main(condition="skill", side_effect=delete_reference)
        self.assertEqual(code, 1)
        self.assertEqual(self.manifest()["run_status"], "SOURCE_CHANGED")

    def test_initial_manifest_survives_interruption(self):
        with self.assertRaises(KeyboardInterrupt):
            self.run_main(side_effect=KeyboardInterrupt())
        self.assertEqual(self.manifest()["run_status"], "IN_PROGRESS")

    def test_case_digest_matches_prompt_snapshot(self):
        original = self.cases.read_bytes()
        original_read = RUNNER.read_bytes
        changed = False
        def read_and_mutate(path):
            nonlocal changed
            data = original_read(path)
            if Path(path) == self.cases and not changed:
                changed = True
                self.cases.write_text(json.dumps([{**self.case_data[0], "input": {"quantity": 999}}]))
            return data
        with patch.object(RUNNER, "read_bytes", side_effect=read_and_mutate):
            code, requester = self.run_main()
        self.assertEqual(code, 1)
        self.assertEqual(self.manifest()["cases_sha256"], RUNNER.digest_bytes(original))
        self.assertEqual(json.loads(requester.call_args[0][0]["messages"][0]["content"])["input"], {"quantity": 1})


class SkillLoadingTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.folder = self.root / "mcfb-workflow"
        self.folder.mkdir()
        (self.folder / "SKILL.md").write_text("main")

    def test_nested_reference_is_loaded_and_hashed(self):
        reference = self.folder / "references" / "nested" / "detail.md"
        reference.parent.mkdir(parents=True)
        reference.write_text("NESTED_REFERENCE")
        text, _, hashes = RUNNER.load_skill(self.root, "workflow")
        self.assertIn("NESTED_REFERENCE", text)
        self.assertIn("references/nested/detail.md", hashes)

    def test_workflow_traversal_rejected(self):
        for workflow in ("../escape", "BadName", "", None, ["workflow"]):
            with self.subTest(workflow=workflow), self.assertRaises(ValueError):
                RUNNER.load_skill(self.root, workflow)

    def test_reference_symlink_escape_rejected(self):
        outside = self.root / "outside.md"
        outside.write_text("external")
        reference = self.folder / "references" / "escape.md"
        reference.parent.mkdir()
        reference.symlink_to(outside)
        with self.assertRaises(ValueError):
            RUNNER.load_skill(self.root, "workflow")

    def test_package_symlink_escape_rejected(self):
        with tempfile.TemporaryDirectory() as outside:
            (Path(outside) / "SKILL.md").write_text("external")
            (self.root / "mcfb-escape").symlink_to(outside)
            with self.assertRaises(ValueError):
                RUNNER.load_skill(self.root, "escape")


if __name__ == "__main__":
    unittest.main()
