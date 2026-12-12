export const photos = {
  M3000: "vegetables",
  P1104: "potatoes",
  P1108: "onions",
  P1120: "apples",
  P1131: "oranges",
  P1140: "bananas",
  P1152: "salad",
  P1160: "cabbage",
  P1171: "berries",
  P1185: "sweet-potatoes",
  D2001: "milk",
  D2002: "milk",
  D2010: "yogurt",
  D2014: "cheese",
  D2031: "cheese",
  D2020: "eggs",
  B3001: "fresh-bread",
  B3005: "pastry",
  B3010: "flatbread",
  L4001: "meal-prep",
  L4005: "sandwich",
  F5010: "chicken-legs",
  F5012: "ground-beef",
  F5020: "roast-turkey",
  F5030: "pork-chops",
  F5040: "fish",
  Z6001: "meal-prep",
  Z6005: "frozen-peas",
  G7001: "rice",
  G7002: "rice",
  G7005: "beans",
  G7006: "canned-food",
  G7010: "dry-pasta",
  G7011: "dry-pasta",
  G7020: "peanut-butter",
  G7030: "cereal",
  G7035: "oats",
  G7040: "canned-food",
  G7041: "canned-food",
  G7045: "canned-food",
  G7050: "canned-food",
  G7055: "canned-food",
  G7060: "grocery-bag",
  G7061: "grocery-bag",
  G7070: "macaroni-and-cheese",
  G7080: "flour",
  G7090: "cooking-oil",
  V8001: "bottled-water",
  V8005: "fresh-juice",
} as const satisfies Record<string, string>;

/** Item codes that have an example photo. */
export type PhotoCode = keyof typeof photos;

export const hasPhoto = (code: string): code is PhotoCode => Object.hasOwn(photos, code);

/** Shared with /rescue: example photo URL for a warehouse item code, or undefined.
 * Mixed or unknown-content items (M5500, F5001, N9001, N9005, N9010, U9900) stay
 * unmapped on purpose so they never show a misleading picture. */
export function photoUrl(code: string) {
  return hasPhoto(code) ? "/food/" + photos[code] + ".jpg" : undefined;
}
