import { type Duration, Effect } from "effect";

// One iteration worth of wait for a background poll (used by `/api/revision`).
// A visible page waits the full interval; a hidden page instead waits for
// `visibilitychange`, then returns immediately so the caller polls once on
// resume and its next iteration sleeps again (no duplicate intervals). The
// visibility listener is removed on both resume and interruption.
//
// `hidden` and `observeVisibility` are injected so the timing is testable
// without a DOM: `observeVisibility` receives the handler to run on resume and
// returns a remove-listener function.
export const pollPause = (
  hidden: () => boolean,
  observeVisibility: (handler: () => void) => () => void,
  interval: Duration.Input = "5 seconds",
): Effect.Effect<void> =>
  Effect.gen(function* () {
    if (!hidden()) {
      yield* Effect.sleep(interval);
      return;
    }
    yield* Effect.callback<void>((resume, signal) => {
      let off: (() => void) | undefined;
      const stop = () => {
        off?.();
        off = undefined;
      };
      const onVisible = () => {
        stop();
        resume(Effect.void);
      };
      off = observeVisibility(onVisible);
      signal.addEventListener(
        "abort",
        () => {
          if (off) stop();
        },
        { once: true },
      );
    });
  });
