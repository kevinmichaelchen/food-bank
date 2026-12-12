import assert from "node:assert/strict";
import test from "node:test";
import { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { Badge, Button } from "./components/index.ts";

// The components use only native tag builders, without a hosted component model.
// SAFETY: Html.tags holds the tag builders but none of the helper members
// (`text`, `el`, `props`, `isRunning`). Button, the kit Button it wraps and
// Badge read only tag builders (`h.button`, `h.span`) from `h`; any other
// member would be undefined and every test below would throw before its first
// assertion.
const h = Html.tags as unknown as Html.H<string>;

test("a Fluid action forwards the Effect message, shortcut and native label", () => {
  const action = View.toNode(
    Button(h, {
      children: "Draft",
      onPress: "prepare",
      "aria-keyshortcuts": "D",
      label: "Draft message",
    }).id("draft"),
  );
  assert.equal(action._tag, "Element");
  assert.equal(action.tag, "button");
  assert.equal(action.attrs.type, "button");
  assert.equal(action.attrs.id, "draft");
  assert.equal(action.attrs["aria-keyshortcuts"], "D");
  assert.equal(action.attrs["aria-label"], "Draft message");
  assert.equal(action.handlers.click, "prepare");
  assert.equal(View.textOf(action), "Draft");
});

test("loading and blocked actions retain the label and cannot submit twice", () => {
  for (const loading of [true, false]) {
    const action = View.toNode(
      Button(h, { children: "Approve offer", loading, disabled: !loading, onPress: "approve" }),
    );
    assert.equal(action._tag, "Element");
    assert.equal(action.attrs.disabled, "");
    assert.equal(action.attrs["aria-busy"], loading ? "true" : undefined);
    assert.equal(action.handlers.click, undefined);
    assert.equal(View.textOf(action), "Approve offer");
  }
});

test("a dot badge exposes the status as text and hides the decorative marker", () => {
  const status = View.toNode(
    Badge(h, { children: "On hold", color: "red", variant: "dot", size: "compact" }),
  );
  assert.equal(status._tag, "Element");
  assert.equal(status.attrs["data-color"], "red");
  assert.equal(status.attrs["data-size"], "compact");
  const dot = status.children[0];
  assert.equal(dot._tag, "Element");
  assert.equal(dot.attrs["aria-hidden"], "true");
  assert.equal(View.textOf(status), "On hold");
});
