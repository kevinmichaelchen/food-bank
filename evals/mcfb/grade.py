"""Strict structural grading for MCFB smoke tests.

This tool does not validate factual prose, authenticate model provenance, or approve
production release. Exit 0 means complete structural checks only. Human semantic
review remains pending even when every expected JSON field matches.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import sys
from typing import Any

MAX_FILE_BYTES = 20 * 1024 * 1024
MAX_LINE_BYTES = 1024 * 1024
MAX_RESPONSE_RECORDS = 10000
MISSING = object()
GRADER_VERSION = "2.0.0"


class InputError(ValueError):
    """Rejected evaluation input or suite configuration."""


def _pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result = {}
    for name, value in pairs:
        if name in result:
            raise InputError(f"Duplicate JSON key: {name!r}")
        result[name] = value
    return result


def _constant(value: str) -> None:
    raise InputError(f"Non-finite JSON number: {value}")


def _float(value: str) -> float:
    number = float(value)
    if not math.isfinite(number):
        raise InputError("Non-finite JSON number")
    return number


def strict_loads(text: str) -> Any:
    try:
        return json.loads(text, object_pairs_hook=_pairs,
                          parse_constant=_constant, parse_float=_float)
    except (json.JSONDecodeError, RecursionError) as exc:
        raise InputError(f"Invalid JSON: {exc}") from exc


def read_bytes(path: Path) -> bytes:
    with path.open("rb") as stream:
        content = stream.read(MAX_FILE_BYTES + 1)
    if len(content) > MAX_FILE_BYTES:
        raise InputError(f"File exceeds {MAX_FILE_BYTES} bytes")
    return content


def read_text(path: Path) -> str:
    return read_bytes(path).decode("utf-8-sig")


def _field_list(case: dict[str, Any], name: str) -> set[str]:
    fields = case.get(name, [])
    if not isinstance(fields, list) or any(not isinstance(x, str) or not x for x in fields):
        raise InputError(f"{case['id']}: {name} must be a list of field names")
    if len(fields) != len(set(fields)):
        raise InputError(f"{case['id']}: duplicate {name}")
    return set(fields)


def text_contract(case: dict[str, Any]) -> tuple[set[str], set[str]]:
    """Explicit suite declarations take precedence over legacy draft prompts."""
    required = _field_list(case, "required_text_fields")
    optional = _field_list(case, "optional_text_fields")
    if "required_text_fields" not in case and "optional_text_fields" not in case:
        task = case.get("task", "")
        if isinstance(task, str) and re.search(r"\bplus\s+draft\b", task, re.I):
            (optional if re.search(r"draft\s*\(optional\)", task, re.I)
             else required).add("draft")
    if required & optional:
        raise InputError(f"{case['id']}: text field cannot be required and optional")
    return required, optional


def load_suite(cases_path: Path, key_path: Path) -> tuple[dict, dict]:
    return parse_suite(read_text(cases_path), read_text(key_path))


def parse_suite(cases_text: str, key_text: str) -> tuple[dict, dict]:
    entries = strict_loads(cases_text)
    key = strict_loads(key_text)
    if not isinstance(entries, list) or not entries:
        raise InputError("cases.json must contain a non-empty array")
    if not isinstance(key, dict) or not key:
        raise InputError("answer-key.json must contain a non-empty object")
    cases = {}
    for entry in entries:
        if not isinstance(entry, dict):
            raise InputError("Each case must be an object")
        cid = entry.get("id")
        if not isinstance(cid, str) or not cid.strip():
            raise InputError("Each case needs a non-empty string id")
        if cid in cases:
            raise InputError(f"Duplicate case id in suite: {cid}")
        if not isinstance(entry.get("skill"), str) or not entry["skill"]:
            raise InputError(f"{cid}: missing skill")
        if not isinstance(entry.get("manual_review", ""), str):
            raise InputError(f"{cid}: manual_review must be text")
        required, optional = text_contract(entry)
        if cid in key and not isinstance(key[cid], dict):
            raise InputError(f"{cid}: expected answer must be an object")
        if cid in key and (required | optional) & set(key[cid]):
            raise InputError(f"{cid}: exact fields and semantic text fields overlap")
        cases[cid] = entry
    if set(cases) != set(key):
        raise InputError("Case ids and answer-key ids do not match")
    return cases, key


def read_responses(text: str, known_ids: set[str]) -> tuple[dict, list[dict]]:
    responses, errors, seen = {}, [], set()
    record_count = 0
    for number, line in enumerate(text.splitlines(), 1):
        if not line.strip():
            continue
        record_count += 1
        if record_count > MAX_RESPONSE_RECORDS:
            errors.append({"line": number, "error": "Too many response records"})
            break
        try:
            if len(line.encode("utf-8")) > MAX_LINE_BYTES:
                raise InputError("Response line exceeds size limit")
            record = strict_loads(line)
            if not isinstance(record, dict):
                raise InputError("Response must be a JSON object")
            extra = set(record) - {"case_id", "answer", "metadata"}
            if extra:
                raise InputError(f"Unexpected envelope fields: {sorted(extra)}")
            cid = record.get("case_id")
            if not isinstance(cid, str) or not cid.strip():
                raise InputError("case_id must be a non-empty string")
            if cid not in known_ids:
                raise InputError(f"Unknown case id: {cid}")
            if cid in seen:
                responses.pop(cid, None)
                raise InputError(f"Duplicate response case id: {cid}")
            seen.add(cid)
            if not isinstance(record.get("answer"), dict):
                raise InputError("answer must be a JSON object")
            if "metadata" in record and not isinstance(record["metadata"], dict):
                raise InputError("metadata must be an object when provided")
            responses[cid] = record
        except (InputError, ValueError, TypeError, OverflowError) as exc:
            errors.append({"line": number, "error": str(exc)})
    return responses, errors


def compare(expected: Any, actual: Any, path: str = "answer") -> list[dict]:
    """Compare recursively. Booleans are not numeric quantities at any depth."""
    if actual is MISSING:
        return [{"field": path, "reason": "missing", "expected": expected}]
    if isinstance(expected, dict):
        if not isinstance(actual, dict):
            return [{"field": path, "reason": "type", "expected_type": "object",
                     "actual_type": type(actual).__name__}]
        differences = []
        for name, value in expected.items():
            differences.extend(compare(value, actual.get(name, MISSING), f"{path}.{name}"))
        for name in sorted(actual.keys() - expected.keys()):
            differences.append({"field": f"{path}.{name}", "reason": "unexpected_field"})
        return differences
    if isinstance(expected, list):
        if not isinstance(actual, list):
            return [{"field": path, "reason": "type", "expected_type": "array",
                     "actual_type": type(actual).__name__}]
        differences = []
        if len(expected) != len(actual):
            differences.append({"field": path, "reason": "length",
                                "expected": len(expected), "actual": len(actual)})
        for index, value in enumerate(expected):
            differences.extend(compare(value, actual[index] if index < len(actual) else MISSING,
                                       f"{path}[{index}]"))
        return differences
    expected_number = type(expected) in (int, float)
    actual_number = type(actual) in (int, float)
    same = (expected_number and actual_number and expected == actual)
    if not expected_number:
        same = type(expected) is type(actual) and expected == actual
    if same:
        return []
    return [{"field": path, "reason": "value_or_type", "expected": expected,
             "actual": actual, "expected_type": type(expected).__name__,
             "actual_type": type(actual).__name__}]


def grade(cases: dict, key: dict, responses: dict, input_errors: list[dict]) -> dict:
    results = []
    for cid, case in cases.items():
        record = responses.get(cid)
        required, optional = text_contract(case)
        differences = []
        if record is None:
            status = "NOT_RUN"
        else:
            answer = record["answer"]
            exact = {name: value for name, value in answer.items()
                     if name not in required | optional}
            differences = compare(key[cid], exact)
            for name in sorted(required | optional):
                if name not in answer:
                    if name in required:
                        differences.append({"field": f"answer.{name}", "reason": "missing_required_text"})
                elif not isinstance(answer[name], str) or not answer[name].strip():
                    differences.append({"field": f"answer.{name}", "reason": "non_empty_text_required"})
            status = "FAIL" if differences else "STRUCTURAL_PASS"
        results.append({
            "case_id": cid, "skill": case["skill"], "status": status,
            "mismatches": differences,
            "semantic_review_status": "NOT_REVIEWED" if record else "NOT_RUN",
            "manual_review_required": case.get("manual_review") or "Review factual meaning, uncertainty, and authorization.",
            "source": case.get("source"),
            "unverified_response_metadata": record.get("metadata") if record else None,
        })
    summary = {status: sum(item["status"] == status for item in results)
               for status in ("STRUCTURAL_PASS", "FAIL", "NOT_RUN")}
    complete = not input_errors and summary["STRUCTURAL_PASS"] == len(cases)
    blockers = []
    if input_errors:
        blockers.append("INVALID_RESPONSE_INPUT")
    if summary["NOT_RUN"]:
        blockers.append("INCOMPLETE_COVERAGE")
    if summary["FAIL"]:
        blockers.append("STRUCTURAL_FAILURES")
    blockers.extend(["SEMANTIC_REVIEW_PENDING", "MODEL_EXECUTION_PROVENANCE_UNVERIFIED",
                     "PRODUCTION_VALIDATION_OUTSIDE_GRADER_SCOPE"])
    return {
        "grader_version": GRADER_VERSION,
        "summary": summary,
        "coverage": {"expected": len(cases), "submitted_valid": len(responses)},
        "input_valid": not input_errors,
        "input_errors": input_errors,
        "structural_checks_complete": complete,
        "release_ready": False,
        "release_blockers": blockers,
        "scope": "Exact structured fields and required text presence only. No model, semantic, operational, or production certification.",
        "results": results,
    }


def main(argv: list[str] | None = None) -> int:
    directory = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("responses", type=Path)
    parser.add_argument("--cases", type=Path, default=directory / "cases.json")
    parser.add_argument("--answer-key", type=Path, default=directory / "answer-key.json")
    args = parser.parse_args(argv)
    try:
        raw_cases = read_bytes(args.cases)
        raw_key = read_bytes(args.answer_key)
        raw_responses = read_bytes(args.responses)
        cases, key = parse_suite(raw_cases.decode("utf-8-sig"), raw_key.decode("utf-8-sig"))
        content = raw_responses.decode("utf-8-sig")
        responses, errors = read_responses(content, set(cases))
        report = grade(cases, key, responses, errors)
        report["input_sha256"] = {
            "responses": hashlib.sha256(raw_responses).hexdigest(),
            "cases": hashlib.sha256(raw_cases).hexdigest(),
            "answer_key": hashlib.sha256(raw_key).hexdigest(),
        }
        exit_code = 2 if errors else (0 if report["structural_checks_complete"] else 1)
    except (InputError, OSError, UnicodeError, RecursionError, ValueError) as exc:
        report = {"grader_version": GRADER_VERSION, "input_valid": False,
                  "fatal_error": str(exc), "release_ready": False,
                  "release_blockers": ["INVALID_INPUT_OR_SUITE"]}
        exit_code = 2
    print(json.dumps(report, indent=2, ensure_ascii=True, allow_nan=False))
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
