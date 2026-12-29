import { describe, expect, it } from "vitest";
import { reasonOf } from "./shopActions";

describe("a reason a merchant reads", () => {
  it("is counted by what can be seen", () => {
    for (const blank of ["\u200b".repeat(6), "\u2060\ufeff\u00ad\u200b\u200b\u200b", `ab${"\u200b".repeat(5)}`, "  a  b  ", "", null, 12345]) expect(reasonOf(blank), JSON.stringify(blank)).toBeNull();
    expect(reasonOf(" لم يصل المبلغ ")).toBe("لم يصل المبلغ");
    expect(reasonOf("12345")).toBe("12345");
  });
  it("may be empty where a note is optional", () => {
    expect(reasonOf("", 0)).toBe("");
    expect(reasonOf("ok", 0)).toBe("ok");
  });
});
