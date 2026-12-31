/* Automated tests (cleanup 17 Dec 2026). Run:  npm test
   Tests sit next to the code they test, named *.test.ts / *.test.tsx. They run in Node, without a browser or a database. */
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  /* no test reads a built style sheet through Vite, whose loader can't read the site's list of build steps (postcss.config.mjs) */
  css: { postcss: { plugins: [] } },
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "node",
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules/**", ".next/**", ".next-*/**"],
    passWithNoTests: true,
    /* the *.pg.test.ts files share one database and its platform settings (one sets the plans' room while another uploads
       against it), so with a database they run one after the other */
    fileParallelism: process.env.LOCAL_PG !== "1",
  },
});
