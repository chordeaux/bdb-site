import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";

// RTL only auto-cleans when vitest `globals` is on; do it explicitly (DOM envs only).
afterEach(async () => {
  if (typeof document !== "undefined") {
    const { cleanup } = await import("@testing-library/react");
    cleanup();
  }
});
