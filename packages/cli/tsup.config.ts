import { defineConfig } from "tsup";
import pkg from "./package.json" with { type: "json" };

// One self-contained ESM file: workspace code and deps are bundled in, so the
// CLI runs with plain `node` (and can be published without the monorepo).
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node20",
  noExternal: [/.*/],
  splitting: false,
  clean: true,
  banner: { js: "#!/usr/bin/env node" },
  define: { __CLI_VERSION__: JSON.stringify(pkg.version) },
});
