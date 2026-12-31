/* A store's saved values made smaller before they are sealed (crypto.ts sealSmall): both kinds are always read, only the
   setting decides which is written, and nothing damaged, moved or sealed with another key ever opens. */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { zstdCompressSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isSealed, open, openedAs, plainDeep, plainText, seal, sealDeep, sealSmall } from "./crypto";

const KEY = "/DW5PsjiIjNRuh5CI0SvthJlW9kILlOngp337LzoNP8=";
const OTHER = "q0cXvY1m8Wq3n6s1b7Jf2hR5tZ9pL4kD0aGxEuNiVwM=";
const list = JSON.stringify(Array.from({ length: 200 }, (_, i) => ({ id: i, name: `قميص قطن ${i}`, price: i / 4, note: "e1:z: 👕\u0000\ufeff" })));
const small = (text: string) => {
  vi.stubEnv("SAVED_VALUES_SMALL", "on");
  const v = sealSmall(text);
  vi.stubEnv("SAVED_VALUES_SMALL", "");
  return v;
};
/* reading a value as the live server does, with another key */
async function withKey<T>(key: string, f: (c: typeof import("./crypto")) => T): Promise<T> {
  vi.stubEnv("DUKKAN_DATA_KEY", key);
  vi.resetModules();
  return f(await import("./crypto"));
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("DUKKAN_DATA_KEY", KEY);
  vi.stubEnv("SAVED_VALUES_SMALL", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("which kind is written", () => {
  it.each(["", "off", "0", "true", "1"])("the setting %j writes as always", (v) => {
    vi.stubEnv("SAVED_VALUES_SMALL", v);
    expect(sealSmall(list)).toMatch(/^e1:[A-Za-z0-9+/]+=*$/);
    expect(open(sealSmall(list))).toBe(list);
  });
  it("on: a long value is several times smaller, and is still a sealed value to every check", () => {
    const v = small(list);
    expect(v).toMatch(/^e1:z:[A-Za-z0-9+/]+=*$/);
    expect(v.length * 5).toBeLessThan(seal(list).length);
    expect(isSealed(v)).toBe(true);
  });
  it("on: a short value, one that gets no smaller and one too long to open again are written as always", () => {
    expect(small("[1,2]")).toMatch(/^e1:[^z]?[^:]/);
    expect(small("")).toBe("");
    const huge = "a".repeat(64_000_001);
    for (const text of ["x".repeat(1_999), huge]) {
      const v = small(text);
      expect(v.startsWith("e1:z:")).toBe(false);
      expect(open(v) === text).toBe(true);
    }
    expect(open(small("a".repeat(64_000_000))).length).toBe(64_000_000);
  });
  it("nothing else is ever made smaller", () => {
    vi.stubEnv("SAVED_VALUES_SMALL", "on");
    expect(seal(list)).not.toMatch(/^e1:z:/);
    expect(plainText(`e1:${list}`)).not.toMatch(/^e1:z:/);
  });
});

describe("reading", () => {
  it.each(["", "on"])("opens both kinds with the setting %j", (v) => {
    const both = [seal(list), small(list)];
    vi.stubEnv("SAVED_VALUES_SMALL", v);
    for (const x of both) {
      expect(open(x)).toBe(list);
      expect(openedAs(x)).toBe(list);
      expect(sealDeep({ a: x }, true)).toEqual({ a: x });
    }
  });
  it("gives a text back exactly as the older kind does, broken characters too", () => {
    const text = `\ufeff${"x\ud800y\u0000\r\n".repeat(500)}`;
    expect(open(small(text))).toBe(open(seal(text)));
  });
  it("another key opens neither kind: the read stops, it never gives the sealed text back", async () => {
    for (const v of [seal(list), small(list)])
      await withKey(OTHER, (c) => {
        expect(() => c.open(v)).toThrow(/DUKKAN_DATA_KEY/);
        expect(c.openedAs(v)).toBeNull();
      });
  });
  it("a value cut short or changed anywhere does not open", () => {
    const v = small(list);
    const full = v.replace(/=+$/, "");
    for (const cut of [2, 4, 40, Math.floor(v.length / 2)]) expect(() => open(full.slice(0, -cut))).toThrow(/DUKKAN_DATA_KEY/);
    for (const at of [6, 25, 60, v.length - 6]) expect(() => open(v.slice(0, at) + (v[at] === "A" ? "B" : "A") + v.slice(at + 1))).toThrow(/DUKKAN_DATA_KEY/);
  });
  it("the mark can't be taken off a small value or put on another", () => {
    expect(() => open(small(list).replace("e1:z:", "e1:"))).toThrow(/DUKKAN_DATA_KEY/);
    expect(() => open(seal(list).replace("e1:", "e1:z:"))).toThrow(/DUKKAN_DATA_KEY/);
  });
  it("a text someone typed that starts like one comes back as typed", () => {
    for (const typed of ["e1:z:", "e1:z:hello", `e1:z:${"A".repeat(4_000)}`, small(list)]) {
      expect(open(plainText(typed))).toBe(typed);
      expect(open(plainDeep([typed])[0])).toBe(typed);
      expect(open(small(typed))).toBe(typed);
    }
  });
  it("opens to 64 MB at most, whatever is inside", () => {
    const enc = Buffer.from(hkdfSync("sha256", Buffer.from(KEY, "base64"), Buffer.alloc(0), "dukkan data encryption", 32));
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", enc, iv).setAAD(Buffer.from("e1:z:"));
    const body = Buffer.concat([c.update(zstdCompressSync(Buffer.alloc(64_000_001, 97))), c.final()]);
    const bomb = `e1:z:${Buffer.concat([iv, c.getAuthTag(), body]).toString("base64")}`;
    expect(bomb.length).toBeLessThan(20_000);
    expect(() => open(bomb)).toThrow(/DUKKAN_DATA_KEY/);
  });
  it("the version from before small values stops at one: it neither reads it wrongly nor takes it for plain text", () => {
    /* its whole reading (server/crypto.ts until 30 Dec 2026): what starts with "e1:" is opened, and what does not open stops */
    const before = (value: string) => {
      if (!value.startsWith("e1:")) return value;
      const all = Buffer.from(value.slice(3), "base64");
      if (all.length < 28) return value;
      const enc = Buffer.from(hkdfSync("sha256", Buffer.from(KEY, "base64"), Buffer.alloc(0), "dukkan data encryption", 32));
      const d = createDecipheriv("aes-256-gcm", enc, all.subarray(0, 12));
      d.setAuthTag(all.subarray(12, 28));
      return Buffer.concat([d.update(all.subarray(28)), d.final()]).toString("utf8");
    };
    expect(before(seal(list))).toBe(list);
    for (let i = 0; i < 50; i++) expect(() => before(small(list + " ".repeat(i)))).toThrow();
  });
});
