import { anyApi, type ApiFromModules } from "convex/server";
import type * as publishQueue from "./publishQueue";

// Typed internal references are also available before the first deployment.
export const queue = (
  anyApi as unknown as ApiFromModules<{ publishQueue: typeof publishQueue }>
).publishQueue;
