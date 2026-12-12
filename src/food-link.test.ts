import assert from "node:assert/strict";
import test from "node:test";
import { Predicate } from "effect";
import { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { fixtures } from "../scripts/fixtures.ts";
import {
  catalogCategory,
  categoryHref,
  categoryLink,
  codeForFoodName,
  foodHref,
  foodLink,
  openingFoodMatch,
} from "./food-link.ts";
import { foods, morning } from "./rescue.ts";
import { groupHeader, groupRow } from "./rescue-group.ts";

// SAFETY: Html.tags holds the tag builders but none of the helper members
// (`text`, `el`, `props`, `isRunning`). foodLink, categoryLink, groupRow,
// groupHeader and the Button and Badge they render read only tag builders
// (`h.a`, `h.span`, `h.div` and the like) from `h`; any other member would be
// undefined and every test below would throw before its first assertion.
const h = Html.tags as unknown as Html.H<string>;

type Node = View.Node<string>;
type ElementNode = Extract<Node, { readonly _tag: "Element" }>;

function walk(
  node: Node,
  visit: (el: ElementNode, ancestors: readonly ElementNode[]) => void,
  ancestors: ElementNode[] = [],
) {
  if (Predicate.isTagged(node, "Element")) {
    visit(node, ancestors);
    const next = [...ancestors, node];
    for (const child of node.children) walk(child, visit, next);
  }
}

test("food and category URLs encode query parameters with URLSearchParams", () => {
  assert.equal(foodHref("L4001"), "/food?item=L4001");
  assert.equal(foodHref(" F5040 "), "/food?item=F5040");
  assert.equal(foodHref("   "), "");

  assert.equal(categoryHref("Produce"), "/food?category=Produce");
  assert.equal(categoryHref("Deli / prepared"), "/food?category=Deli+%2F+prepared");
  assert.equal(
    new URLSearchParams(categoryHref("Non-food / mixed goods").split("?")[1]).get("category"),
    "Non-food / mixed goods",
  );
  assert.equal(categoryHref(""), "");
});

test("catalogCategory requires matching description and storage", () => {
  assert.equal(catalogCategory("L4001", "DELI MEALS ASST", "Refrigerated"), "Deli / prepared");
  assert.equal(catalogCategory("F5040", "FISH FILLET FRZ", "Frozen"), "Meat / protein");
  assert.equal(catalogCategory("F5040", "FISH FILLET FRZ", "Dry"), "");
  assert.equal(catalogCategory("F5040", "OTHER ITEM", "Frozen"), "");
  assert.equal(catalogCategory("UNKNOWN", "OTHER", "Dry"), "");
});

test("openingFoodMatch extracts the exact catalog item only from the opening rescue summary", () => {
  const opening =
    "Assorted deli meals · 36 of 195 cases labeled today. Check with the mobile market in Conroe.";
  assert.equal(codeForFoodName("Assorted deli meals"), "L4001");
  assert.deepEqual(openingFoodMatch(opening, opening), {
    code: "L4001",
    name: "Assorted deli meals",
    rest: " · 36 of 195 cases labeled today. Check with the mobile market in Conroe.",
  });
  assert.equal(openingFoodMatch("Follow up on 1 offer awaiting a reply.", opening), undefined);
  assert.equal(
    openingFoodMatch("Review the morning food list.", "Review the morning food list."),
    undefined,
  );
});

test("foodLink and categoryLink render .food-link anchors with safe fallbacks", () => {
  const item = View.toNode(foodLink(h, "D2001", "Assorted milk, gallons"));
  assert.equal(item._tag, "Element");
  assert.equal(item.tag, "a");
  assert.equal(item.attrs.class, "food-link");
  assert.equal(item.attrs.href, "/food?item=D2001");
  assert.equal(View.textOf(item), "Assorted milk, gallons");

  const cat = View.toNode(categoryLink(h, "Deli / prepared"));
  assert.equal(cat._tag, "Element");
  assert.equal(cat.tag, "a");
  assert.equal(cat.attrs.class, "food-link");
  assert.equal(cat.attrs["data-kind"], "category");
  assert.equal(cat.attrs.href, "/food?category=Deli+%2F+prepared");
  assert.equal(View.textOf(cat), "Deli / prepared");

  const stopped = View.toNode(foodLink(h, "L4001", "Deli", { stopRow: true, label: "Deli meals" }));
  assert.equal(stopped._tag, "Element");
  assert.equal(stopped.attrs["aria-label"], "Deli meals");
  const click = stopped.handlers.click;
  assert.ok(Predicate.isFunction(click), "the stopped link has a click handler");
  // It only stops the row's click; it sends no message of its own.
  assert.equal(click(undefined), undefined);

  const blank = View.toNode(foodLink(h, "", "Unknown"));
  assert.equal(blank._tag, "Element");
  assert.equal(blank.tag, "span");
});

test("rescue groupRow and groupHeader link food images, names and categories without nested interactive controls", async () => {
  const data = await fixtures();
  const [group] = foods(morning(data));
  assert.ok(group, "the morning list has a food group");
  const [lot] = group.lots;
  assert.ok(lot, group.name + " has a pallet");
  const expectedItemHref = foodHref(lot.p.item_code);
  const expectedCategoryHref = categoryHref(lot.p.category);

  const row = View.toNode(groupRow(h, group, true, "pick"));
  assert.equal(row._tag, "Element");
  assert.equal(row.tag, "div");
  assert.equal(row.attrs["aria-current"], "true");

  const rowLinks: ElementNode[] = [];
  const rowButtons: ElementNode[] = [];
  walk(row, (el, ancestors) => {
    const interactive = el.tag === "a" || el.tag === "button";
    if (interactive) {
      assert.ok(
        !ancestors.some((a) => a.tag === "a" || a.tag === "button"),
        `nested interactive <${el.tag}> inside ${ancestors.map((a) => a.tag).join(" > ")}`,
      );
    }
    if (el.tag === "a") rowLinks.push(el);
    if (el.tag === "button") rowButtons.push(el);
  });
  assert.equal(rowLinks.length, 2);
  assert.ok(rowLinks.every((a) => a.attrs.href === expectedItemHref));
  assert.ok(rowLinks.every((a) => a.attrs.class.split(" ").includes("food-link")));
  const [imageLink, nameLink] = rowLinks;
  assert.ok(imageLink && nameLink);
  assert.equal(imageLink.attrs["aria-label"], group.name);
  assert.equal(View.textOf(rowLinks[1]!), group.name);
  assert.equal(rowButtons.length, 1);
  const [pick] = rowButtons;
  assert.ok(pick);
  assert.equal(pick.handlers.click, "pick");

  const header = View.toNode(groupHeader(h, group, true));
  const headerLinks: ElementNode[] = [];
  walk(header, (el, ancestors) => {
    if (el.tag === "a" || el.tag === "button") {
      assert.ok(!ancestors.some((a) => a.tag === "a" || a.tag === "button"));
    }
    if (el.tag === "a") headerLinks.push(el);
  });
  assert.equal(headerLinks.filter((a) => a.attrs.href === expectedItemHref).length, 2);
  const categoryLinks = headerLinks.filter((a) => a.attrs["data-kind"] === "category");
  assert.equal(categoryLinks.length, 1);
  const [categoryAnchor] = categoryLinks;
  assert.ok(categoryAnchor);
  assert.equal(categoryAnchor.attrs.href, expectedCategoryHref);
  assert.equal(View.textOf(categoryLinks[0]!), group.lots[0]!.p.category);
});

test("Spanish rescue group preserves the canonical category and item links", async () => {
  const [group] = foods(morning(await fixtures()));
  assert.ok(group, "the morning list has a food group");
  const header = View.toNode(groupHeader(h, group, true, "es"));
  assert.match(View.textOf(header), /Comidas preparadas surtidas/);
  const links: ElementNode[] = [];
  walk(header, (el) => {
    if (el.tag === "a") links.push(el);
  });
  const category = links.find((el) => el.attrs["data-kind"] === "category");
  assert.ok(category, "the header links its category");
  assert.equal(View.textOf(category), "Comida preparada");
  assert.equal(category.attrs.href, categoryHref(group.lots[0].p.category));
  assert.equal(links[0].attrs.href, foodHref(group.lots[0].p.item_code));
  assert.equal(links[0].attrs["aria-label"], "Comidas preparadas surtidas");
});
