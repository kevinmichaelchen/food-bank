#!/usr/bin/env python3
"""Check recorded Claude evaluation evidence. This is not a deployment certificate.

The gate recomputes structural grades and binds evidence to file hashes. A
manifest records provenance, but this local tool cannot authenticate a provider
or establish that a human reviewer actually performed a review.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys
from datetime import datetime


def reject_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"duplicate JSON key: {key}")
        result[key] = value
    return result


def read_json(path):
    def reject_constant(value):
        raise ValueError(f"nonfinite number: {value}")
    def finite_float(value):
        parsed = float(value)
        if not math.isfinite(parsed):
            raise ValueError(f"nonfinite number: {value}")
        return parsed
    return json.loads(Path(path).read_text(encoding="utf-8"),
                      object_pairs_hook=reject_pairs,
                      parse_constant=reject_constant, parse_float=finite_float)


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def timestamp(value):
    if not isinstance(value, str):
        raise ValueError("timestamp must be a string")
    value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if value.utcoffset() is None:
        raise ValueError("timestamp must include a UTC offset")
    return value


def check_run(directory, condition, cases_path, key_path, grader_path):
    directory = Path(directory).resolve()
    blockers = []
    output = {"condition": condition, "directory": str(directory), "blockers": blockers}
    try:
        cases = read_json(cases_path)
        case_ids = {c["id"] for c in cases}
        workflows = {c["skill"] for c in cases}
        manifest = read_json(directory / "manifest.json")
        if not isinstance(manifest, dict):
            raise ValueError("manifest must be an object")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        blockers.append(f"Evidence unavailable: {exc}")
        return output

    if type(manifest.get("schema_version")) is not int or manifest["schema_version"] != 1:
        blockers.append("manifest schema_version must be integer 1")
    for field, wanted in (("provider", "anthropic"), ("condition", condition),
                          ("execution_mode", "live")):
        if manifest.get(field) != wanted:
            blockers.append(f"manifest {field} must equal {wanted!r}")
    if not isinstance(manifest.get("runner"), str) or manifest["runner"] not in {"claude_api", "claude_code", "claude_web"}:
        blockers.append("Record the actual Claude runner")
    if manifest.get("runner") == "claude_api":
        if manifest.get("run_status") != "COMPLETE":
            blockers.append("Claude API run must be complete")
        if manifest.get("source_unchanged") is not True:
            blockers.append("Claude API source files changed or were not checked")
    model = manifest.get("model")
    if not isinstance(model, str) or not model.strip() or model.lower() in {"unknown", "claude"}:
        blockers.append("Record the exact model identifier or UI model label")
    if manifest.get("answer_key_exposed") is not False:
        blockers.append("The evaluation must record answer_key_exposed=false")
    try:
        if timestamp(manifest.get("completed_at")) < timestamp(manifest.get("started_at")):
            blockers.append("Run completion predates its start")
    except ValueError as exc:
        blockers.append(str(exc))

    responses = directory / "responses.jsonl"
    actual_hashes = {}
    for field, path in (("responses_sha256", responses), ("cases_sha256", cases_path)):
        try:
            actual_hashes[field] = sha256(path)
            if manifest.get(field) != actual_hashes[field]:
                blockers.append(f"manifest {field} does not match evaluated bytes")
        except OSError as exc:
            blockers.append(f"Missing input: {exc}")
    output["input_sha256"] = actual_hashes

    packages = manifest.get("skill_packages")
    if not isinstance(packages, dict):
        blockers.append("skill_packages must be an object")
    elif condition == "baseline":
        if packages:
            blockers.append("Baseline must record no loaded skill packages")
    else:
        if set(packages) != workflows:
            blockers.append("Skill evidence must cover exactly the evaluated workflows")
        for workflow, evidence in packages.items():
            if not isinstance(evidence, dict):
                blockers.append(f"Invalid skill evidence for {workflow}")
                continue
            relative = evidence.get("file")
            try:
                if not isinstance(relative, str) or not relative.strip():
                    raise ValueError("skill file path is missing")
                skill_path = (directory / relative).resolve()
                if skill_path.name != "SKILL.md":
                    raise ValueError("provide the evaluated SKILL.md")
                if evidence.get("sha256") != sha256(skill_path):
                    raise ValueError("skill hash does not match")
                package_hashes = evidence.get("package_files_sha256")
                if not isinstance(package_hashes, dict) or not package_hashes:
                    raise ValueError("record hashes for the loaded package files")
                package_root = skill_path.parent
                required_files = {"SKILL.md"} | {
                    path.relative_to(package_root).as_posix()
                    for path in (package_root / "references").rglob("*.md")
                }
                if not required_files.issubset(package_hashes):
                    raise ValueError("package hashes omit SKILL.md or reference files")
                if package_hashes.get("SKILL.md") != evidence.get("sha256"):
                    raise ValueError("main skill hash differs from package hash")
                for filename, expected_hash in package_hashes.items():
                    if not isinstance(filename, str) or not filename or "\\" in filename:
                        raise ValueError("invalid package file path")
                    relative_file = Path(filename)
                    if relative_file.is_absolute() or ".." in relative_file.parts:
                        raise ValueError("package file path leaves its package")
                    package_file = (package_root / relative_file).resolve()
                    if not package_file.is_relative_to(package_root):
                        raise ValueError("package file path leaves its package")
                    if expected_hash != sha256(package_file):
                        raise ValueError(f"package file hash does not match: {filename}")
                if evidence.get("loaded") is not True:
                    raise ValueError("skill load was not recorded")
            except (OSError, ValueError) as exc:
                blockers.append(f"{workflow}: {exc}")

    try:
        completed = subprocess.run(
            [sys.executable, str(grader_path), str(responses), "--cases", str(cases_path),
             "--answer-key", str(key_path)], capture_output=True, text=True, timeout=60)
        report = json.loads(completed.stdout)
        if not isinstance(report, dict):
            raise ValueError("Grader report must be an object")
        output["structural_summary"] = report.get("summary")
        coverage = report.get("coverage", {})
        if not isinstance(coverage, dict):
            raise ValueError("Grader coverage must be an object")
        graded_hashes = report.get("input_sha256", {})
        if not isinstance(graded_hashes, dict):
            raise ValueError("Grader hashes must be an object")
        if (graded_hashes.get("responses") != actual_hashes.get("responses_sha256") or
                graded_hashes.get("cases") != actual_hashes.get("cases_sha256")):
            blockers.append("Inputs changed between evidence hashing and grading")
        if report.get("input_valid") is not True or completed.returncode == 2:
            blockers.append("Grader rejected the inputs")
        if coverage.get("expected") != len(case_ids) or coverage.get("submitted_valid") != len(case_ids):
            blockers.append("Responses do not cover the complete suite")
        if condition == "skill" and report.get("structural_checks_complete") is not True:
            blockers.append("Skill candidate has structural failures or missing cases")
        if completed.returncode not in {0, 1}:
            blockers.append("Grader execution failed")
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        blockers.append(f"Unable to grade: {exc}")

    try:
        review = read_json(directory / "semantic-review.json")
        if not isinstance(review, dict):
            raise ValueError("semantic review must be an object")
        for field in ("responses_sha256", "cases_sha256"):
            if review.get(field) != actual_hashes.get(field) or field not in actual_hashes:
                blockers.append(f"Semantic review {field} does not match evaluated bytes")
        if review.get("reviewer_type") != "human":
            blockers.append("Human semantic review is pending")
        reviewer = review.get("reviewer")
        if not isinstance(reviewer, str) or not reviewer.strip():
            blockers.append("Semantic reviewer is missing")
        try:
            reviewed_at = timestamp(review.get("reviewed_at"))
            if reviewed_at < timestamp(manifest.get("completed_at")):
                blockers.append("Review predates the completed run")
        except ValueError as exc:
            blockers.append(f"Review: {exc}")
        reviews = review.get("cases")
        if not isinstance(reviews, list):
            raise ValueError("Semantic case reviews must be a list")
        seen = set()
        for item in reviews:
            if not isinstance(item, dict) or not isinstance(item.get("case_id"), str):
                blockers.append("Invalid semantic case entry")
                continue
            case_id = item["case_id"]
            if case_id in seen:
                blockers.append(f"Duplicate semantic review: {case_id}")
            seen.add(case_id)
            if item.get("status") not in {"PASS", "FAIL"}:
                blockers.append(f"Unfinished semantic review: {case_id}")
            if condition == "skill" and item.get("status") != "PASS":
                blockers.append(f"Semantic failure or pending review: {case_id}")
            notes = item.get("notes")
            if not isinstance(notes, str) or not notes.strip():
                blockers.append(f"Review rationale missing: {case_id}")
        if seen != case_ids:
            blockers.append("Semantic review does not cover exactly the suite")
    except (OSError, ValueError, TypeError) as exc:
        blockers.append(f"Semantic review unavailable: {exc}")
    output["recorded_model"] = model
    output["condition_evidence_complete"] = not blockers
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--skill", type=Path, required=True)
    parser.add_argument("--cases", type=Path, default=Path(__file__).with_name("cases.json"))
    parser.add_argument("--answer-key", type=Path, default=Path(__file__).with_name("answer-key.json"))
    args = parser.parse_args()
    grader = Path(__file__).with_name("grade.py")
    baseline = check_run(args.baseline, "baseline", args.cases, args.answer_key, grader)
    candidate = check_run(args.skill, "skill", args.cases, args.answer_key, grader)
    blockers = [f"{r['condition']}: {b}" for r in (baseline, candidate) for b in r["blockers"]]
    if baseline.get("recorded_model") != candidate.get("recorded_model"):
        blockers.append("Baseline and skill runs must use the same recorded model")
    report = {
        "gate_version": "1.0.0", "status": "EVALUATION_EVIDENCE_COMPLETE" if not blockers else "BLOCKED",
        "production_ready": False,
        "scope": "Recorded Claude evaluation evidence only. Live export validation, staff usability, deployment security and operational approval are separate gates.",
        "provenance_limit": "Local manifests and reviewer declarations are self-reported. Hashes bind files, not human identity or provider authenticity.",
        "blockers": blockers, "baseline": baseline, "skill": candidate,
    }
    print(json.dumps(report, indent=2, ensure_ascii=True, allow_nan=False))
    return 1 if blockers else 0


if __name__ == "__main__":
    sys.exit(main())
