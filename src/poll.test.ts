// Tests for the visibility-gated poll pacing (P8): `pollPause` (src/poll.ts) is
// the wait the `/api/revision` poll runs between fetches. It is pure over its
// injected `hidden` and `observeVisibility` arguments, so these tests drive it
// with fakes instead of a DOM and real timers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect, Fiber } from "effect";
import { pollPause } from "./poll.ts";
import { defined, inOrder } from "./test-fixture-assert.ts";

test("a visible tab waits the interval and never subscribes to visibility", async () => {
  let subscribed = 0;
  const start = Date.now();
  await Effect.runPromise(
    pollPause(
      () => false,
      () => {
        subscribed += 1;
        return () => {};
      },
      "50 millis",
    ),
  );
  assert.ok(Date.now() - start >= 30, "waited roughly the interval");
  assert.equal(subscribed, 0);
});

test("a hidden tab skips the fetch window until visibility fires, then resumes once", async () => {
  let hidden = true;
  let fire: (() => void) | undefined;
  let subscribed = 0;
  let unsubscribed = 0;
  const result = Effect.runPromise(
    pollPause(
      () => hidden,
      (handler) => {
        subscribed += 1;
        fire = handler;
        return () => {
          unsubscribed += 1;
        };
      },
    ),
  );
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(subscribed, 1);
  assert.ok(fire, "the visibility handler is registered");
  let settled = false;
  void result.then(() => {
    settled = true;
  });
  // Hidden: the pause does not complete on its own in this window.
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(settled, false, "does not resolve while hidden");
  hidden = false;
  fire(); // visibilitychange -> visible
  await result;
  assert.equal(settled, true, "resolves immediately on visibility");
  assert.equal(unsubscribed, 1, "its listener is removed on resume");
  // A second fire is a no-op: no re-subscription, no double completion.
  fire();
  assert.equal(subscribed, 1);
});

test("repeated hide/show adds one listener per wait and removes each", async () => {
  let hidden = true;
  let fire: (() => void) | undefined;
  let subscribed = 0;
  let unsubscribed = 0;
  const paused = () =>
    pollPause(
      () => hidden,
      (handler) => {
        subscribed += 1;
        fire = handler;
        return () => {
          unsubscribed += 1;
        };
      },
    );
  await inOrder([1, 2, 3], async (wait) => {
    const result = Effect.runPromise(paused());
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(subscribed, wait, "exactly one subscription per wait");
    defined(fire, "the visibility handler is registered")();
    await result;
    assert.equal(unsubscribed, wait, "each wait removes its own listener");
    hidden = true; // re-hide after each resume
  });
  assert.equal(subscribed, 3);
  assert.equal(unsubscribed, 3);
});

test("interruption removes the pending visibility listener", async () => {
  let subscribed = 0;
  let unsubscribed = 0;
  const fiber = Effect.runFork(
    pollPause(
      () => true,
      () => {
        subscribed += 1;
        return () => {
          unsubscribed += 1;
        };
      },
    ),
  );
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(subscribed, 1);
  await Effect.runPromise(Fiber.interrupt(fiber));
  assert.equal(unsubscribed, 1, "the pending listener is cleaned up on teardown");
});
