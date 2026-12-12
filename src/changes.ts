type Line = { description: string; ordered: string; quantity: string; stage: string };
export function change(l: Line) {
  if (!/^\d+$/.test(l.quantity)) return "";
  if (!l.ordered) return l.stage === "added" ? "Added from note" : "";
  if (Number(l.quantity) === Number(l.ordered)) return "";
  return Number(l.quantity) === 0
    ? "Removed"
    : Number(l.quantity) < Number(l.ordered)
      ? "Reduced"
      : "Increased";
}
export function difference(l: Line) {
  const kind = change(l);
  if (!kind) return "";
  const amount = l.quantity + (l.quantity === "1" ? " case" : " cases");
  if (kind === "Removed")
    return (
      l.description +
      " — removed (" +
      l.ordered +
      (l.ordered === "1" ? " case" : " cases") +
      " requested)."
    );
  if (kind === "Added from note")
    return l.description + " — added from your note (" + amount + ").";
  return l.description + " — changed from " + l.ordered + " to " + amount + ".";
}
