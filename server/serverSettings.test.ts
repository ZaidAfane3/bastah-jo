/* A setting in the server's .env reaches the app only when docker-compose.yml names it. Every setting the code reads is
   named there, or is listed here with why not. */
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const NOT_THERE: Record<string, string> = {
  WHATSAPP_TOKEN: "WhatsApp codes are still off",
  WHATSAPP_PHONE_ID: "WhatsApp codes are still off",
  WHATSAPP_CODE_TEMPLATE: "WhatsApp codes are still off",
  OPENROUTER_API_KEY: "Improve photo is still off",
  OPENROUTER_URL: "tests with a fake service only",
  META_REDIRECT_BASE: "bastah.co when not set",
  MEDIA_BACKEND: "postgres when not set",
  MEDIA_SIZES_DIR: "a folder of the app's own when not set",
  DIWAN_DEV_LOGIN: "development only",
  NODE_ENV: "the image's own",
  PGOPTIONS: "optional, the app's own pool settings when not set",
  UV_THREADPOOL_SIZE: "the image's own",
  PORT: "the image's own",
  NEXT_RUNTIME: "Next's own",
  NEXT_PHASE: "Next's own",
  NEXT_DIST_DIR: "local builds only",
  NEXT_PUBLIC_BUILD_TIME: "set when the image is built",
  NEXT_PUBLIC_SITE_HOST: "set when the image is built",
};

const code = ["app", "components", "server"]
  .flatMap((dir) => readdirSync(dir, { recursive: true, encoding: "utf8" }).map((f) => `${dir}/${f}`))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .concat("middleware.ts", "instrumentation.ts");

it("every setting the app reads is passed to it by docker-compose.yml", () => {
  const read = new Set(code.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/process\.env\.([A-Z][A-Z0-9_]+)/g)].map((m) => m[1])));
  const app = /\n {2}app:\n([\s\S]*?)\n {2}db:\n/.exec(readFileSync("docker-compose.yml", "utf8"))?.[1] ?? "";
  const passed = new Set([...app.matchAll(/^ {6}([A-Z][A-Z0-9_]+): /gm)].map((m) => m[1]));
  expect(passed.has("DATABASE_URL")).toBe(true);
  expect([...read].filter((k) => !passed.has(k) && !(k in NOT_THERE)).sort()).toEqual([]);
});
