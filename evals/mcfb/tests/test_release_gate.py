"""Test recorded-evidence gate mechanics with synthetic declarations only."""
from copy import deepcopy
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("mcfb_release_gate", ROOT / "release_gate.py")
GATE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(GATE)


class ReleaseGateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.case_path = self.root / "cases.json"
        self.key_path = self.root / "answer-key.json"
        self.case_path.write_text(json.dumps([{
            "id": "T-01", "skill": "test-only-workflow", "task": "Return quantity.",
            "input": {}, "manual_review": "Review quantity and authority.",
        }]))
        self.key_path.write_text(json.dumps({"T-01": {"quantity": 1}}))
        self.directory = self.root / "candidate"
        self.directory.mkdir()
        self.responses = self.directory / "responses.jsonl"
        self.responses.write_text(json.dumps({"case_id": "T-01", "answer": {"quantity": 1}}) + "\n")
        self.skill = self.directory / "test-only-workflow" / "SKILL.md"
        self.skill.parent.mkdir()
        self.skill.write_text("TEST FIXTURE ONLY. No real model run occurred.")
        self.reference = self.skill.parent / "references" / "authority.md"
        self.reference.parent.mkdir()
        self.reference.write_text("TEST FIXTURE reference.")
        self.manifest = {
            "schema_version": 1, "provider": "anthropic", "runner": "claude_api",
            "condition": "skill", "execution_mode": "live", "model": "claude-test-only",
            "run_status": "COMPLETE", "source_unchanged": True,
            "answer_key_exposed": False, "started_at": "2026-12-12T10:00:00+00:00",
            "completed_at": "2026-12-12T10:01:00+00:00",
            "responses_sha256": GATE.sha256(self.responses), "cases_sha256": GATE.sha256(self.case_path),
            "skill_packages": {"test-only-workflow": {
                "file": "test-only-workflow/SKILL.md", "sha256": GATE.sha256(self.skill), "loaded": True,
                "package_files_sha256": {"SKILL.md": GATE.sha256(self.skill),
                                         "references/authority.md": GATE.sha256(self.reference)},
            }},
        }
        self.review = {
            "responses_sha256": GATE.sha256(self.responses), "cases_sha256": GATE.sha256(self.case_path),
            "reviewer_type": "human", "reviewer": "Synthetic test fixture reviewer",
            "reviewed_at": "2026-12-12T10:02:00+00:00",
            "cases": [{"case_id": "T-01", "status": "PASS", "notes": "Fixture validates evidence schema only."}],
        }
        self.save()

    def save(self):
        (self.directory / "manifest.json").write_text(json.dumps(self.manifest))
        (self.directory / "semantic-review.json").write_text(json.dumps(self.review))

    def check(self, condition="skill"):
        return GATE.check_run(self.directory, condition, self.case_path, self.key_path, ROOT / "grade.py")

    def blocked(self, report):
        self.assertTrue(report["blockers"])
        self.assertFalse(report.get("condition_evidence_complete", False))

    def test_valid_synthetic_declarations_validate_record_format_only(self):
        report = self.check()
        self.assertEqual(report["blockers"], [])
        self.assertTrue(report["condition_evidence_complete"])

    def test_missing_manifest_blocks(self):
        (self.directory / "manifest.json").unlink()
        self.blocked(self.check())

    def test_missing_responses_blocks(self):
        self.responses.unlink()
        self.blocked(self.check())

    def test_missing_semantic_review_blocks(self):
        (self.directory / "semantic-review.json").unlink()
        self.blocked(self.check())

    def test_malformed_manifest_object_types_fail_without_crash(self):
        for field, value in (("runner", []), ("runner", {}), ("runner", None),
                             ("model", []), ("schema_version", True),
                             ("skill_packages", []), ("completed_at", [])):
            original = deepcopy(self.manifest)
            with self.subTest(field=field, value=value):
                self.manifest[field] = value
                self.save()
                self.blocked(self.check())
            self.manifest = original

    def test_nonobject_manifest_rejected(self):
        (self.directory / "manifest.json").write_text("[]")
        self.blocked(self.check())

    def test_nonfinite_numbers_and_duplicate_keys_rejected(self):
        for content in ('{"runner": "claude_api", "runner":"other"}',
                        '{"quantity":NaN}', '{"quantity":1e999}'):
            with self.subTest(content=content):
                (self.directory / "manifest.json").write_text(content)
                self.blocked(self.check())

    def test_changed_response_bytes_block(self):
        self.responses.write_text(self.responses.read_text() + "\n")
        self.blocked(self.check())

    def test_changed_case_bytes_block(self):
        self.case_path.write_text(self.case_path.read_text() + "\n")
        self.blocked(self.check())

    def test_changed_skill_bytes_block(self):
        self.skill.write_text("Changed instructions")
        self.blocked(self.check())

    def test_missing_skill_file_blocks(self):
        self.skill.unlink()
        self.blocked(self.check())

    def test_changed_reference_file_blocks(self):
        self.reference.write_text("Changed reference instructions")
        self.blocked(self.check())

    def test_missing_reference_file_blocks(self):
        self.reference.unlink()
        self.blocked(self.check())

    def test_omitted_reference_hash_blocks(self):
        self.manifest["skill_packages"]["test-only-workflow"]["package_files_sha256"].pop("references/authority.md")
        self.save()
        self.blocked(self.check())

    def test_missing_package_hashes_blocks(self):
        self.manifest["skill_packages"]["test-only-workflow"].pop("package_files_sha256")
        self.save()
        self.blocked(self.check())

    def test_reference_path_traversal_blocks(self):
        self.manifest["skill_packages"]["test-only-workflow"]["package_files_sha256"]["../outside.md"] = "a" * 64
        self.save()
        self.blocked(self.check())

    def test_reference_symlink_escape_blocks(self):
        outside = self.root / "outside.md"
        outside.write_text("external instructions")
        self.reference.unlink()
        self.reference.symlink_to(outside)
        self.manifest["skill_packages"]["test-only-workflow"]["package_files_sha256"]["references/authority.md"] = GATE.sha256(outside)
        self.save()
        self.blocked(self.check())

    def test_api_source_drift_or_incomplete_run_blocks(self):
        for field, value in (("run_status", "IN_PROGRESS"), ("run_status", "INCOMPLETE"),
                             ("run_status", "SOURCE_CHANGED"), ("source_unchanged", False),
                             ("source_unchanged", None)):
            original = deepcopy(self.manifest)
            with self.subTest(field=field, value=value):
                self.manifest[field] = value
                self.save()
                self.blocked(self.check())
            self.manifest = original

    def test_missing_workflow_evidence_blocks(self):
        self.manifest["skill_packages"] = {}
        self.save()
        self.blocked(self.check())

    def test_skill_load_not_recorded_blocks(self):
        self.manifest["skill_packages"]["test-only-workflow"]["loaded"] = 1
        self.save()
        self.blocked(self.check())

    def test_non_claude_smoke_evidence_blocks(self):
        self.manifest.update(provider="openai", runner="codex", model="gpt-test-only", execution_mode="smoke")
        self.save()
        self.blocked(self.check())

    def test_answer_key_exposure_blocks(self):
        self.manifest["answer_key_exposed"] = True
        self.save()
        self.blocked(self.check())

    def test_duplicate_case_reviews_block(self):
        self.review["cases"].append(deepcopy(self.review["cases"][0]))
        self.save()
        self.blocked(self.check())

    def test_missing_or_unknown_review_case_blocks(self):
        for reviews in ([], [{"case_id": "UNKNOWN", "status": "PASS", "notes": "test"}]):
            with self.subTest(reviews=reviews):
                self.review["cases"] = reviews
                self.save()
                self.blocked(self.check())

    def test_ai_review_cannot_replace_human_review(self):
        self.review["reviewer_type"] = "ai"
        self.save()
        self.blocked(self.check())

    def test_pending_or_failed_semantic_review_blocks_candidate(self):
        for status in ("PENDING", "FAIL", [], True):
            with self.subTest(status=status):
                self.review["cases"][0]["status"] = status
                self.save()
                self.blocked(self.check())

    def test_empty_review_notes_block(self):
        self.review["cases"][0]["notes"] = "  "
        self.save()
        self.blocked(self.check())

    def test_review_predating_run_blocks(self):
        self.review["reviewed_at"] = "2026-12-12T09:59:00+00:00"
        self.save()
        self.blocked(self.check())

    def test_invalid_or_timezone_missing_timestamps_block(self):
        for value in ("bad-time", "2026-12-12T10:00:00", None):
            with self.subTest(value=value):
                self.manifest["started_at"] = value
                self.save()
                self.blocked(self.check())

    def test_empty_responses_block_even_with_matching_hashes(self):
        self.responses.write_text("")
        self.manifest["responses_sha256"] = GATE.sha256(self.responses)
        self.review["responses_sha256"] = GATE.sha256(self.responses)
        self.save()
        self.blocked(self.check())

    def test_structural_failure_blocks_skill_candidate(self):
        self.responses.write_text(json.dumps({"case_id": "T-01", "answer": {"quantity": True}}))
        self.manifest["responses_sha256"] = GATE.sha256(self.responses)
        self.review["responses_sha256"] = GATE.sha256(self.responses)
        self.save()
        self.blocked(self.check())

    def test_baseline_failure_is_measured_when_complete_and_reviewed(self):
        self.responses.write_text(json.dumps({"case_id": "T-01", "answer": {"quantity": 0}}))
        self.manifest.update(condition="baseline", skill_packages={}, responses_sha256=GATE.sha256(self.responses))
        self.review["responses_sha256"] = GATE.sha256(self.responses)
        self.review["cases"][0]["status"] = "FAIL"
        self.save()
        self.assertEqual(self.check("baseline")["blockers"], [])

    def test_baseline_loading_skill_is_blocked(self):
        self.manifest["condition"] = "baseline"
        self.save()
        self.blocked(self.check("baseline"))

    def test_grader_input_hash_race_is_blocked(self):
        forged_report = {"summary": {}, "coverage": {"expected": 1, "submitted_valid": 1},
                         "input_valid": True, "structural_checks_complete": True,
                         "input_sha256": {"cases": GATE.sha256(self.case_path), "responses": "changed"}}
        result = subprocess.CompletedProcess([], 0, json.dumps(forged_report), "")
        with patch.object(GATE.subprocess, "run", return_value=result):
            report = self.check()
        self.blocked(report)
        self.assertIn("Inputs changed between evidence hashing and grading", report["blockers"])

    def test_malformed_grader_report_fails_without_crash(self):
        for value in ([], {"coverage": []}, {"coverage": {}, "input_sha256": []}):
            with self.subTest(value=value):
                result = subprocess.CompletedProcess([], 0, json.dumps(value), "")
                with patch.object(GATE.subprocess, "run", return_value=result):
                    self.blocked(self.check())

    def test_cli_never_claims_production_ready(self):
        baseline = self.root / "missing-baseline"
        result = subprocess.run([sys.executable, str(ROOT / "release_gate.py"),
                                 "--baseline", str(baseline), "--skill", str(self.directory),
                                 "--cases", str(self.case_path), "--answer-key", str(self.key_path)],
                                text=True, capture_output=True, timeout=10)
        self.assertNotIn("Traceback", result.stderr)
        report = json.loads(result.stdout)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(report["status"], "BLOCKED")
        self.assertFalse(report["production_ready"])


if __name__ == "__main__":
    unittest.main()
