import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  // PGlite ships WASM + data files; load it from node_modules instead of bundling (dev/e2e only).
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
