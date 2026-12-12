"""Run with python3 analysis/audit.py /path/to/impact-labs-december-2026/data"""
import csv
import sys
from collections import Counter
from pathlib import Path

def read(name):
    with (Path(sys.argv[1]) / (name + '.csv')).open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))

def index(name, key):
    rows = read(name)
    result = {r[key]:r for r in rows}
    assert len(result) == len(rows)
    return result

orders = index('p3_orders','order_no')
partners = index('shared_partners','partner_id')
items = index('p3_available_food_list','item_code')
lines = read('p3_order_lines')
inventory = read('p1_inventory_on_hand')
day = '2026-12-11'
stock, urgent = Counter(), Counter()
risk = []
for p in inventory:
    free = int(p['cases_on_hand']) - int(p['cases_on_open_orders'])
    assert free >= 0
    stock[p['item_code']] += free
    if free and p['est_days_left'] in {'0','1','2'}:
        urgent[p['item_code']] += free
        risk.append(p)
print('Near date',len(risk),sum(urgent.values()),Counter(p['est_basis'] for p in risk))
print('Comments',sum(bool(o['comment_box']) for o in orders.values()))
print('Placeholders',sum(l['line_result'].startswith('placeholder') for l in lines))
print('Reported exceptions',len({l['order_no'] for l in lines if l['line_result'] in {'removed','short at pick','reduced'}}))
def gap(l):
    return max(0,int(l['cases_ordered'])-int(l['cases_picked'] or l['cases_released']))

measured = [l for l in lines if l['cases_ordered'] and l['cases_picked']]
today = [l for l in measured if orders[l['order_no']]['requested_date']==day]
for batch in [measured,today]:
    print('Orders, short orders, short lines, gap, requested',
          len({l['order_no'] for l in batch}),len({l['order_no'] for l in batch if gap(l)}),
          sum(bool(gap(l)) for l in batch),sum(map(gap,batch)),sum(int(l['cases_ordered']) for l in batch))
    print('Reduced but no gap',sum(l['line_result']=='reduced' and not gap(l) for l in batch))
# Intersect by SKU once, avoiding double counting shared stock across orders.
# Also surface provisional reductions separately from actual picked counts.
review = [l for l in lines if orders[l['order_no']]['requested_date']==day
          and l['cases_ordered'] and (l['cases_picked'] or l['cases_released']) and gap(l)]
for mode in ('Delivery','Pickup'):
    group = [l for l in review if orders[l['order_no']]['delivery_or_pickup']==mode]
    print(mode, len({l['order_no'] for l in group}), 'orders, picked gap',
          sum(gap(l) for l in group if l['cases_picked']), 'pending release cuts',
          sum(gap(l) for l in group if not l['cases_picked']))
short = Counter()
with Path(__file__).with_name('dec11-review.csv').open('w',newline='') as out:
    writer = csv.writer(out,lineterminator='\n')
    writer.writerow('order,partner,mode,requested_time,unplanned_offer,item,description,packing,ordered,released,picked,gap_basis,gap,sku_free_total,sku_free_0_to_2_days,portal_limit,partner_notified'.split(','))
    for l in review:
        k = l['item_code']
        if l['cases_picked']:
            short[k] += gap(l)
        o = orders[l['order_no']]
        partner = partners[o['partner_id']]
        writer.writerow([l['order_no'],o['partner_id'],o['delivery_or_pickup'],o['time_partner_chose'],
            partner['can_take_same_day_offer'] or 'unknown',k,l['description'],items[k]['packing'],
            l['cases_ordered'],l['cases_released'],l['cases_picked'],
            'picked' if l['cases_picked'] else 'released only',gap(l),stock[k],urgent[k],items[k]['limit_per_agency_cases'],l['partner_told_before_truck']])
print('Picked lines only, same-code ceilings, all stock and near-date only',sum((short & stock).values()),sum((short & urgent).values()))
print('Delivery notes',Counter(r['handwritten_note'] for r in read('p3_delivery_sheets') if r['stop_type']=='Delivery'))
