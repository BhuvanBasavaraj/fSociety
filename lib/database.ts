import "server-only";
import { openStore } from "./store.mjs";

const shared = globalThis as typeof globalThis & {boardDb?: ReturnType<typeof openStore>};
export function database() {
  return shared.boardDb ??= openStore();
}
