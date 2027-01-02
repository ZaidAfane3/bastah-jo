/* Where a connection to Claude was allowed: read from the browser's own name, and said in the page's language */
import { expect, it } from "vitest";
import { allowedOn } from "@/server/staffConnect/access";
import { allowedOnWords } from "./staffClaude";

const from = (ua: string, country = "") => allowedOn(new Headers({ "user-agent": ua, "cf-ipcountry": country }));

it("names the browser and the system, each browser by its own name", () => {
  const win = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
  expect(from(win, "jo")).toEqual({ browser: "Chrome", system: "Windows", country: "JO" });
  expect(from(`${win} Edg/140.0`).browser).toBe("Edge");
  expect(from("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1", "XX")).toEqual({ browser: "Safari", system: "iPhone", country: null });
  expect(from("Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36", "T1").system).toBe("Android");
  expect(from("<b>curl</b>")).toEqual({ browser: null, system: null, country: null });
});

it("in Arabic and English; nothing when nothing is known", () => {
  const on = { browser: "Chrome", system: "Windows", country: "JO" };
  expect(allowedOnWords(on, "en")).toBe("Chrome, Windows, Jordan");
  expect(allowedOnWords(on, "ar")).toBe("Chrome، Windows، الأردن");
  expect(allowedOnWords({ browser: null, system: null, country: null }, "ar")).toBe("");
  expect(allowedOnWords(null, "en")).toBe("");
});
