#!/usr/bin/env python3
"""Independently audit bundled synthetic source data without changing it.

Usage: python verify_sources.py --suite /path/to/mcfb-skill-evals --output results.json
Uses only the Python standard library. Keeps every source row, including repeated
order/SKU keys, added lines, placeholders, and unknown quantities.
"""
import argparse
import csv
import hashlib
import json
from collections import Counter, defaultdict
from decimal import Decimal, InvalidOperation
from pathlib import Path

def git_blob_sha(raw):
    return hashlib.sha1(b'blob ' + str(len(raw)).encode('ascii') + b'\0' + raw).hexdigest()

def finite_count(value):
    if value.strip() == '':
        return None
    number = Decimal(value)
    if not number.is_finite() or number < 0 or number != number.to_integral_value():
        raise ValueError('not a finite nonnegative whole case count')
    return int(number)

def audit(suite):
    names = ['p3_orders.csv', 'p3_order_lines.csv', 'p3_available_food_list.csv']
    records, hashes, sha256 = {}, {}, {}
    for name in names:
        path = suite / 'source-data' / name
        raw = path.read_bytes()
        hashes[name], sha256[name] = git_blob_sha(raw), hashlib.sha256(raw).hexdigest()
        with path.open(newline='', encoding='utf-8-sig') as handle:
            records[name] = list(csv.DictReader(handle))
    orders, lines, products = (records[n] for n in names)
    order_groups = defaultdict(list)
    item_groups = defaultdict(list)
    catalog_groups = defaultdict(list)
    for n, row in enumerate(orders, 2):
        order_groups[row['order_no']].append({'csv_record': n, 'record': row})
    for n, row in enumerate(products, 2):
        catalog_groups[row['item_code']].append({'csv_record': n, 'record': row})
    by_order = defaultdict(list)
    invalid, enriched = [], []
    fields = ['cases_ordered', 'cases_released', 'cases_picked']
    for n, row in enumerate(lines, 2):
        item_groups[(row['order_no'], row['item_code'])].append({'csv_record': n, 'record': row})
        by_order[row['order_no']].append(row)
        values = {}
        for field in fields:
            try:
                values[field] = finite_count(row[field])
            except (InvalidOperation, ValueError) as exc:
                invalid.append({'csv_record': n, 'field': field, 'raw_value': row[field], 'error': str(exc)})
                values[field] = None
        o, r, p = (values[k] for k in fields)
        processing = max(o-r, 0) if o is not None and r is not None else None
        picking = max(r-p, 0) if r is not None and p is not None else None
        latest = p if p is not None else r
        latest_loss = max(o-latest, 0) if o is not None and latest is not None else None
        enriched.append({'csv_record': n, 'record': row, **values,
                         'processing_loss_observed': processing,
                         'picking_loss_observed': picking,
                         'latest_recorded_loss': latest_loss})
    # No duplicate rows are removed. Missing values remain null in row-level results.
    loss_rows = [r for r in enriched if r['latest_recorded_loss'] is not None and r['latest_recorded_loss'] > 0]
    loss_orders = {r['record']['order_no'] for r in loss_rows}
    added_rows = [r for r in enriched if r['record']['line_result'] == 'added by warehouse from comment']
    added_orders = {r['record']['order_no'] for r in added_rows}
    changed_orders = loss_orders | added_orders
    reduced_no_change = [r for r in enriched if r['record']['line_result'] == 'reduced'
                         and r['cases_ordered'] is not None
                         and r['cases_ordered'] == r['cases_released']]
    cut_labels = {'reduced', 'removed', 'short at pick'}
    cut_status_rows = [r for r in enriched if r['record']['line_result'] in cut_labels]
    processed_statuses = {'Released', 'Picked', 'Confirmed'}
    comment_text = [r['comment_box'].strip() for r in orders if r['comment_box'].strip()]
    partner_by_order = {r['order_no']: r['partner_id'] for r in orders}
    processing_total = sum(r['processing_loss_observed'] for r in enriched if r['processing_loss_observed'] is not None)
    picking_total = sum(r['picking_loss_observed'] for r in enriched if r['picking_loss_observed'] is not None)
    latest_loss_total = sum(r['latest_recorded_loss'] for r in loss_rows)
    metrics = {
        'orders': len(orders), 'order_lines': len(lines), 'products': len(products),
        'processed': sum(r['status'] in processed_statuses for r in orders),
        'changed_orders': len(changed_orders), 'loss_orders': len(loss_orders),
        'cases_lost': latest_loss_total,
        'partners_with_loss': len({partner_by_order[k] for k in loss_orders if k in partner_by_order}),
        'partners_with_changes': len({partner_by_order[k] for k in changed_orders if k in partner_by_order}),
        'loss_lines': len(loss_rows), 'processing_loss': processing_total,
        'picking_loss': picking_total, 'comment_records': len(comment_text),
        'distinct_comments': len(set(comment_text)),
        'same_qty_reduced_labels': len(reduced_no_change), 'added_lines': len(added_rows),
        'placeholder_lines': sum(r['line_result'].startswith('placeholder:') for r in lines),
    }
    header_case_mismatch, header_all_line_mismatch, header_original_line_mismatch = [], [], []
    for row in orders:
        group = by_order[row['order_no']]
        nonblank_ordered = [r for r in group if r['cases_ordered'].strip()]
        total_ordered = sum(finite_count(r['cases_ordered']) for r in nonblank_ordered)
        if total_ordered != finite_count(row['total_cases_ordered']):
            header_case_mismatch.append({'order_no': row['order_no'], 'header_cases': row['total_cases_ordered'], 'line_sum': total_ordered})
        if len(group) != int(row['lines']):
            header_all_line_mismatch.append({'order_no': row['order_no'], 'header_lines': int(row['lines']), 'all_source_rows': len(group), 'blank_ordered_rows': len(group)-len(nonblank_ordered)})
        if len(nonblank_ordered) != int(row['lines']):
            header_original_line_mismatch.append({'order_no': row['order_no'], 'header_lines': int(row['lines']), 'original_rows': len(nonblank_ordered)})
    duplicates = [{'order_no': k[0], 'item_code': k[1], 'source_rows': group}
                  for k, group in sorted(item_groups.items()) if len(group) > 1]
    released_unknown = [r for r in enriched if r['cases_released'] is not None and r['cases_picked'] is None]
    stage_inversions = [r for r in enriched if
                        (r['cases_ordered'] is not None and r['cases_released'] is not None and r['cases_released'] > r['cases_ordered']) or
                        (r['cases_released'] is not None and r['cases_picked'] is not None and r['cases_picked'] > r['cases_released'])]
    supplied = json.loads((suite / 'source-verification.json').read_text())
    metric_comparison = {k: {'supplied': v, 'recomputed': metrics.get(k), 'match': metrics.get(k) == v}
                         for k, v in supplied['metrics'].items()}
    hash_comparison = {k: {'supplied': v, 'recomputed': hashes.get(k), 'match': hashes.get(k) == v}
                       for k, v in supplied['git_blob_hashes'].items()}
    orphan_lines = [r for r in enriched if r['record']['order_no'] not in order_groups]
    missing_products = [r for r in enriched if r['record']['item_code'] not in catalog_groups]
    duplicate_orders = {k: v for k, v in order_groups.items() if len(v) > 1}
    duplicate_catalog = {k: v for k, v in catalog_groups.items() if len(v) > 1}
    checks = {
        'all_supplied_metrics_reconciled': all(x['match'] for x in metric_comparison.values()),
        'all_supplied_git_blob_hashes_reconciled': all(x['match'] for x in hash_comparison.values()),
        'stage_loss_total_equals_latest_recorded_loss': processing_total + picking_total == latest_loss_total,
        'nonblank_quantity_fields_valid': not invalid,
        'order_ids_unique': not duplicate_orders,
        'catalog_ids_unique': not duplicate_catalog,
        'all_lines_have_order': not orphan_lines,
        'all_lines_have_catalog_item': not missing_products,
        'original_order_case_totals_reconcile': not header_case_mismatch,
        'header_line_counts_match_nonblank_ordered_rows': not header_original_line_mismatch,
    }
    result = {
        'audit_version': 1, 'data_scope': 'bundled synthetic sample; no production activity or model evaluation',
        'method': {
            'csv_record': '1-based CSV record ordinal including header, not guaranteed physical line number for multiline records',
            'row_grain': 'source CSV row; repeated order_no/item_code pairs retained',
            'processed': 'order status in Released, Picked, Confirmed',
            'processing_loss': 'sum max(ordered-released,0) only where both values are recorded',
            'picking_loss': 'sum max(released-picked,0) only where both values are recorded',
            'cases_lost': 'sum max(ordered-latest_recorded,0); latest_recorded uses picked if recorded, otherwise released',
            'loss_lines': 'source rows with observed numeric loss, independent of line_result label',
            'changed_orders': 'union of orders with observed numeric loss and orders with added-by-warehouse-from-comment rows',
            'unknowns': 'blank numeric fields remain unknown; totals summarize observed loss, not guaranteed final loss',
            'placeholders': 'quantity-1 placeholders retained but excluded from real additions definition',
            'inventory_snapshot': 'catalog values are a sample snapshot, not live reservation or historical availability evidence',
        },
        'git_blob_hashes': hashes, 'sha256': sha256,
        'metrics': metrics, 'supplied_metric_comparison': metric_comparison,
        'supplied_hash_comparison': hash_comparison, 'checks': checks,
        'observed_conditions': {
            'duplicate_order_item_group_count': len(duplicates),
            'orders_with_repeated_order_item_pairs': len({x['order_no'] for x in duplicates}),
            'rows_in_repeated_order_item_groups': sum(len(x['source_rows']) for x in duplicates),
            'duplicate_order_item_groups': duplicates,
            'blank_quantity_counts': {field: sum(not r[field].strip() for r in lines) for field in fields},
            'released_rows_with_unknown_picked_count': len(released_unknown),
            'released_unknown_picked_by_line_result': dict(Counter(r['record']['line_result'] for r in released_unknown)),
            'released_rows_with_unknown_picked': released_unknown,
            'cut_status_rows': len(cut_status_rows),
            'numeric_loss_rows': len(loss_rows),
            'cut_status_order_count': len({r['record']['order_no'] for r in cut_status_rows}),
            'status_based_changed_order_count': len({r['record']['order_no'] for r in cut_status_rows} | added_orders),
            'reduced_label_without_processing_decline': reduced_no_change,
            'loss_line_notification_statuses': dict(Counter(r['record']['partner_told_before_truck'] for r in loss_rows)),
            'order_status_counts': dict(Counter(r['status'] for r in orders)),
            'line_result_counts': dict(Counter(r['line_result'] for r in lines)),
            'stage_inversions': stage_inversions,
            'picked_without_released': [r for r in enriched if r['cases_picked'] is not None and r['cases_released'] is None],
            'invalid_quantity_fields': invalid,
            'duplicate_order_ids': duplicate_orders,
            'duplicate_catalog_ids': duplicate_catalog,
            'orphan_lines': orphan_lines,
            'unknown_catalog_items': missing_products,
            'order_header_case_mismatches': header_case_mismatch,
            'orders_whose_all_source_rows_exceed_header_lines': header_all_line_mismatch,
            'header_line_count_vs_original_rows_mismatches': header_original_line_mismatch,
            'sum_order_header_lines': sum(int(r['lines']) for r in orders),
            'source_rows_with_ordered_cases_recorded': sum(bool(r['cases_ordered'].strip()) for r in lines),
        },
        'limitations': [
            'Hash agreement is only with the bundled manifest. This script performs no remote repository verification.',
            'The delivery CSV and call logs are not included among these three source files.',
            'Self-reported model booleans do not prove absence of external actions or leaks.',
            'The audit neither executes Claude nor proves an installed skill or deployed application works.',
        ],
    }
    result['status'] = 'PASS' if all(checks.values()) else 'FAIL'
    return result

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--suite', type=Path, required=True)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    result = audit(args.suite)
    output = json.dumps(result, indent=2, ensure_ascii=False) + '\n'
    if args.output:
        args.output.write_text(output, encoding='utf-8')
        print(json.dumps({'status': result['status'], 'metrics': result['metrics'], 'checks': result['checks'], 'output': str(args.output)}, indent=2))
    else:
        print(output, end='')
    return 0 if result['status'] == 'PASS' else 1

if __name__ == '__main__':
    raise SystemExit(main())
