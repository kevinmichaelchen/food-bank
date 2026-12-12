import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import { Config, Effect } from "effect";
import OrderGuard from "./src/worker.ts";

export default Alchemy.Stack(
  "OrderGuard",
  {
    providers: Cloudflare.providers(),
    state: Alchemy.localState(),
  },
  Effect.gen(function* () {
    const profile = yield* Config.String("ALCHEMY_PROFILE");
    if (profile !== "food-bank") return yield* Effect.die(new Error("Use --profile food-bank"));
    const api = yield* OrderGuard;
    return { url: api.url.as<string>() };
  }),
);
