"""Regenerate the display reference and review files from the Houston synthetic exports."""
import csv
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
def rows(filename):
    with (Path(sys.argv[1]) / filename).open(encoding="utf-8-sig", newline="") as file:
        return list(csv.DictReader(file))

# Display wording keyed by SKU. No inferred ingredients, allergens or package contents.
labels = dict(line.split(" ", 1) for line in """M5500 Mixed produce pallet
M3000 Mixed produce box
P1104 Russet potatoes
P1108 Yellow onions
P1120 Assorted apples
P1131 Oranges (88 count)
P1140 Bananas
P1152 Bagged salad mix
P1160 Cabbage
P1171 Assorted berries in clamshells
P1185 Sweet potatoes
D2001 Assorted milk, gallons
D2002 Milk, half gallons
D2010 Assorted yogurt
D2014 Assorted shredded cheese
D2020 Eggs
D2031 TEFAP cheese loaves
B3001 Assorted bread
B3005 Assorted pastries and sweets
B3010 Assorted tortillas
L4001 Assorted deli meals
L4005 Ready-to-eat sandwiches and salads
F5001 Assorted frozen protein
F5010 TEFAP chicken leg quarters
F5012 TEFAP ground beef rolls
F5020 Whole frozen turkeys
F5030 Frozen pork loin
F5040 Frozen fish fillets
Z6001 Assorted frozen meals
Z6005 Assorted frozen vegetables
G7001 Long-grain rice
G7002 TEFAP rice
G7005 Dried pinto beans
G7006 TEFAP canned black beans
G7010 Spaghetti
G7011 Assorted pasta
G7020 Peanut butter
G7030 Assorted cereal
G7035 Quick oats
G7040 Assorted canned vegetables
G7041 TEFAP canned green beans
G7045 Assorted canned fruit
G7050 Assorted canned soup
G7055 Canned tuna
G7060 Assorted dry goods from retailers
G7061 Assorted food drive donations
G7070 Boxed macaroni and cheese
G7080 All-purpose flour
G7090 Cooking oil
V8001 Water, 24-pack
V8005 Assorted juice
N9001 Mixed goods pallet
N9005 Assorted diapers
N9010 Assorted hygiene items
U9900 Unsorted retail pallet""".splitlines())

def packing(raw):
    text = raw.lower().replace("~", "about ").replace(" cs", " case").replace(" dz", " dozen")
    text = text.replace(" ea ", " items ").replace(" ct", " count").replace(" pk", "-pack")
    text = text.replace("asst", "assorted")
    return text.replace("/", " × ")

def report(name, records):
    with (HERE / name).open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=records[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(records)

products = rows("p3_available_food_list.csv")
catalog = {}
for p in products:
    code = p["item_code"]
    if code in catalog:
        raise ValueError(f"Duplicate item {code}")
    catalog[code] = dict(name=labels[code], original=p["description"], category=p["category"],
                         storage=p["storage"], pack=packing(p["packing"]),
                         limit=p["limit_per_agency_cases"])
(ROOT / "sample/catalog.json").write_text(json.dumps(catalog, indent=2, ensure_ascii=False)+"\n")
inventory = rows("p1_inventory_on_hand.csv")
past = [p for p in inventory if p["est_days_left"] and int(p["est_days_left"]) < 0]
report("pallet-review.csv", [
    dict(pallet=p["pallet_id"], item=p["item_code"], name=catalog[p["item_code"]]["name"],
         location=p["location"], label_date=p["date_on_label"], estimated_days_left=p["est_days_left"],
         basis=p["est_basis"], listed=p["posted_to_portal"], committed=p["cases_on_open_orders"],
         on_hand=p["cases_on_hand"])
    for p in sorted(past, key=lambda p: -int(p["cases_on_open_orders"]))
])
orders = {o["order_no"]:o for o in rows("p3_orders.csv")}
# Today's catalog cannot establish which limit applied when an older order was placed.
report("limit-review.csv", [
    dict(order=l["order_no"],stage=orders[l["order_no"]]["status"],item=l["item_code"],
         name=catalog[l["item_code"]]["name"],requested=l["cases_ordered"],
         dec11_limit=limit,picked=l["cases_picked"])
    for l in rows("p3_order_lines.csv")
    if (limit := catalog[l["item_code"]]["limit"]) and int(l["cases_ordered"] or 0)>int(limit)
])
